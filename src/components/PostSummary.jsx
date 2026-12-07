import { useEffect, useRef, useState } from "react";
import axios from "axios";

import { aiApi, postsApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import Icon from "./Icon";

const SUMMARY_MAX = 500;   // the server's limit (utils/schemas.js)

/**
 * The author's summary panel on their own post (the API sends the summary
 * fields to the author only).
 *
 * - "Suggest summary" asks the server for an AI draft of the SAVED post. The
 *   draft is shown in a textarea and is not saved: Accept saves it (as edited),
 *   Edit unlocks the text, Discard drops it.
 * - Private posts need an explicit "Send" every time.
 * - A saved summary whose post changed since is marked "Outdated", with
 *   "Regenerate". If the post changes while a draft is open, Accept answers
 *   409 and the author is asked to regenerate.
 * `onUpdated(post)` receives the post after a save or removal.
 */
export default function PostSummary({ post, onUpdated }) {
    const [phase, setPhase] = useState("idle");   // idle | confirming | loading | draft | saving | error
    const [draft, setDraft] = useState(null);      // { summary, sourceHash, generatedAt }
    const [text, setText] = useState("");
    const [editing, setEditing] = useState(false);
    const [error, setError] = useState("");
    const [errorAction, setErrorAction] = useState(null);   // "generate" | "save" | "remove"
    const controllerRef = useRef(null);
    const textareaRef = useRef(null);

    const isPrivate = post.visibility === "private";
    const busy = phase === "loading" || phase === "saving";

    useEffect(() => () => controllerRef.current?.abort(), []);

    function fail(err, action, fallback) {
        setError(getErrorMessage(err, fallback));
        setErrorAction(action);
        setPhase("error");
    }

    function requestDraft() {
        if (isPrivate) setPhase("confirming");
        else generate(false);
    }

    async function generate(confirmPrivateSend) {
        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;

        setPhase("loading");
        setError("");
        try {
            const { draft: next } = await aiApi.suggestSummary(post.id, { confirmPrivateSend }, { signal: controller.signal });
            setDraft(next);
            setText(next.summary);
            setEditing(false);
            setPhase("draft");
        } catch (err) {
            if (axios.isCancel(err)) {
                setPhase(draft ? "draft" : "idle");
                return;
            }
            if (getErrorCode(err) === "PRIVATE_SEND_NOT_CONFIRMED") {
                setPhase("confirming");
                return;
            }
            fail(err, "generate", "Could not generate a summary.");
        } finally {
            if (controllerRef.current === controller) controllerRef.current = null;
        }
    }

    async function accept() {
        const value = text.trim();
        if (!value) {
            setError("The summary cannot be empty.");
            setErrorAction(null);
            return;
        }
        setPhase("saving");
        setError("");
        try {
            const { post: updated } = await postsApi.saveSummary(post.id, value, draft?.sourceHash);
            onUpdated?.(updated);
            setDraft(null);
            setEditing(false);
            setPhase("idle");
        } catch (err) {
            if (getErrorCode(err) === "CONTENT_CHANGED") {
                setError("The post was edited after this draft was made. Regenerate the summary for the current text.");
                setErrorAction("generate");
                setPhase("error");
                return;
            }
            fail(err, "save", "Could not save the summary.");
        }
    }

    function discardDraft() {
        controllerRef.current?.abort();
        setDraft(null);
        setEditing(false);
        setError("");
        setPhase("idle");
    }

    async function removeSaved() {
        setPhase("saving");
        setError("");
        try {
            const { post: updated } = await postsApi.clearSummary(post.id);
            onUpdated?.(updated);
            setPhase("idle");
        } catch (err) {
            fail(err, "remove", "Could not remove the summary.");
        }
    }

    function retry() {
        if (errorAction === "save") accept();
        else if (errorAction === "remove") removeSaved();
        else requestDraft();
    }

    function startEditing() {
        setEditing(true);
        // Focus after the textarea becomes editable.
        setTimeout(() => textareaRef.current?.focus(), 0);
    }

    const hasSaved = Boolean(post.summary);
    const showDraft = draft && (phase === "draft" || phase === "saving" || (phase === "error" && errorAction === "save"));

    return (
        <section className="post-summary" aria-label="Summary">
            {hasSaved && !showDraft && (
                <div className={`summary-saved${post.summaryOutdated ? " is-outdated" : ""}`}>
                    <p className="summary-label">
                        <Icon name="sparkle" size={14} />Summary
                        {post.summaryOutdated && <span className="tag tag-warning">Outdated</span>}
                        <span className="hint">Only you can see this.</span>
                    </p>
                    <p className="summary-text">{post.summary}</p>
                    {post.summaryOutdated && (
                        <p className="meta">The post changed after this summary was saved, so it may no longer match.</p>
                    )}
                </div>
            )}

            {phase === "confirming" && (
                <div className="state state-notice suggest-confirm" role="alert">
                    <p>
                        <Icon name="private" size={14} /> This post is <strong>private</strong>. To suggest a summary, its title
                        and text will be sent to OpenAI, an external AI service. Nothing is saved until you accept it.
                    </p>
                    <div className="form-actions">
                        <button type="button" className="btn btn-small btn-primary" onClick={() => generate(true)}>
                            <Icon name="share" />Send for a summary
                        </button>
                        <button type="button" className="btn btn-small" onClick={() => setPhase(draft ? "draft" : "idle")}>
                            <Icon name="cancel" />Don't send
                        </button>
                    </div>
                </div>
            )}

            {phase === "loading" && (
                <p className="meta" role="status">
                    Writing a summary…{" "}
                    <button type="button" className="link-btn" onClick={() => controllerRef.current?.abort()}>Cancel</button>
                </p>
            )}

            {showDraft && (
                <div className="summary-draft">
                    <label htmlFor={`summary-draft-${post.id}`} className="summary-label">
                        <Icon name="sparkle" size={14} />Draft summary <span className="hint">(not saved yet)</span>
                    </label>
                    <textarea
                        id={`summary-draft-${post.id}`}
                        ref={textareaRef}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        readOnly={!editing}
                        maxLength={SUMMARY_MAX}
                        rows={3}
                        disabled={phase === "saving"}
                    />
                    <p className="hint">AI-generated: check it against your post before accepting. {text.length}/{SUMMARY_MAX}</p>
                    <div className="form-actions">
                        <button type="button" className="btn btn-small btn-primary" onClick={accept} disabled={phase === "saving"}>
                            <Icon name="approve" />{phase === "saving" ? "Saving…" : "Accept"}
                        </button>
                        {!editing && (
                            <button type="button" className="btn btn-small" onClick={startEditing} disabled={phase === "saving"}>
                                <Icon name="edit" />Edit
                            </button>
                        )}
                        <button type="button" className="btn btn-small" onClick={discardDraft} disabled={phase === "saving"}>
                            <Icon name="cancel" />Discard
                        </button>
                    </div>
                </div>
            )}

            {phase === "error" && error && (
                <div className="state state-error" role="alert">
                    <span>{error}</span>
                    {errorAction && getRetryLabel(errorAction) && (
                        <button type="button" className="btn btn-small" onClick={retry}>
                            <Icon name="retry" />{getRetryLabel(errorAction)}
                        </button>
                    )}
                </div>
            )}
            {phase !== "error" && error && <p className="field-error" role="alert">{error}</p>}

            {!showDraft && phase !== "confirming" && phase !== "loading" && (
                <div className="form-actions">
                    <button type="button" className="btn btn-small" onClick={requestDraft} disabled={busy}>
                        <Icon name="sparkle" />
                        {!hasSaved ? "Suggest summary" : post.summaryOutdated ? "Regenerate" : "Suggest a new summary"}
                    </button>
                    {hasSaved && (
                        <button type="button" className="btn btn-small" onClick={removeSaved} disabled={busy}>
                            <Icon name="delete" />Remove summary
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}

function getRetryLabel(action) {
    if (action === "generate") return "Try again";
    if (action === "save") return "Retry saving";
    if (action === "remove") return "Retry";
    return null;
}
