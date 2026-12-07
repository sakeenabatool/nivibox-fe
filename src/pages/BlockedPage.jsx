import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { blocksApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import Avatar from "../components/Avatar";
import { EmptyState, ErrorMessage, Loader } from "../components/Feedback";
import { formatDate } from "../utils/format";
import Icon from "../components/Icon";

export default function BlockedPage() {
    const [blocks, setBlocks] = useState([]);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [pendingId, setPendingId] = useState(null);
    const [actionError, setActionError] = useState("");

    useEffect(() => {
        let cancelled = false;

        blocksApi.list({ limit: 100 })
            .then(({ items }) => {
                if (cancelled) return;
                setBlocks(items);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                setError(getErrorMessage(err, "Could not load blocked users."));
                setStatus("error");
            });

        return () => { cancelled = true; };
    }, [reloadKey]);

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    async function unblock(userId) {
        setPendingId(userId);
        setActionError("");
        try {
            await blocksApi.unblock(userId);
            setBlocks((prev) => prev.filter((b) => b.user.id !== userId));
        } catch (err) {
            if (getErrorCode(err) === "BLOCK_NOT_FOUND") {
                setBlocks((prev) => prev.filter((b) => b.user.id !== userId)); // already unblocked elsewhere
            } else {
                setActionError(getErrorMessage(err, "Could not unblock."));
            }
        } finally {
            setPendingId(null);
        }
    }

    return (
        <div className="page">
            <h1>Blocked users</h1>
            <p className="meta">Blocking stops new messages in both directions. Profiles, posts and old messages stay visible.</p>

            {status === "loading" && <Loader text="Loading…" />}
            {status === "error" && <ErrorMessage message={error} onRetry={retry} />}
            {status === "ready" && blocks.length === 0 && <EmptyState>You haven't blocked anyone.</EmptyState>}
            <ErrorMessage message={actionError} />

            {status === "ready" && blocks.length > 0 && (
                <ul className="block-list">
                    {blocks.map(({ user, blockedAt }) => (
                        <li key={user.id} className="card block-row">
                            <span className="block-who">
                                <Avatar user={user} size="md" />
                                <Link to={`/users/${user.id}`}>{user.name}</Link>
                                <span className="meta"> · blocked {formatDate(blockedAt)}</span>
                            </span>
                            <button type="button" className="btn btn-small" onClick={() => unblock(user.id)} disabled={pendingId === user.id}>
                                <Icon name="unblock" />{pendingId === user.id ? "Unblocking…" : "Unblock"}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
