import { useEffect, useState } from "react";

import { auditApi } from "../api";
import { getErrorMessage } from "../api/client";
import { formatDate } from "../utils/format";
import { EmptyState, ErrorMessage, Loader } from "./Feedback";
import Icon from "./Icon";

const PAGE_SIZE = 20;

// Default: the audited records that belong to the signed-in user's own account.
const ACCOUNT_SOURCES = [
    { table: "users", label: "Account details" },
    { table: "user_profile_photos", label: "Profile photo" }
];

const DEFAULT_FIELD_LABELS = { name: "Name", email: "Email", file_path: "Photo file", mime_type: "Photo type", size_bytes: "Photo size" };

function formatValue(value) {
    if (value === null || value === undefined) return "(empty)";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
}

/**
 * Change history (audit log) of one record the signed-in user owns.
 * Collapsed by default; `refreshKey` changes after an edit so an open history
 * reloads with the newest entry.
 *
 * Defaults show your own account (profile page): `userId` is both the record
 * id and the viewer. For another record (e.g. a post) pass `recordId`,
 * `sources` (one tab per audited table), `fieldLabels`, `heading` and `hint`.
 * The backend only returns history to the record's owner (403 otherwise).
 *
 * `compact`: no card, heading or toggle button; the history loads at once.
 * Used inside a comment, where the parent shows/hides it (pass `id` so the
 * parent's toggle can point aria-controls at it).
 */
export default function AuditHistory({
    userId,
    recordId = userId,
    refreshKey,
    sources = ACCOUNT_SOURCES,
    fieldLabels = DEFAULT_FIELD_LABELS,
    heading = "Change history",
    hint = "Every change to your account is recorded with what changed, who changed it and when.",
    compact = false,
    id
}) {
    const fieldLabel = (key) => fieldLabels[key] || key.replace(/_/g, " ");
    const panelId = id || `audit-panel-${sources[0].table}-${recordId}`;
    const [open, setOpen] = useState(compact);
    const [table, setTable] = useState(sources[0].table);
    const [entries, setEntries] = useState([]);
    const [total, setTotal] = useState(0);
    const [status, setStatus] = useState(compact ? "loading" : "idle");
    const [error, setError] = useState("");
    const [loadingMore, setLoadingMore] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        if (!open) return undefined;
        let cancelled = false;

        auditApi.history(table, recordId, { limit: PAGE_SIZE })
            .then(({ items, meta }) => {
                if (cancelled) return;
                setEntries(items);
                setTotal(meta?.total ?? items.length);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                setError(getErrorMessage(err, "Could not load the change history."));
                setStatus("error");
            });

        return () => { cancelled = true; };
    }, [open, table, recordId, refreshKey, reloadKey]);

    function toggle() {
        if (!open) setStatus("loading");
        setOpen((o) => !o);
    }

    function selectTable(next) {
        if (next === table) return;
        setStatus("loading");
        setEntries([]);
        setTable(next);
    }

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    async function loadMore() {
        setLoadingMore(true);
        try {
            const { items, meta } = await auditApi.history(table, recordId, { limit: PAGE_SIZE, offset: entries.length });
            setEntries((prev) => [...prev, ...items]);
            setTotal(meta?.total ?? total);
        } catch (err) {
            setError(getErrorMessage(err, "Could not load more history."));
        } finally {
            setLoadingMore(false);
        }
    }

    const panel = (
        <div id={panelId} className={compact ? "audit-panel audit-inline" : "audit-panel"} {...(compact ? { role: "region", "aria-label": heading } : {})}>
            {sources.length > 1 && (
            <div className="audit-tabs" role="group" aria-label="Which record">
                {sources.map((s) => (
                    <button
                        key={s.table}
                        type="button"
                        className={`btn btn-small ${table === s.table ? "btn-primary" : ""}`}
                        aria-pressed={table === s.table}
                        onClick={() => selectTable(s.table)}
                    >
                        {s.label}
                    </button>
                ))}
            </div>
            )}

            {status === "loading" && <Loader text="Loading history…" />}
            {status === "error" && <ErrorMessage message={error} onRetry={retry} />}
            {status === "ready" && entries.length === 0 && <EmptyState>No changes recorded yet.</EmptyState>}

            {status === "ready" && entries.length > 0 && (
                <ol className="audit-list">
                    {entries.map((entry, i) => (
                        <li key={`${entry.changed_on}-${i}`} className="audit-entry">
                            <p className="meta">
                                <Icon name="clock" />{formatDate(entry.changed_on)} ·{" "}
                                {entry.changed_by === null ? "System" : entry.changed_by === userId ? "You" : `User #${entry.changed_by}`}
                            </p>
                            <table className="audit-diff">
                                <thead>
                                    <tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr>
                                </thead>
                                <tbody>
                                    {Object.keys(entry.new_value || {}).map((key) => (
                                        <tr key={key}>
                                            <th scope="row">{fieldLabel(key)}</th>
                                            <td className="audit-old">{formatValue(entry.old_value?.[key])}</td>
                                            <td className="audit-new">{formatValue(entry.new_value[key])}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </li>
                    ))}
                </ol>
            )}

            {status === "ready" && entries.length < total && (
                <button type="button" className="btn" onClick={loadMore} disabled={loadingMore}>
                    <Icon name="more" />{loadingMore ? "Loading…" : "Load older changes"}
                </button>
            )}
            {status === "ready" && error && <ErrorMessage message={error} />}
        </div>
    );

    if (compact) return panel;

    return (
        <section className="card audit" aria-label={heading}>
            <div className="audit-head">
                <h2>{heading}</h2>
                <button type="button" className="btn" onClick={toggle} aria-expanded={open} aria-controls={panelId}>
                    <Icon name="history" />{open ? "Hide history" : "View history"}
                </button>
            </div>
            <p className="hint">{hint}</p>

            {open && panel}
        </section>
    );
}
