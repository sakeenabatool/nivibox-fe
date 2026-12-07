import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { adminApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import { EmptyState, ErrorMessage, Loader, Notice } from "../components/Feedback";
import Icon from "../components/Icon";
import { formatDate } from "../utils/format";

const PAGE_SIZE = 20;
const REASON_MAX = 1000;   // the server's limit (utils/schemas.js)

const FILTERS = [
    { value: "", label: "All" },
    { value: "post", label: "Posts" },
    { value: "comment", label: "Comments" }
];

const itemKey = (item) => `${item.type}-${item.id}`;

/** Adds queue items, skipping any already shown (the queue can shift while paging). */
function mergeItems(existing, incoming) {
    const seen = new Set(existing.map(itemKey));
    return [...existing, ...incoming.filter((item) => !seen.has(itemKey(item)))];
}

/**
 * Admin review queue: posts and comments that automated moderation held back,
 * oldest first. Reached only through AdminRoute, but every call is checked
 * again by the server (requireAdmin), which is the real protection.
 */
export default function AdminReviewPage() {
    const [filter, setFilter] = useState("");
    const [queue, setQueue] = useState({ filter: null, items: [], total: 0 });
    const [failure, setFailure] = useState(null);          // { filter, message }
    const [reloadKey, setReloadKey] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState("");
    const [done, setDone] = useState("");                  // last successful decision

    useEffect(() => {
        let cancelled = false;

        adminApi.queue({ type: filter, limit: PAGE_SIZE })
            .then(({ items, meta }) => {
                if (!cancelled) setQueue({ filter, items, total: meta.total });
            })
            .catch((err) => {
                if (!cancelled) setFailure({ filter, message: getErrorMessage(err, "Could not load the review queue.") });
            });

        return () => { cancelled = true; };
    }, [filter, reloadKey]);

    // Derived: data or an error for the CURRENT filter (and reload), else still loading.
    const failed = failure && failure.filter === filter ? failure : null;
    const ready = !failed && queue.filter === filter;
    const status = failed ? "error" : ready ? "ready" : "loading";

    function reload() {
        setFailure(null);
        setQueue((q) => ({ ...q, filter: null }));
        setMoreError("");
        setReloadKey((k) => k + 1);
    }

    function selectFilter(value) {
        if (value === filter) return;
        setDone("");
        setFailure(null);
        setFilter(value);
    }

    async function loadMore() {
        setLoadingMore(true);
        setMoreError("");
        try {
            // Decided items have left the server's queue too, so the offset is simply what is shown.
            const { items, meta } = await adminApi.queue({ type: filter, limit: PAGE_SIZE, offset: queue.items.length });
            setQueue((q) => ({ ...q, items: mergeItems(q.items, items), total: meta.total }));
        } catch (err) {
            setMoreError(getErrorMessage(err, "Could not load more items."));
        } finally {
            setLoadingMore(false);
        }
    }

    /** Removes an item that is no longer pending (decided here or by someone else). */
    function removeItem(item, message) {
        setQueue((q) => ({
            ...q,
            items: q.items.filter((i) => itemKey(i) !== itemKey(item)),
            total: Math.max(0, q.total - 1)
        }));
        if (message) setDone(message);
    }

    return (
        <div className="page admin-review">
            <h1><Icon name="review" size={22} />Review queue</h1>
            <p className="hint">
                Posts and comments held back by automated moderation, oldest first. Approved content becomes visible
                according to its own visibility; rejected content stays hidden, and its author sees your reason.
            </p>

            <div className="review-filters" role="group" aria-label="Show">
                {FILTERS.map((f) => (
                    <button
                        key={f.value || "all"}
                        type="button"
                        className={`category-chip${filter === f.value ? " active" : ""}`}
                        aria-pressed={filter === f.value}
                        onClick={() => selectFilter(f.value)}
                    >
                        {f.label}
                    </button>
                ))}
                <button type="button" className="btn btn-small" onClick={reload} disabled={status === "loading"}>
                    <Icon name="retry" />Refresh
                </button>
            </div>

            {done && <Notice>{done}</Notice>}

            {status === "loading" && <Loader text="Loading the review queue…" />}
            {status === "error" && <ErrorMessage message={failed.message} onRetry={reload} />}
            {status === "ready" && queue.items.length === 0 && (
                <EmptyState>Nothing to review. Everything has been checked.</EmptyState>
            )}

            {status === "ready" && queue.items.length > 0 && (
                <>
                    <p className="meta">{queue.total === 1 ? "1 item waiting" : `${queue.total} items waiting`}</p>
                    <ul className="review-list">
                        {queue.items.map((item) => (
                            <ReviewItem key={itemKey(item)} item={item} onRemove={removeItem} />
                        ))}
                    </ul>
                </>
            )}

            {status === "ready" && queue.items.length < queue.total && (
                <button type="button" className="btn" onClick={loadMore} disabled={loadingMore}>
                    <Icon name="more" />{loadingMore ? "Loading…" : "Load more"}
                </button>
            )}
            <ErrorMessage message={moreError} />
        </div>
    );
}

/** The latest automated check: flagged categories and the highest scores, or the error. */
function AiDetails({ check }) {
    if (!check) return <p className="meta">No automated check recorded.</p>;

    if (check.status === "error") {
        return (
            <p className="ai-details is-error">
                <Icon name="alert" />Automated check failed ({check.error}) on {formatDate(check.checkedAt)}. Review it manually.
            </p>
        );
    }

    return (
        <div className="ai-details">
            <p>
                <strong>{check.status === "flagged" ? "Flagged by AI" : "Not flagged by AI"}</strong>
                {check.flaggedCategories.length > 0 && <>: {check.flaggedCategories.join(", ")}</>}
                <span className="meta"> · {check.model} · {formatDate(check.checkedAt)}</span>
            </p>
            <ul className="score-list" aria-label="Highest category scores">
                {check.topScores.map(({ category, score }) => (
                    <li key={category} className={check.flaggedCategories.includes(category) ? "is-flagged" : undefined}>
                        <span>{category}</span>
                        <span className="score-bar" aria-hidden="true"><span style={{ width: `${Math.round(score * 100)}%` }} /></span>
                        <span className="score-value">{score.toFixed(2)}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** One pending item with its decision controls. */
function ReviewItem({ item, onRemove }) {
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(null);        // "approved" | "rejected" while sending
    const [error, setError] = useState("");
    const [conflict, setConflict] = useState(null); // { code, message }

    const noun = item.type === "post" ? "post" : "comment";
    const reasonId = `reason-${item.type}-${item.id}`;

    async function submit(decision) {
        const trimmed = reason.trim();
        if (decision === "rejected" && !trimmed) {
            setError("Write a reason before rejecting. The author will see it.");
            return;
        }

        setBusy(decision);
        setError("");
        try {
            await adminApi.decide(item.type, item.id, { decision, reason: trimmed, contentHash: item.contentHash });
            onRemove(item, `${noun === "post" ? "Post" : "Comment"} #${item.id} ${decision === "approved" ? "approved" : "rejected"}.`);
        } catch (err) {
            const code = getErrorCode(err);
            if (code === "ALREADY_REVIEWED") {
                setConflict({ code, message: `Another admin already reviewed this ${noun}. No change was made.` });
            } else if (code === "CONTENT_CHANGED") {
                setConflict({ code, message: `The author edited this ${noun} after the queue was loaded. Refresh the queue and review the new version.` });
            } else {
                setError(getErrorMessage(err, "Could not save the decision."));
            }
            setBusy(null);
        }
    }

    return (
        <li className="card review-item" data-review={itemKey(item)}>
            <p className="meta byline">
                <span className="tag">{noun}</span>
                {item.isPrivate && <span className="tag tag-private"><Icon name="private" size={12} />Private</span>}
                <span>by <Link to={`/users/${item.author.id}`}>{item.author.name}</Link> · {formatDate(item.createdAt)}</span>
            </p>

            {item.type === "post" ? (
                <>
                    <h2 className="post-title">{item.content.title}</h2>
                    <p className="meta">Category: {item.content.category}</p>
                    <p className="post-body">{item.content.body}</p>
                </>
            ) : (
                <>
                    <p className="meta">
                        {item.content.parentCommentId ? "Reply" : "Comment"} on post “{item.content.post.title}”
                        {item.content.post.visibility === "private" && " (private post)"}
                    </p>
                    <p className="comment-body">{item.content.body}</p>
                </>
            )}

            {item.isPrivate && (
                <p className="meta"><Icon name="private" size={12} /> Private: only its author can see it, even after approval. Shown to you for review only.</p>
            )}

            <AiDetails check={item.latestCheck} />

            {conflict ? (
                <div className="state state-notice review-conflict" role="alert">
                    <span>{conflict.message}</span>
                    <button type="button" className="btn btn-small" onClick={() => onRemove(item, "")}>
                        <Icon name="cancel" />Remove from list
                    </button>
                </div>
            ) : (
                <div className="review-actions">
                    <label htmlFor={reasonId} className="review-reason-label">
                        Reason <span className="hint">(required to reject; shown to the author)</span>
                    </label>
                    <textarea
                        id={reasonId}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={REASON_MAX}
                        rows={2}
                        placeholder="e.g. Harassment of another member"
                        disabled={busy !== null}
                    />
                    <p className="hint">{reason.length}/{REASON_MAX}</p>
                    {error && <p className="field-error" role="alert">{error}</p>}
                    <div className="form-actions">
                        <button type="button" className="btn btn-primary" onClick={() => submit("approved")} disabled={busy !== null}>
                            <Icon name="approve" />{busy === "approved" ? "Approving…" : "Approve"}
                        </button>
                        <button type="button" className="btn btn-danger" onClick={() => submit("rejected")} disabled={busy !== null}>
                            <Icon name="reject" />{busy === "rejected" ? "Rejecting…" : "Reject"}
                        </button>
                    </div>
                </div>
            )}
        </li>
    );
}
