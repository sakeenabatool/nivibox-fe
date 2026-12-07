import { useEffect, useEffectEvent, useRef, useState } from "react";
import axios from "axios";

import { aiApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import Icon from "./Icon";

// Wait this long after the last keystroke before asking again.
const DEBOUNCE_MS = 1000;

const INITIAL = {
    phase: "idle",        // idle | confirming | loading | ready | error
    suggestions: [],
    requestText: null,    // text of the latest request (in flight or finished)
    sentText: null,       // text the shown suggestions are for
    error: "",
    errorCode: null
};

/**
 * "Suggest categories" for the post form. The server asks OpenAI for up to 3
 * of the predefined categories and returns them with a short reason. Nothing
 * is selected or saved here: clicking a suggestion only sets the form's
 * category picker, and the author still saves the post themselves.
 *
 * - Private posts (chosen in the form, or a saved private post being edited)
 *   show a notice and need an explicit "Send" every time; their text is never
 *   sent automatically.
 * - After the first request, editing the title or body cancels any request in
 *   flight and marks the suggestions out of date. For public posts they are
 *   fetched again 1 s after typing stops; for private posts the author is
 *   asked to re-run (and confirm) instead.
 */
export default function CategorySuggestions({ title, body, visibility, savedPrivate, postId, selected, onPick }) {
    const [state, setState] = useState(INITIAL);
    const controllerRef = useRef(null);

    const postText = `${title.trim()}\n\n${body.trim()}`.trim();
    const isPrivate = visibility === "private" || Boolean(savedPrivate);
    const requested = state.requestText !== null;
    const stale = state.phase === "ready" && state.sentText !== postText;

    async function send(confirmPrivateSend) {
        const text = postText;
        if (!text) return;

        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;

        setState((s) => ({ ...s, phase: "loading", requestText: text, error: "", errorCode: null }));
        try {
            const { suggestions } = await aiApi.suggestCategories(
                { postText: text, visibility, postId, confirmPrivateSend },
                { signal: controller.signal }
            );
            setState((s) => ({ ...s, phase: "ready", suggestions, sentText: text }));
        } catch (err) {
            if (axios.isCancel(err)) {
                // Replaced by newer text: keep what was shown (now out of date).
                setState((s) => ({ ...s, phase: s.sentText === null ? "idle" : "ready" }));
                return;
            }
            const code = getErrorCode(err);
            if (code === "PRIVATE_SEND_NOT_CONFIRMED") {
                setState((s) => ({ ...s, phase: "confirming" }));
                return;
            }
            setState((s) => ({
                ...s,
                phase: "error",
                errorCode: code ?? null,
                error: getErrorMessage(err, "Could not get suggestions.")
            }));
        } finally {
            if (controllerRef.current === controller) controllerRef.current = null;
        }
    }

    /** Button, retry and re-run: private text always goes through the confirm step. */
    function request() {
        if (isPrivate) {
            controllerRef.current?.abort();
            setState((s) => ({ ...s, phase: "confirming" }));
        } else {
            send(false);
        }
    }

    const autoRerun = useEffectEvent(() => send(false));

    // Text changed after a request: cancel the request in flight, then (public
    // posts only, and not after an error such as a rate limit) ask again once
    // typing stops.
    useEffect(() => {
        if (!requested || postText === state.requestText) return undefined;

        controllerRef.current?.abort();
        if (isPrivate || !postText || state.phase === "error" || state.phase === "confirming") return undefined;

        const timer = setTimeout(autoRerun, DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [postText, isPrivate, requested, state.requestText, state.phase]);

    // Cancel on unmount (e.g. the edit form is closed).
    useEffect(() => () => controllerRef.current?.abort(), []);

    const loading = state.phase === "loading";

    return (
        <div className="suggest-box">
            <div className="suggest-head">
                <button
                    type="button"
                    className="btn btn-small"
                    onClick={request}
                    disabled={!postText || loading || state.phase === "confirming"}
                    title={postText ? undefined : "Write a title or text first"}
                >
                    <Icon name="sparkle" />
                    {loading ? "Suggesting…" : requested ? "Suggest again" : "Suggest categories"}
                </button>
                {loading && (
                    <button type="button" className="link-btn" onClick={() => controllerRef.current?.abort()}>Cancel</button>
                )}
                <span className="hint">AI suggestions; you choose the category.</span>
            </div>

            {state.phase === "confirming" && (
                <div className="state state-notice suggest-confirm" role="alert">
                    <p>
                        <Icon name="private" size={14} /> This post is <strong>private</strong>. To suggest categories, its title
                        and text will be sent to OpenAI, an external AI service. Nothing is saved or published.
                    </p>
                    <div className="form-actions">
                        <button type="button" className="btn btn-small btn-primary" onClick={() => send(true)} disabled={!postText}>
                            <Icon name="share" />Send for suggestions
                        </button>
                        <button type="button" className="btn btn-small" onClick={() => setState((s) => ({ ...s, phase: s.sentText === null ? "idle" : "ready" }))}>
                            <Icon name="cancel" />Don't send
                        </button>
                    </div>
                </div>
            )}

            {loading && <p className="meta" role="status">Asking the AI for categories…</p>}

            {state.phase === "error" && (
                <div className="state state-error" role="alert">
                    <span>{state.error}</span>
                    {state.errorCode !== "RATE_LIMITED" && (
                        <button type="button" className="btn btn-small" onClick={request}><Icon name="retry" />Try again</button>
                    )}
                </div>
            )}

            {state.phase === "ready" && !stale && state.suggestions.length === 0 && (
                <p className="meta" role="status">No category clearly fits. Pick one yourself.</p>
            )}

            {(state.phase === "ready" || loading) && state.suggestions.length > 0 && (
                <>
                    {stale && (
                        <p className="meta suggest-stale" role="status">
                            The text changed, so these may be out of date.{" "}
                            {isPrivate
                                ? <button type="button" className="link-btn" onClick={request}>Re-run suggestions</button>
                                : "Updating when you stop typing…"}
                        </p>
                    )}
                    <ul className={`suggest-list${stale || loading ? " is-stale" : ""}`} aria-label="Suggested categories">
                        {state.suggestions.map((s) => (
                            <li key={s.categoryId}>
                                <button
                                    type="button"
                                    className={`suggest-card${selected === s.categoryId ? " is-selected" : ""}`}
                                    aria-pressed={selected === s.categoryId}
                                    onClick={() => onPick(s.categoryId)}
                                >
                                    <strong>{s.categoryId}</strong>
                                    <span>{s.reason}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}
