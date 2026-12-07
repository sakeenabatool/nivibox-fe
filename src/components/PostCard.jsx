import { useState } from "react";
import { Link } from "react-router-dom";

import { postsApi } from "../api";
import { getErrorMessage } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import { useCategories } from "../hooks/useCategories";
import { formatDate } from "../utils/format";
import { mentionsAi } from "../utils/mentions";
import Avatar from "./Avatar";
import Icon from "./Icon";
import MentionText from "./MentionText";
import { ModerationNote, ModerationTags } from "./ModerationBadge";
import { moderationMessage } from "../utils/moderation";
import PostForm from "./PostForm";
import PostSummary from "./PostSummary";
import ShareDialog from "./ShareDialog";

/**
 * One post. Edit/Delete are shown only to the author; the backend enforces
 * ownership regardless (403 for anyone else). Anyone can like and share a
 * published public post. The author also sees its visibility and moderation
 * status (the API sends those fields to the author only); while the post is
 * not published it cannot be liked or shared, and a private post can never be
 * shared.
 */
export default function PostCard({ post, onUpdated, onDeleted, linkToDetail = true }) {
    const { user } = useAuth();
    const categories = useCategories();
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState("");
    const [liking, setLiking] = useState(false);
    const [sharing, setSharing] = useState(false);
    const [notice, setNotice] = useState("");

    const isOwner = user && post.author.id === user.id;
    // Fields only the author receives; for everyone else the post is published and public.
    const isPublished = !post.moderationStatus || post.moderationStatus === "published";
    const canLike = isPublished;
    const canShare = isPublished && post.visibility !== "private";

    // Optimistic: the heart fills at once; the server's counts then replace the
    // guess, and a failure puts the previous state back.
    async function toggleLike() {
        if (liking) return;
        const before = { likedByMe: post.likedByMe, likeCount: post.likeCount };
        const liked = !post.likedByMe;

        setLiking(true);
        setError("");
        onUpdated?.({ ...post, likedByMe: liked, likeCount: Math.max(0, post.likeCount + (liked ? 1 : -1)) });

        try {
            const { likeCount, likedByMe } = liked ? await postsApi.like(post.id) : await postsApi.unlike(post.id);
            onUpdated?.({ ...post, likeCount, likedByMe });
        } catch (err) {
            onUpdated?.({ ...post, ...before });
            setError(getErrorMessage(err, "Could not update your like."));
        } finally {
            setLiking(false);
        }
    }

    async function handleSave(title, body, category, visibility, gptOptions) {
        const { post: updated, moderation } = await postsApi.update(post.id, title, body, category, visibility, gptOptions);
        onUpdated?.(updated);
        const gptNote = mentionsAi(updated.mentions) && linkToDetail
            ? " GPT's reply will appear in the comments on the post's page."
            : "";
        setNotice(`${moderationMessage(moderation) || ""}${gptNote}`.trim());
        setEditing(false);
    }

    async function handleDelete() {
        if (!window.confirm("Delete this post and all of its comments?")) return;

        setDeleting(true);
        setError("");
        try {
            await postsApi.remove(post.id);
            onDeleted?.(post.id);
        } catch (err) {
            setError(getErrorMessage(err, "Could not delete the post."));
            setDeleting(false);
        }
    }

    return (
        <article className="card post-card" data-post-id={post.id}>
            {editing ? (
                <PostForm
                    initialTitle={post.title}
                    initialBody={post.body}
                    initialCategory={post.category}
                    initialVisibility={post.visibility || "public"}
                    initialMentions={post.mentions || []}
                    initialGptConsent={Boolean(post.gptConsent)}
                    postId={post.id}
                    categories={categories}
                    submitLabel="Save changes"
                    submitIcon="save"
                    resetOnSuccess={false}
                    onSubmit={handleSave}
                    onCancel={() => setEditing(false)}
                />
            ) : (
                <>
                    <h2 className="post-title">
                        {linkToDetail ? <Link to={`/posts/${post.id}`}>{post.title}</Link> : post.title}
                    </h2>
                    <p className="meta byline">
                        <Avatar user={post.author} size="sm" />
                        by <Link to={`/users/${post.author.id}`}>{post.author.name}</Link> · {formatDate(post.createdAt)}
                        {post.category && (
                            <Link
                                to={`/?category=${encodeURIComponent(post.category)}`}
                                className="category-tag"
                                aria-label={`Category: ${post.category}. Show posts in this category`}
                            >
                                {post.category}
                            </Link>
                        )}
                        <ModerationTags status={post.moderationStatus} visibility={post.visibility} />
                    </p>
                    <MentionText className="post-body" text={post.body} mentions={post.mentions} />
                    <ModerationNote status={post.moderationStatus} reason={post.moderationReason} />
                    {isOwner && <PostSummary post={post} onUpdated={onUpdated} />}
                    {notice && <p className="state state-notice" role="status">{notice}</p>}

                    <div className="card-footer">
                        <span className="post-stats">
                            <button
                                type="button"
                                className={`stat-btn like-btn${post.likedByMe ? " liked" : ""}`}
                                onClick={toggleLike}
                                disabled={liking || !canLike}
                                title={canLike ? undefined : "Available once the post is published"}
                                aria-pressed={post.likedByMe}
                                aria-label={`${post.likedByMe ? "Unlike" : "Like"} post, ${post.likeCount} ${post.likeCount === 1 ? "like" : "likes"}`}
                            >
                                <Icon name="like" size={20} />
                                <span className="stat-count">{post.likeCount}</span>
                            </button>
                            <button
                                type="button"
                                className="stat-btn share-btn"
                                onClick={() => setSharing(true)}
                                disabled={!canShare}
                                title={canShare ? undefined : "Only published public posts can be shared"}
                                aria-haspopup="dialog"
                                aria-label={`Share post, ${post.shareCount} ${post.shareCount === 1 ? "share" : "shares"}`}
                            >
                                <Icon name="share" size={20} />
                                <span className="stat-count">{post.shareCount}</span>
                            </button>
                            {linkToDetail ? (
                                <Link to={`/posts/${post.id}`}>
                                    {post.commentCount === 1 ? "1 comment" : `${post.commentCount} comments`}
                                </Link>
                            ) : (
                                <span>{post.commentCount === 1 ? "1 comment" : `${post.commentCount} comments`}</span>
                            )}
                        </span>

                        {isOwner && (
                            <span className="actions">
                                <button type="button" className="btn btn-small" onClick={() => setEditing(true)} disabled={deleting}>
                                    <Icon name="edit" />Edit
                                </button>
                                <button type="button" className="btn btn-small btn-danger" onClick={handleDelete} disabled={deleting}>
                                    <Icon name="delete" />{deleting ? "Deleting…" : "Delete"}
                                </button>
                            </span>
                        )}
                    </div>
                    {error && <p className="field-error" role="alert">{error}</p>}
                </>
            )}
            {sharing && (
                <ShareDialog
                    post={post}
                    onShared={(shareCount) => onUpdated?.({ ...post, shareCount })}
                    onClose={() => setSharing(false)}
                />
            )}
        </article>
    );
}
