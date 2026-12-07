import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { commentsApi } from "../api";
import { getErrorMessage } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import { GptJobsContext, sourceKey, useGptJobs, useGptJobsContext, useOnGptReply } from "../hooks/useGptJobs";
import { mentionsAi } from "../utils/mentions";
import { formatDate, mergeById } from "../utils/format";
import AuditHistory from "./AuditHistory";
import Avatar from "./Avatar";
import BodyForm from "./BodyForm";
import { EmptyState, ErrorMessage, Loader } from "./Feedback";
import GptJobStatus from "./GptJobStatus";
import Icon from "./Icon";
import MentionText from "./MentionText";
import { ModerationNote, ModerationTags } from "./ModerationBadge";
import { moderationMessage } from "../utils/moderation";

const PAGE_SIZE = 20;

// Edit history (audit log) of one comment or reply: author only (the backend returns 403 to anyone else).
const COMMENT_SOURCES = [{ table: "comments", label: "Comment" }];
const COMMENT_FIELD_LABELS = { body: "Comment" };

/**
 * Top-level comments of a post (GET /posts/:postId/comments) plus the form to
 * add one. `onCountChange(delta)` keeps the post's comment count in sync.
 *
 * GPT (Assignment 6): the section polls the post's GPT jobs (useGptJobs) and
 * shares them with every comment. A GPT reply to the post appears as a new
 * top-level comment; to a comment, as a reply under it. `post` tells whether
 * GPT may be mentioned (private posts need the owner's opt-in);
 * `jobsRefreshKey` changes when the post was saved (it may now mention GPT).
 */
export function CommentSection({ postId, post, onCountChange, jobsRefreshKey }) {
    const [comments, setComments] = useState([]);
    const [total, setTotal] = useState(0);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState("");
    const [notice, setNotice] = useState("");
    const gpt = useGptJobs(postId);
    const { refresh: refreshJobs } = gpt;
    const gptBlockedReason = post && post.visibility === "private" && !post.gptConsent
        ? "GPT cannot read this private post. Its owner can allow it by editing the post."
        : undefined;

    useEffect(() => {
        if (jobsRefreshKey !== undefined) refreshJobs();
    }, [jobsRefreshKey, refreshJobs]);

    // A GPT answer to the post: reload the first page silently, so it shows.
    useOnGptReply(gpt.completions, sourceKey("post", postId), (n) => {
        commentsApi.listForPost(postId, { limit: Math.max(PAGE_SIZE, comments.length + n) })
            .then(({ items, meta }) => {
                setComments(items);
                setTotal(meta.total);
                setStatus("ready");
            })
            .catch(() => {});
        onCountChange?.(n);
    });

    useEffect(() => {
        let cancelled = false;

        commentsApi.listForPost(postId, { limit: PAGE_SIZE })
            .then(({ items, meta }) => {
                if (cancelled) return;
                setComments(items);
                setTotal(meta.total);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                setError(getErrorMessage(err, "Could not load comments."));
                setStatus("error");
            });

        return () => { cancelled = true; };
    }, [postId, reloadKey]);

    function retry() {
        setStatus("loading");
        setError("");
        setReloadKey((k) => k + 1);
    }

    async function loadMore() {
        setLoadingMore(true);
        setMoreError("");
        try {
            const { items, meta } = await commentsApi.listForPost(postId, { limit: PAGE_SIZE, offset: comments.length });
            setComments((prev) => mergeById(prev, items));
            setTotal(meta.total);
        } catch (err) {
            setMoreError(getErrorMessage(err, "Could not load more comments."));
        } finally {
            setLoadingMore(false);
        }
    }

    async function addComment(text, { mentions } = {}) {
        const { comment, moderation } = await commentsApi.create(postId, text, mentions);
        if (mentionsAi(comment.mentions)) refreshJobs();
        setNotice(moderationMessage(moderation) || "");
        setComments((prev) => [...prev, comment]);
        setTotal((t) => t + 1);
        onCountChange?.(1);
    }

    function handleRemoved(commentId, removedCount) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
        setTotal((t) => Math.max(0, t - 1));
        onCountChange?.(-removedCount);
    }

    return (
        <GptJobsContext.Provider value={{ ...gpt, gptBlockedReason }}>
        <section className="comments" aria-label="Comments">
            <h3>Comments</h3>

            <GptJobStatus job={gpt.latest.get(sourceKey("post", postId))} onRetry={gpt.retry} />
            <BodyForm
                placeholder="Write a comment… Type @ to ask GPT"
                label="New comment"
                submitLabel="Comment"
                submitIcon="comment"
                pendingLabel="Posting…"
                onSubmit={addComment}
                allowMentions
                gptBlockedReason={gptBlockedReason}
            />
            {notice && <p className="state state-notice" role="status">{notice}</p>}

            {status === "loading" && <Loader text="Loading comments…" />}
            {status === "error" && <ErrorMessage message={error} onRetry={retry} />}
            {status === "ready" && comments.length === 0 && <EmptyState>No comments yet. Be the first to comment.</EmptyState>}

            {status === "ready" && comments.length > 0 && (
                <ul className="comment-list">
                    {comments.map((comment) => (
                        <CommentItem
                            key={comment.id}
                            comment={comment}
                            postId={postId}
                            depth={0}
                            onRemoved={handleRemoved}
                            onCountChange={onCountChange}
                        />
                    ))}
                </ul>
            )}

            {status === "ready" && comments.length < total && (
                <button type="button" className="btn" onClick={loadMore} disabled={loadingMore}>
                    <Icon name="more" />{loadingMore ? "Loading…" : "Load more comments"}
                </button>
            )}
            <ErrorMessage message={moreError} />
        </section>
        </GptJobsContext.Provider>
    );
}

/**
 * One comment or reply. Replies are loaded on demand from
 * GET /comments/:id/replies and rendered underneath their parent.
 */
function CommentItem({ comment: initial, postId, depth, onRemoved, onCountChange }) {
    const { user } = useAuth();
    const [comment, setComment] = useState(initial);
    const [replyCount, setReplyCount] = useState(initial.replyCount);
    const [replies, setReplies] = useState(null);     // null = not loaded yet
    const [showReplies, setShowReplies] = useState(false);
    const [repliesStatus, setRepliesStatus] = useState("idle");
    const [repliesError, setRepliesError] = useState("");
    const [editing, setEditing] = useState(false);
    const [replying, setReplying] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const gpt = useGptJobsContext();

    const isAuthor = user && comment.author.id === user.id;
    // moderationStatus is sent to the author only; replies need a published comment.
    const canReply = !comment.moderationStatus || comment.moderationStatus === "published";

    async function loadReplies() {
        setRepliesStatus("loading");
        setRepliesError("");
        try {
            const { items, meta } = await commentsApi.listReplies(comment.id, { limit: 100 });
            setReplies(items);
            setReplyCount(meta.total);
            setRepliesStatus("ready");
        } catch (err) {
            setRepliesError(getErrorMessage(err, "Could not load replies."));
            setRepliesStatus("error");
        }
    }

    // A GPT answer to this comment arrives as a reply: show it.
    useOnGptReply(gpt?.completions, sourceKey("comment", comment.id), (n) => {
        setReplyCount((c) => c + n);
        onCountChange?.(n);
        setShowReplies(true);
        loadReplies();
    });

    function toggleReplies() {
        const next = !showReplies;
        setShowReplies(next);
        if (next && replies === null) loadReplies();
    }

    async function addReply(text, { mentions } = {}) {
        const { comment: reply, moderation } = await commentsApi.reply(comment.id, postId, text, mentions);
        if (mentionsAi(reply.mentions)) gpt?.refresh();
        setNotice(moderationMessage(moderation) || "");
        setReplying(false);
        setReplyCount((n) => n + 1);
        onCountChange?.(1);

        if (replies === null) {
            setShowReplies(true);
            await loadReplies(); // includes the new reply
        } else {
            setReplies((prev) => [...prev, reply]);
            setShowReplies(true);
        }
    }

    async function saveEdit(text, { mentions } = {}) {
        const { comment: updated, moderation } = await commentsApi.update(comment.id, text, mentions);
        setComment(updated);
        if (mentionsAi(updated.mentions)) gpt?.refresh();
        setNotice(moderationMessage(moderation) || "");
        setEditing(false);
    }

    async function handleDelete() {
        const extra = replyCount > 0 ? " Its replies will be deleted too." : "";
        if (!window.confirm(`Delete this ${depth === 0 ? "comment" : "reply"}?${extra}`)) return;

        setDeleting(true);
        setError("");
        try {
            const result = await commentsApi.remove(comment.id);
            onRemoved(comment.id, 1 + result.deletedReplies);
        } catch (err) {
            setError(getErrorMessage(err, "Could not delete."));
            setDeleting(false);
        }
    }

    function handleChildRemoved(childId, removedCount) {
        setReplies((prev) => (prev || []).filter((r) => r.id !== childId));
        setReplyCount((n) => Math.max(0, n - 1));
        onCountChange?.(-removedCount);
    }

    return (
        <li className={`comment depth-${Math.min(depth, 4)}`} data-comment-id={comment.id}>
            <div className="comment-box">
                <p className="meta byline">
                    <Avatar user={comment.author} size="sm" />
                    <Link to={`/users/${comment.author.id}`}>{comment.author.name}</Link>
                    {comment.aiGenerated && <span className="tag tag-ai" title="Written by GPT, an AI">AI</span>}
                    {" · "}{formatDate(comment.createdAt)}
                    {depth > 0 && <span className="tag">reply</span>}
                    <ModerationTags status={comment.moderationStatus} />
                </p>

                {editing ? (
                    <BodyForm
                        initialValue={comment.body}
                        label="Edit comment"
                        submitLabel="Save"
                        submitIcon="save"
                        pendingLabel="Saving…"
                        resetOnSuccess={false}
                        onSubmit={saveEdit}
                        onCancel={() => setEditing(false)}
                        rows={2}
                        allowMentions
                        initialMentions={comment.mentions || []}
                        gptBlockedReason={gpt?.gptBlockedReason}
                    />
                ) : (
                    <>
                        <MentionText className="comment-body" text={comment.body} mentions={comment.mentions} />
                        <ModerationNote status={comment.moderationStatus} reason={comment.moderationReason} />
                    </>
                )}
                {notice && <p className="state state-notice" role="status">{notice}</p>}
                {gpt && <GptJobStatus job={gpt.latest.get(sourceKey("comment", comment.id))} onRetry={gpt.retry} />}

                {!editing && (
                    <div className="comment-actions">
                        {canReply && (
                            <button type="button" className="link-btn" onClick={() => setReplying((r) => !r)}><Icon name="reply" />Reply</button>
                        )}
                        {replyCount > 0 && (
                            <button type="button" className="link-btn" onClick={toggleReplies}>
                                <Icon name="comment" />{showReplies ? "Hide replies" : `View replies (${replyCount})`}
                            </button>
                        )}
                        {isAuthor && (
                            <>
                                <button type="button" className="link-btn" onClick={() => setEditing(true)}><Icon name="edit" />Edit</button>
                                <button
                                    type="button"
                                    className="link-btn"
                                    onClick={() => setShowHistory((h) => !h)}
                                    aria-expanded={showHistory}
                                    aria-controls={`comment-history-${comment.id}`}
                                >
                                    <Icon name="history" />{showHistory ? "Hide history" : "History"}
                                </button>
                                <button type="button" className="link-btn danger" onClick={handleDelete} disabled={deleting}>
                                    <Icon name="delete" />{deleting ? "Deleting…" : "Delete"}
                                </button>
                            </>
                        )}
                    </div>
                )}
                {error && <p className="field-error" role="alert">{error}</p>}

                {isAuthor && showHistory && (
                    <AuditHistory
                        compact
                        id={`comment-history-${comment.id}`}
                        userId={user.id}
                        recordId={comment.id}
                        sources={COMMENT_SOURCES}
                        fieldLabels={COMMENT_FIELD_LABELS}
                        heading={`Edit history of this ${depth === 0 ? "comment" : "reply"}`}
                        refreshKey={comment.body}
                    />
                )}

                {replying && (
                    <BodyForm
                        placeholder={`Reply to ${comment.author.name}…`}
                        label="Reply"
                        submitLabel="Reply"
                        submitIcon="reply"
                        pendingLabel="Replying…"
                        onSubmit={addReply}
                        onCancel={() => setReplying(false)}
                        rows={2}
                        allowMentions
                        gptBlockedReason={gpt?.gptBlockedReason}
                    />
                )}
            </div>

            {showReplies && (
                <div className="replies">
                    {repliesStatus === "loading" && <Loader text="Loading replies…" />}
                    {repliesStatus === "error" && <ErrorMessage message={repliesError} onRetry={loadReplies} />}
                    {replies && replies.length > 0 && (
                        <ul className="comment-list">
                            {replies.map((reply) => (
                                <CommentItem
                                    key={reply.id}
                                    comment={reply}
                                    postId={postId}
                                    depth={depth + 1}
                                    onRemoved={handleChildRemoved}
                                    onCountChange={onCountChange}
                                />
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </li>
    );
}
