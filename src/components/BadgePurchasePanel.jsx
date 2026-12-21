import { useEffect, useState } from "react";

import { paymentsApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import { formatDate, formatMoney } from "../utils/format";
import { ErrorMessage, Loader, Notice } from "./Feedback";
import Icon from "./Icon";
import { PaymentStatus } from "./PaymentStatus";

/**
 * Own profile only: the official badge offer and its state (Assignment 8).
 *
 * The price shown is the one the SERVER returned. The button sends no amount
 * and no user id; the server creates the Stripe SANDBOX Checkout Session and
 * we simply go to the URL it returns. Whether the badge is active is always
 * read back from the server: it is granted only by Stripe's verified webhook.
 */
export default function BadgePurchasePanel({ onBadgeChange }) {
    const [data, setData] = useState(null);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [starting, setStarting] = useState(false);
    const [startError, setStartError] = useState("");

    useEffect(() => {
        let cancelled = false;
        paymentsApi.me({ limit: 5 })
            .then((result) => {
                if (cancelled) return;
                setData(result);
                setStatus("ready");
                onBadgeChange?.(result.badge.active);
            })
            .catch((err) => {
                if (cancelled) return;
                setError(getErrorMessage(err, "Could not load your badge status."));
                setStatus("error");
            });
        return () => { cancelled = true; };
    }, [reloadKey, onBadgeChange]);

    async function buy() {
        setStarting(true);
        setStartError("");
        try {
            const { checkoutUrl } = await paymentsApi.startBadgeCheckout();
            // Stripe-hosted Checkout (sandbox). Card details are typed on Stripe's page, never here.
            window.location.assign(checkoutUrl);
        } catch (err) {
            const code = getErrorCode(err);
            setStartError(getErrorMessage(err, "Could not start the sandbox checkout."));
            if (code === "BADGE_ALREADY_ACTIVE" || code === "PAYMENT_PROCESSING") setReloadKey((k) => k + 1);
            setStarting(false);
        }
    }

    if (status === "loading") return <section className="card"><Loader text="Loading badge…" /></section>;
    if (status === "error") {
        return (
            <section className="card">
                <ErrorMessage message={error} onRetry={() => { setStatus("loading"); setReloadKey((k) => k + 1); }} />
            </section>
        );
    }

    const { offer, badge, transactions } = data;
    const latest = transactions[0];
    const price = formatMoney(offer.amountMinor, offer.currency);
    const pending = latest && latest.status === "pending";

    return (
        <section className="card badge-panel" aria-labelledby="badge-panel-title">
            <div className="badge-panel-head">
                <h2 id="badge-panel-title"><Icon name="badge" size={20} />Official profile badge</h2>
                <span className="tag tag-sandbox">Sandbox / test mode</span>
            </div>
            <p className="meta">
                A purchased NiviBox app badge shown next to your name. It is <strong>not</strong> identity verification.
            </p>
            <p className="badge-price">
                Price: <strong>{price}</strong> <span className="meta">(test payment, set by the server)</span>
            </p>

            {badge.active ? (
                <Notice>
                    <Icon name="approve" />Your official badge is active since {formatDate(badge.grantedAt)}.
                </Notice>
            ) : (
                <>
                    {latest && <p className="meta">Latest attempt: <PaymentStatus tx={latest} /></p>}
                    {latest && latest.failureMessage && latest.status !== "paid" && (
                        <p className="meta">Stripe said: {latest.failureMessage}</p>
                    )}
                    {badge.revokedAt && <p className="meta">Your previous badge was removed after a full refund.</p>}
                </>
            )}

            <div className="form-actions">
                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={buy}
                    disabled={badge.active || !offer.enabled || starting}
                >
                    <Icon name="payment" />
                    {badge.active ? "Badge active" : starting ? "Opening Stripe…" : pending ? "Continue sandbox checkout" : "Buy official badge (sandbox)"}
                </button>
                <button type="button" className="btn btn-small" onClick={() => setReloadKey((k) => k + 1)} disabled={starting}>
                    <Icon name="retry" />Refresh status
                </button>
            </div>
            {!offer.enabled && <p className="meta">Sandbox payments are not configured on the server.</p>}
            <ErrorMessage message={startError} />
            <p className="hint">
                Sandbox only: no real money. On Stripe&apos;s test page use a test card such as 4242 4242 4242 4242,
                any future expiry and any CVC. Never enter a real card.
            </p>
        </section>
    );
}
