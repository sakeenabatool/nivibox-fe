/**
 * The server's message after a create, edit or re-check (e.g. "Your post was
 * flagged…"), or null when there is nothing to tell the author.
 */
export function moderationMessage(moderation) {
    return moderation && moderation.message ? moderation.message : null;
}
