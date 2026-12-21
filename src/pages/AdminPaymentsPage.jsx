import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { adminApi } from "../api";
import { getErrorMessage } from "../api/client";
import { EmptyState, ErrorMessage, Loader } from "../components/Feedback";
import Icon from "../components/Icon";
import { PaymentStatus } from "../components/PaymentStatus";
import { formatDate, formatMoney } from "../utils/format";
import { PAYMENT_STATUS_LABELS, PAYMENT_STATUSES } from "../utils/payments";

const PAGE_SIZE = 20;
const EMPTY_FILTERS = { status: "", from: "", to: "" };

/**
 * Admin portal: Stripe SANDBOX badge payments (Assignment 8). Reached only
 * through AdminRoute, but the real protection is the server: every call to
 * /api/admin/payments re-checks the admin role (403 for anyone else).
 * Shows no card data and no raw Stripe objects, only ids and amounts.
 */
export default function AdminPaymentsPage() {
    const [draft, setDraft] = useState(EMPTY_FILTERS);       // form fields
    const [filters, setFilters] = useState(EMPTY_FILTERS);   // applied
    const [offset, setOffset] = useState(0);
    const [reloadKey, setReloadKey] = useState(0);
    const [result, setResult] = useState(null);              // { key, items, meta }
    const [failure, setFailure] = useState(null);            // { key, message }
    const [selectedId, setSelectedId] = useState(null);

    const key = JSON.stringify({ filters, offset, reloadKey });

    useEffect(() => {
        let cancelled = false;
        adminApi.payments({ ...filters, limit: PAGE_SIZE, offset })
            .then(({ items, meta }) => { if (!cancelled) setResult({ key, items, meta }); })
            .catch((err) => { if (!cancelled) setFailure({ key, message: getErrorMessage(err, "Could not load payments.") }); });
        return () => { cancelled = true; };
    }, [filters, offset, reloadKey, key]);

    const failed = failure && failure.key === key ? failure : null;
    const ready = !failed && result && result.key === key;

    function applyFilters(event) {
        event.preventDefault();
        setFailure(null);
        setOffset(0);
        setFilters({ ...draft });
    }

    function clearFilters() {
        setDraft(EMPTY_FILTERS);
        setFilters(EMPTY_FILTERS);
        setOffset(0);
    }

    const summary = result?.meta.summary;
    const total = result?.meta.total ?? 0;

    return (
        <div className="page admin-payments">
            <div className="admin-payments-head">
                <h1><Icon name="payment" size={22} />Payments</h1>
                <span className="tag tag-sandbox">Sandbox / test data</span>
            </div>
            <p className="hint">
                Official badge purchases made with Stripe test cards. No real money moved. Amounts are shown in each
                payment&apos;s own currency; totals cover every payment matching the filters.
            </p>

            {summary && (
                <div className="summary-cards">
                    <div className="card summary-card">
                        <span className="summary-label">Paid payments</span>
                        <strong className="summary-value">{summary.paidCount}</strong>
                        <span className="meta">incl. later refunded</span>
                    </div>
                    {summary.byCurrency.length === 0 && (
                        <div className="card summary-card">
                            <span className="summary-label">Net test amount</span>
                            <strong className="summary-value">—</strong>
                        </div>
                    )}
                    {summary.byCurrency.map((c) => (
                        <div className="card summary-card" key={c.currency}>
                            <span className="summary-label">Net test amount ({c.currency})</span>
                            <strong className="summary-value">{formatMoney(c.netMinor, c.currency)}</strong>
                            <span className="meta">
                                {formatMoney(c.grossMinor, c.currency)} paid − {formatMoney(c.refundedMinor, c.currency)} refunded
                            </span>
                            <span className="meta">
                                {c.pendingCount} pending · {c.failedCount} failed · {c.expiredCount} expired · {c.refundedCount + c.partiallyRefundedCount} refunded
                            </span>
                        </div>
                    ))}
                </div>
            )}

            <form className="card payment-filters" onSubmit={applyFilters}>
                <label>
                    Status
                    <select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
                        <option value="">All</option>
                        {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{PAYMENT_STATUS_LABELS[s]}</option>)}
                    </select>
                </label>
                <label>
                    Created from
                    <input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
                </label>
                <label>
                    to
                    <input type="date" value={draft.to} min={draft.from || undefined}
                        onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
                </label>
                <div className="form-actions">
                    <button type="submit" className="btn btn-primary"><Icon name="search" />Apply</button>
                    <button type="button" className="btn" onClick={clearFilters}><Icon name="cancel" />Clear</button>
                    <button type="button" className="btn btn-small" onClick={() => setReloadKey((k) => k + 1)}>
                        <Icon name="retry" />Refresh
                    </button>
                </div>
            </form>

            {failed && <ErrorMessage message={failed.message} onRetry={() => { setFailure(null); setReloadKey((k) => k + 1); }} />}
            {!failed && !ready && <Loader text="Loading payments…" />}

            {ready && result.items.length === 0 && <EmptyState>No payments match these filters.</EmptyState>}

            {ready && result.items.length > 0 && (
                <div className="card table-wrap">
                    <table className="payments-table">
                        <thead>
                            <tr>
                                <th scope="col">Transaction</th>
                                <th scope="col">User</th>
                                <th scope="col">Amount</th>
                                <th scope="col">Status</th>
                                <th scope="col">Paid at</th>
                                <th scope="col">Created</th>
                                <th scope="col"><span className="visually-hidden">Details</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {result.items.map((p) => (
                                <tr key={p.id} className={p.id === selectedId ? "selected" : undefined}>
                                    <td>#{p.id}</td>
                                    <td>
                                        <Link to={`/users/${p.user.id}`}>{p.user.name}</Link>
                                        <div className="meta">{p.user.email} · id {p.user.id}</div>
                                    </td>
                                    <td>
                                        {formatMoney(p.amountMinor, p.currency)} <span className="meta">{p.currency}</span>
                                        {p.refundedMinor > 0 && (
                                            <div className="meta">−{formatMoney(p.refundedMinor, p.currency)} refunded</div>
                                        )}
                                    </td>
                                    <td><PaymentStatus tx={p} /></td>
                                    <td>{p.paidAt ? formatDate(p.paidAt) : "—"}</td>
                                    <td>{formatDate(p.createdAt)}</td>
                                    <td>
                                        <button type="button" className="btn btn-small" onClick={() => setSelectedId(p.id === selectedId ? null : p.id)}>
                                            {p.id === selectedId ? "Hide" : "Details"}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {ready && total > PAGE_SIZE && (
                <div className="pager">
                    <button type="button" className="btn btn-small" disabled={offset === 0}
                        onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
                        <Icon name="back" />Previous
                    </button>
                    <span className="meta">
                        {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
                    </span>
                    <button type="button" className="btn btn-small" disabled={offset + PAGE_SIZE >= total}
                        onClick={() => setOffset(offset + PAGE_SIZE)}>
                        Next<Icon name="next" />
                    </button>
                </div>
            )}

            {selectedId && <PaymentDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(null)} />}
        </div>
    );
}

/** One payment: Stripe references, refund / failure details and processed webhook events. */
function PaymentDetail({ id, onClose }) {
    const [payment, setPayment] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        adminApi.payment(id)
            .then(({ payment: p }) => { if (!cancelled) setPayment(p); })
            .catch((err) => { if (!cancelled) setError(getErrorMessage(err, "Could not load this payment.")); });
        return () => { cancelled = true; };
    }, [id]);

    return (
        <section className="card payment-detail" aria-label={`Payment ${id} details`}>
            <div className="admin-payments-head">
                <h2>Payment #{id}</h2>
                <button type="button" className="btn btn-small" onClick={onClose}><Icon name="cancel" />Close</button>
            </div>
            <ErrorMessage message={error} />
            {!payment && !error && <Loader text="Loading…" />}
            {payment && (
                <>
                    <dl className="detail-list">
                        <dt>User</dt><dd>{payment.user.name} ({payment.user.email}, id {payment.user.id})</dd>
                        <dt>Product</dt><dd>{payment.productCode}</dd>
                        <dt>Amount</dt><dd>{formatMoney(payment.amountMinor, payment.currency)} {payment.currency}</dd>
                        <dt>Status</dt><dd><PaymentStatus tx={payment} /></dd>
                        <dt>Refunded</dt>
                        <dd>{formatMoney(payment.refundedMinor, payment.currency)}{payment.refundedAt ? ` (last ${formatDate(payment.refundedAt)})` : ""}</dd>
                        <dt>Net</dt><dd>{formatMoney(payment.netMinor, payment.currency)}</dd>
                        <dt>Badge from this payment</dt><dd>{payment.badgeActive ? "Active" : "Not active"}</dd>
                        <dt>Created</dt><dd>{formatDate(payment.createdAt)}</dd>
                        <dt>Paid</dt><dd>{payment.paidAt ? formatDate(payment.paidAt) : "—"}</dd>
                        <dt>Checkout expires</dt><dd>{payment.checkoutExpiresAt ? formatDate(payment.checkoutExpiresAt) : "—"}</dd>
                        <dt>Failure</dt>
                        <dd>{payment.failureCode ? `${payment.failureCode}${payment.failureMessage ? ` — ${payment.failureMessage}` : ""}` : "—"}</dd>
                        <dt>Stripe Checkout Session</dt><dd><code>{payment.stripeCheckoutSessionId || "—"}</code></dd>
                        <dt>Stripe PaymentIntent</dt><dd><code>{payment.stripePaymentIntentId || "—"}</code></dd>
                    </dl>

                    <h3>Stripe webhook events</h3>
                    {payment.events.length === 0 ? (
                        <EmptyState>No webhook events processed for this payment yet.</EmptyState>
                    ) : (
                        <ul className="event-list">
                            {payment.events.map((e) => (
                                <li key={e.eventId}>
                                    <code>{e.type}</code> → {e.outcome.replaceAll("_", " ")}
                                    <span className="meta"> · {formatDate(e.processedAt)} · <code>{e.eventId}</code></span>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </section>
    );
}
