import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { paymentsApi } from "../api";
import { getErrorMessage } from "../api/client";
import { ErrorMessage, Loader, Notice } from "../components/Feedback";
import Icon from "../components/Icon";
import { PaymentStatus } from "../components/PaymentStatus";
import { useAuth } from "../hooks/useAuth";
import { formatMoney } from "../utils/format";

const POLL_MS = 2000;
const MAX_POLLS = 45;   // about 90 seconds

/**
 * Where Stripe's sandbox Checkout sends the user back (success_url / cancel_url).
 *
 * This page only SHOWS state: it reads GET /api/payments/me again and again
 * until Stripe's webhook has updated the server. It never marks anything paid
 * and never grants the badge; a user who closes the tab after paying still
 * gets it, because the webhook does that.
 */
export default function PaymentResultPage() {
    const [params] = useSearchParams();
    const { user } = useAuth();
    const sessionId = params.get("session_id");
    const canceled = params.get("canceled") === "1";
    const txParam = params.get("tx");

    const [state, setState] = useState({ tx: null, badgeActive: false, polls: 0, error: "" });
    const [restart, setRestart] = useState(0);

    useEffect(() => {
        let cancelled = false;
        let timer;
        let polls = 0;

        async function poll() {
            polls += 1;
            try {
                const data = await paymentsApi.me({ limit: 20 });
                if (cancelled) return;
                const tx = data.transactions.find((t) =>
                    (sessionId && t.stripeCheckoutSessionId === sessionId) || (txParam && String(t.id) === txParam)) || null;
                setState({ tx, badgeActive: data.badge.active, polls, error: "" });

                const settled = data.badge.active || canceled || (tx && tx.status !== "pending");
                if (!settled && polls < MAX_POLLS) timer = setTimeout(poll, POLL_MS);
            } catch (err) {
                if (!cancelled) setState((s) => ({ ...s, polls, error: getErrorMessage(err, "Could not check the payment.") }));
            }
        }

        poll();
        return () => { cancelled = true; clearTimeout(timer); };
    }, [sessionId, txParam, canceled, restart]);

    const { tx, badgeActive, polls, error } = state;
    const waiting = !error && !badgeActive && !canceled && (!tx || tx.status === "pending");
    const gaveUp = waiting && polls >= MAX_POLLS;

    return (
        <div className="page payment-result">
            <h1><Icon name="payment" size={22} />Official badge payment</h1>
            <span className="tag tag-sandbox">Sandbox / test mode — no real money</span>

            <section className="card">
                {polls === 0 && <Loader text="Checking with the server…" />}

                {badgeActive && (
                    <Notice><Icon name="approve" />Payment confirmed. Your official badge is now active on your profile.</Notice>
                )}

                {!badgeActive && canceled && (
                    <Notice>
                        Checkout was canceled, so nothing was charged. The unpaid checkout expires on its own; you can start again
                        from your profile at any time.
                    </Notice>
                )}

                {!badgeActive && !canceled && tx && tx.status === "failed" && (
                    <ErrorMessage message={`The payment failed${tx.failureMessage ? `: ${tx.failureMessage}` : "."} No badge was granted.`} />
                )}
                {!badgeActive && !canceled && tx && tx.status === "expired" && (
                    <Notice>This checkout expired before it was paid. No badge was granted.</Notice>
                )}

                {waiting && polls > 0 && !gaveUp && (
                    <Loader text="Waiting for Stripe to confirm the payment… This page never grants the badge itself." />
                )}
                {gaveUp && (
                    <Notice>
                        Stripe has not confirmed the payment yet. If you paid, the badge is added automatically as soon as the
                        confirmation arrives, even if you close this page.
                        <button type="button" className="btn btn-small" onClick={() => setRestart((k) => k + 1)}>
                            <Icon name="retry" />Check again
                        </button>
                    </Notice>
                )}

                {tx && (
                    <p className="meta">
                        Transaction #{tx.id}: {formatMoney(tx.amountMinor, tx.currency)} · <PaymentStatus tx={tx} />
                    </p>
                )}
                <ErrorMessage message={error} onRetry={() => setRestart((k) => k + 1)} />

                {user && (
                    <div className="form-actions">
                        <Link className="btn btn-primary" to={`/users/${user.id}`}><Icon name="profile" />Back to my profile</Link>
                    </div>
                )}
            </section>
        </div>
    );
}
