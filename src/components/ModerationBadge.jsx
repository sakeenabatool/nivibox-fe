import Icon from "./Icon";

const STATUS_LABELS = {
    pending_review: { text: "Pending review", className: "tag tag-warning" },
    rejected: { text: "Rejected", className: "tag tag-danger" }
};

/**
 * Author-only status of a post or comment: "Private", "Pending review" or
 * "Rejected", plus the moderator's (or the automated check's) reason.
 * The API sends moderationStatus / visibility only to the author, so for
 * anyone else this renders nothing.
 */
export function ModerationTags({ status, visibility }) {
    const label = STATUS_LABELS[status];

    return (
        <>
            {visibility === "private" && (
                <span className="tag tag-private"><Icon name="private" size={12} />Private</span>
            )}
            {label && <span className={label.className}>{label.text}</span>}
        </>
    );
}

/** The reason under the content, only while the item is not published. */
export function ModerationNote({ status, reason }) {
    if (!STATUS_LABELS[status]) return null;

    const lead = status === "rejected"
        ? "Rejected by a moderator. Only you can see this."
        : "Hidden from other people until it is reviewed. Only you can see it for now.";

    return (
        <p className={`moderation-note ${status === "rejected" ? "is-rejected" : "is-pending"}`} role="status">
            <Icon name="alert" />
            <span>
                {lead}
                {reason && <> <strong>Reason:</strong> {reason}</>}
            </span>
        </p>
    );
}
