import { useState } from "react";

import { getErrorMessage } from "../api/client";
import { hasGptToken } from "../utils/mentions";
import Icon from "./Icon";
import MentionTextarea from "./MentionTextarea";

/**
 * A single-textarea form used for comments, replies, edits and messages.
 * `onSubmit(text)` must return a promise; the form shows the API's error
 * message on failure and clears itself on success (unless resetOnSuccess=false).
 * `onError(error)` may return true to say "handled", suppressing the inline message.
 *
 * With `allowMentions` (comments and replies), "@" offers GPT and
 * onSubmit(text, { mentions }) gets the SELECTED mentions ([{ userId }]).
 * `initialMentions` is the saved item's list (edits); `gptBlockedReason`
 * disables GPT (private post without the owner's opt-in).
 */
export default function BodyForm({
    initialValue = "",
    placeholder,
    submitLabel = "Send",
    pendingLabel = "Sending…",
    onSubmit,
    onCancel,
    onError,
    maxLength = 2000,
    rows = 3,
    resetOnSuccess = true,
    label,
    submitIcon = "send",
    allowMentions = false,
    initialMentions = [],
    gptBlockedReason
}) {
    const [text, setText] = useState(initialValue);
    const [selected, setSelected] = useState(() => initialMentions.find((m) => m.type === "ai") || null);
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (pending) return;

        setPending(true);
        setError("");

        try {
            if (allowMentions) {
                const mentions = selected && hasGptToken(text) ? [{ userId: selected.userId }] : [];
                await onSubmit(text, { mentions });
            } else {
                await onSubmit(text);
            }
            if (resetOnSuccess) {
                setText("");
                setSelected(null);
            }
        } catch (err) {
            const handled = onError ? onError(err) : false;
            if (!handled) setError(getErrorMessage(err));
        } finally {
            setPending(false);
        }
    }

    return (
        <form className="body-form" onSubmit={handleSubmit}>
            {allowMentions ? (
                <MentionTextarea
                    aria-label={label || placeholder}
                    value={text}
                    onChange={setText}
                    selected={selected}
                    onSelectedChange={setSelected}
                    blockedReason={gptBlockedReason}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    rows={rows}
                    required
                />
            ) : (
                <textarea
                    aria-label={label || placeholder}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    rows={rows}
                    required
                />
            )}
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={pending}>
                    <Icon name={submitIcon} />{pending ? pendingLabel : submitLabel}
                </button>
                {onCancel && (
                    <button type="button" className="btn" onClick={onCancel} disabled={pending}>
                        <Icon name="cancel" />Cancel
                    </button>
                )}
            </div>
        </form>
    );
}
