import { useState } from "react";

import client, { getErrorMessage } from "../api/client";
import Icon from "../components/Icon";
import { sentryConfig } from "../monitoring/sentry";

/** Throws while rendering: the page's error boundary must show its fallback. */
function BrokenWidget() {
    throw new Error("Controlled React render error for Sentry monitoring (Assignment 7)");
}

/**
 * Monitoring checks (Assignment 7), only when VITE_SENTRY_DEBUG_TOOLS=true.
 * Each button triggers one controlled failure for the demo; see
 * docs/SENTRY.md for what should (and should not) appear in Sentry.
 */
export default function SentryDebugPage() {
    const [broken, setBroken] = useState(false);
    const [result, setResult] = useState(null);
    const [pending, setPending] = useState(false);

    async function call(label, request) {
        setPending(true);
        setResult(null);
        try {
            const res = await request();
            setResult({ label, status: res.status, body: res.data });
        } catch (err) {
            setResult({
                label,
                status: err.response?.status ?? "no response",
                body: err.response?.data ?? getErrorMessage(err)
            });
        } finally {
            setPending(false);
        }
    }

    // Fake private data: it must NOT show up anywhere in Sentry.
    const backend500 = () => client.post(
        "/debug/sentry-error?email=demo.user%40example.com&token=demo-secret-token",
        { privatePost: "PRIVATE-DEMO-TEXT my secret diary entry", password: "Demo-password-123" }
    );
    const expected404 = () => client.get("/posts/2147483647");

    return (
        <div className="page">
            <h1>Sentry checks</h1>
            <section className="card">
                <h2>Configuration</h2>
                <ul className="plain-list">
                    <li>Sentry: <strong>{sentryConfig.enabled ? "enabled" : "disabled (no VITE_SENTRY_DSN)"}</strong></li>
                    <li>Environment: {sentryConfig.environment}</li>
                    <li>Release: {sentryConfig.release}</li>
                    <li>Trace sample rate: {sentryConfig.tracesSampleRate}</li>
                    <li>Trace headers sent only to: {sentryConfig.apiOrigin}</li>
                </ul>
            </section>

            <section className="card">
                <h2>1. React render error</h2>
                <p>Breaks this page while rendering. You should see the fallback screen, and one issue in the browser project.</p>
                <button type="button" className="btn btn-danger" onClick={() => setBroken(true)}>
                    <Icon name="delete" />Break this page
                </button>
                {broken && <BrokenWidget />}
            </section>

            <section className="card">
                <h2>2. Backend 500</h2>
                <p>
                    Calls a test route that fails on purpose, sending fake private text, a password, an e-mail
                    and a token. The API answers with its usual safe error, and the Node project gets one issue
                    that contains none of that data. The backend must run with SENTRY_DEBUG_ROUTES=true.
                </p>
                <button type="button" className="btn" onClick={() => call("Backend 500", backend500)} disabled={pending}>
                    Trigger a backend 500
                </button>
            </section>

            <section className="card">
                <h2>3. Expected error (not reported)</h2>
                <p>A normal 404. It must not create an issue in either project.</p>
                <button type="button" className="btn" onClick={() => call("Expected 404", expected404)} disabled={pending}>
                    Trigger a 404
                </button>
            </section>

            {result && (
                <section className="card" aria-live="polite">
                    <h2>{result.label}: HTTP {result.status}</h2>
                    <pre className="debug-json">{JSON.stringify(result.body, null, 2)}</pre>
                </section>
            )}
        </div>
    );
}
