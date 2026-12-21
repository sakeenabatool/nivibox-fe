import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { blocksApi, chatsApi, usersApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import { EmptyState, ErrorMessage, Loader, Notice } from "../components/Feedback";
import AuditHistory from "../components/AuditHistory";
import BadgePurchasePanel from "../components/BadgePurchasePanel";
import OfficialBadge from "../components/OfficialBadge";
import Avatar from "../components/Avatar";
import PostCard from "../components/PostCard";
import ProfileSettings from "../components/ProfileSettings";
import { useAuth } from "../hooks/useAuth";
import { formatDate, mergeById } from "../utils/format";
import Icon from "../components/Icon";

const PAGE_SIZE = 20;

/** A user's profile and posts. Rendered with key={userId}, so it remounts per user. */
export default function ProfilePage({ userId }) {
    const { user: me, updateUser } = useAuth();
    const navigate = useNavigate();

    const [profile, setProfile] = useState(null);
    const [posts, setPosts] = useState([]);
    const [totalPosts, setTotalPosts] = useState(0);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    const [actionPending, setActionPending] = useState(false);
    const [actionError, setActionError] = useState("");
    const [loadingMore, setLoadingMore] = useState(false);

    useEffect(() => {
        let cancelled = false;

        Promise.all([usersApi.get(userId), usersApi.posts(userId, { limit: PAGE_SIZE })])
            .then(([{ user }, { items, meta }]) => {
                if (cancelled) return;
                setProfile(user);
                setPosts(items);
                setTotalPosts(meta.total);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                const notFound = err.response?.status === 404 || err.response?.status === 400;
                setError(notFound ? "This user does not exist." : getErrorMessage(err, "Could not load this profile."));
                setStatus(notFound ? "missing" : "error");
            });

        return () => { cancelled = true; };
    }, [userId, reloadKey]);

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    const isMe = profile && me && profile.id === me.id;

    async function startChat() {
        setActionPending(true);
        setActionError("");
        try {
            const { chat } = await chatsApi.start(profile.id);
            navigate(`/chats/${chat.id}`);
        } catch (err) {
            setActionError(
                getErrorCode(err) === "USER_BLOCKED"
                    ? `You can't start a conversation with ${profile.name} because one of you has blocked the other. Existing conversations stay readable under Chats.`
                    : getErrorMessage(err, "Could not open the conversation.")
            );
            setActionPending(false);
        }
    }

    async function toggleBlock() {
        const blocking = !profile.isBlockedByMe;
        if (blocking && !window.confirm(`Block ${profile.name}? Neither of you will be able to see the other's posts or send new messages to the other.`)) return;

        setActionPending(true);
        setActionError("");
        try {
            if (blocking) {
                await blocksApi.block(profile.id);
                // Their posts are now hidden from you (the server returns none).
                setProfile((p) => ({ ...p, isBlockedByMe: true, postCount: 0 }));
                setPosts([]);
                setTotalPosts(0);
            } else {
                await blocksApi.unblock(profile.id);
                // Reload the profile so their posts and post count come back.
                setReloadKey((k) => k + 1);
            }
        } catch (err) {
            const code = getErrorCode(err);
            // Already in the requested state (e.g. changed in another tab): just sync the UI.
            // Reload so isBlockedByMe, the posts and the post count all match the server.
            if (code === "ALREADY_BLOCKED" || code === "BLOCK_NOT_FOUND") setReloadKey((k) => k + 1);
            else setActionError(getErrorMessage(err, "Could not update the block."));
        } finally {
            setActionPending(false);
        }
    }

    async function loadMore() {
        setLoadingMore(true);
        try {
            const { items, meta } = await usersApi.posts(userId, { limit: PAGE_SIZE, offset: posts.length });
            setPosts((prev) => mergeById(prev, items));
            setTotalPosts(meta.total);
        } catch (err) {
            setActionError(getErrorMessage(err, "Could not load more posts."));
        } finally {
            setLoadingMore(false);
        }
    }

    /** Own name or photo changed: update this page, the navbar and the author of already-loaded posts. */
    function handleOwnProfileChange(updated) {
        setProfile(updated);
        updateUser(updated);
        setPosts((prev) => prev.map((p) => (p.author.id === updated.id
            ? { ...p, author: { ...p.author, name: updated.name, avatarUrl: updated.avatarUrl } }
            : p)));
    }

    // The purchase panel re-reads the badge from the server (e.g. after the
    // Stripe webhook): keep the badge next to the name in step with it.
    const handleBadgeChange = useCallback((active) => {
        setProfile((p) => (p && p.officialBadge !== active ? { ...p, officialBadge: active } : p));
    }, []);

    const replacePost = (updated) => setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    function removePost(id) {
        setPosts((prev) => prev.filter((p) => p.id !== id));
        setTotalPosts((t) => Math.max(0, t - 1));
        setProfile((p) => ({ ...p, postCount: Math.max(0, p.postCount - 1) }));
    }

    if (status === "loading") return <Loader text="Loading profile…" />;
    if (status === "missing") return <ErrorMessage message={error} />;
    if (status === "error") return <ErrorMessage message={error} onRetry={retry} />;

    return (
        <div className="page">
            <section className="card profile">
                <div className="profile-head">
                    <Avatar user={profile} size="lg" alt={profile.avatarUrl ? `Profile photo of ${profile.name}` : ""} />
                    <h1>{profile.name}</h1>
                    {profile.isAi && <span className="tag tag-ai">AI</span>}
                    {profile.officialBadge && <OfficialBadge />}
                </div>
                <p className="meta">
                    Joined {formatDate(profile.createdAt)} · {profile.postCount === 1 ? "1 post" : `${profile.postCount} posts`}
                </p>
                {isMe && <p className="meta">Your email: {profile.email}</p>}

                {profile.isAi && (
                    <Notice>
                        {profile.name} is an AI assistant, not a person. Mention @{profile.name} in a post or comment
                        and it replies in that thread. It cannot be messaged, followed or blocked, and it never logs in.
                    </Notice>
                )}

                {!isMe && !profile.isAi && (
                    <>
                        {profile.isBlockedByMe && (
                            <Notice>You have blocked {profile.name}. Neither of you can see the other's posts or send new messages until you unblock.</Notice>
                        )}
                        <div className="form-actions">
                            <button type="button" className="btn btn-primary" onClick={startChat} disabled={actionPending}>
                                <Icon name="message" />Message
                            </button>
                            <button type="button" className={`btn ${profile.isBlockedByMe ? "" : "btn-danger"}`} onClick={toggleBlock} disabled={actionPending}>
                                <Icon name={profile.isBlockedByMe ? "unblock" : "block"} />{profile.isBlockedByMe ? "Unblock" : "Block"}
                            </button>
                        </div>
                    </>
                )}
                <ErrorMessage message={actionError} />
            </section>

            {isMe && <BadgePurchasePanel onBadgeChange={handleBadgeChange} />}
            {isMe && <ProfileSettings profile={profile} onChange={handleOwnProfileChange} />}
            {isMe && <AuditHistory userId={profile.id} refreshKey={`${profile.name}|${profile.avatarUrl}`} />}

            <h2>{isMe ? "Your posts" : `Posts by ${profile.name}`}</h2>
            {posts.length === 0 && <EmptyState>No posts yet.</EmptyState>}
            {posts.map((post) => (
                <PostCard key={post.id} post={post} onUpdated={replacePost} onDeleted={removePost} />
            ))}
            {posts.length < totalPosts && (
                <button type="button" className="btn" onClick={loadMore} disabled={loadingMore}>
                    <Icon name="more" />{loadingMore ? "Loading…" : "Load more posts"}
                </button>
            )}
        </div>
    );
}
