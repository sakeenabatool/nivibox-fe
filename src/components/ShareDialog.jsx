import { useEffect, useRef, useState } from "react";

import { postsApi, usersApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import { mergeById } from "../utils/format";
import Avatar from "./Avatar";
import { EmptyState, ErrorMessage, Loader } from "./Feedback";
import Icon from "./Icon";

const PAGE_SIZE = 20;

/**
 * Modal list of all other users, each with a Send button. Sending shares the
 * post with that user as a chat message. Several users can be sent to before
 * closing. `onShared(shareCount)` reports the post's new share count.
 */
export default function ShareDialog({ post, onShared, onClose }) {
    const dialogRef = useRef(null);
    const [users, setUsers] = useState([]);
    const [total, setTotal] = useState(0);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    // Per user id: "sending" | "sent" | { error: message }
    const [sendState, setSendState] = useState({});

    // Open as a modal: focus is trapped inside and Esc closes it.
    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) dialog.showModal();
    }, []);

    useEffect(() => {
        let cancelled = false;

        usersApi.list({ search, limit: PAGE_SIZE })
            .then(({ items, meta }) => {
                if (cancelled) return;
                setUsers(items);
                setTotal(meta.total);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                setError(getErrorMessage(err, "Could not load people."));
                setStatus("error");
            });

        return () => { cancelled = true; };
    }, [search, reloadKey]);

    function handleSearch(event) {
        event.preventDefault();
        setStatus("loading");
        setSearch(searchInput.trim());
        setReloadKey((k) => k + 1);
    }

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    async function loadMore() {
        setLoadingMore(true);
        try {
            const { items, meta } = await usersApi.list({ search, limit: PAGE_SIZE, offset: users.length });
            setUsers((prev) => mergeById(prev, items));
            setTotal(meta.total);
        } catch (err) {
            setError(getErrorMessage(err, "Could not load more people."));
        } finally {
            setLoadingMore(false);
        }
    }

    async function sendTo(user) {
        setSendState((s) => ({ ...s, [user.id]: "sending" }));
        try {
            const { shareCount } = await postsApi.share(post.id, user.id);
            setSendState((s) => ({ ...s, [user.id]: "sent" }));
            onShared(shareCount);
        } catch (err) {
            const message = getErrorCode(err) === "USER_BLOCKED"
                ? `You can't send this to ${user.name} because one of you has blocked the other.`
                : getErrorMessage(err, "Could not share the post.");
            setSendState((s) => ({ ...s, [user.id]: { error: message } }));
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="share-dialog"
            aria-labelledby={`share-title-${post.id}`}
            onClose={onClose}
            // A click on the backdrop lands on the <dialog> element itself.
            onClick={(e) => { if (e.target === dialogRef.current) dialogRef.current.close(); }}
        >
            <div className="share-dialog-inner">
                <div className="share-dialog-header">
                    <h2 id={`share-title-${post.id}`}>Share post</h2>
                    <button type="button" className="btn btn-small" onClick={() => dialogRef.current.close()}>
                        <Icon name="cancel" />Close
                    </button>
                </div>
                <p className="meta share-dialog-post">“{post.title}”</p>

                <form className="search-form" onSubmit={handleSearch} role="search">
                    <input
                        aria-label="Search people by name"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search by name"
                        maxLength={100}
                    />
                    <button type="submit" className="btn"><Icon name="search" />Search</button>
                </form>

                {status === "loading" && <Loader text="Loading people…" />}
                {status === "error" && <ErrorMessage message={error} onRetry={retry} />}
                {status === "ready" && users.length === 0 && (
                    <EmptyState>{search ? `No one matches “${search}”.` : "No other users yet."}</EmptyState>
                )}

                {status === "ready" && users.length > 0 && (
                    <ul className="share-list">
                        {users.map((u) => {
                            const state = sendState[u.id];
                            return (
                                <li key={u.id} className="share-row">
                                    <div className="share-row-main">
                                        <Avatar user={u} size="md" />
                                        <span className="share-name">{u.name}</span>
                                        <button
                                            type="button"
                                            className={`btn btn-small${state === "sent" ? "" : " btn-primary"}`}
                                            onClick={() => sendTo(u)}
                                            disabled={state === "sending" || state === "sent"}
                                            aria-label={state === "sent" ? `Sent to ${u.name}` : `Send to ${u.name}`}
                                        >
                                            {state === "sent"
                                                ? <><Icon name="save" />Sent</>
                                                : <><Icon name="share" />{state === "sending" ? "Sending…" : "Send"}</>}
                                        </button>
                                    </div>
                                    {state?.error && <p className="field-error" role="alert">{state.error}</p>}
                                </li>
                            );
                        })}
                    </ul>
                )}

                {status === "ready" && users.length < total && (
                    <button type="button" className="btn btn-small" onClick={loadMore} disabled={loadingMore}>
                        <Icon name="more" />{loadingMore ? "Loading…" : "Load more"}
                    </button>
                )}
            </div>
        </dialog>
    );
}
