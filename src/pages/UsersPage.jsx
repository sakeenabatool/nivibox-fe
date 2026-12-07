import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { usersApi } from "../api";
import { getErrorMessage } from "../api/client";
import { EmptyState, ErrorMessage, Loader } from "../components/Feedback";
import { formatDate, mergeById } from "../utils/format";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";

const PAGE_SIZE = 20;

export default function UsersPage() {
    const [users, setUsers] = useState([]);
    const [total, setTotal] = useState(0);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState("");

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
                setError(getErrorMessage(err, "Could not load users."));
                setStatus("error");
            });

        return () => { cancelled = true; };
    }, [search, reloadKey]);

    function handleSearch(event) {
        event.preventDefault();
        setStatus("loading");
        setError("");
        setSearch(searchInput.trim());
        setReloadKey((k) => k + 1);
    }

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    async function loadMore() {
        setLoadingMore(true);
        setMoreError("");
        try {
            const { items, meta } = await usersApi.list({ search, limit: PAGE_SIZE, offset: users.length });
            setUsers((prev) => mergeById(prev, items));
            setTotal(meta.total);
        } catch (err) {
            setMoreError(getErrorMessage(err, "Could not load more users."));
        } finally {
            setLoadingMore(false);
        }
    }

    return (
        <div className="page">
            <h1>People</h1>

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
                <ul className="user-grid">
                    {users.map((u) => (
                        <li key={u.id} className="card user-card">
                            <Avatar user={u} size="md" />
                            <div>
                                <h3><Link to={`/users/${u.id}`}>{u.name}</Link></h3>
                                <p className="meta">Joined {formatDate(u.createdAt)}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {status === "ready" && users.length < total && (
                <button type="button" className="btn" onClick={loadMore} disabled={loadingMore}>
                    <Icon name="more" />{loadingMore ? "Loading…" : "Load more"}
                </button>
            )}
            <ErrorMessage message={moreError} />
        </div>
    );
}
