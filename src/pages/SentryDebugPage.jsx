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
    const dbError = () => client.post("/debug/db-error", {});
    const backgroundError = () => client.post("/debug/background-error", {});
    // Port 9 (discard) has nothing listening: the request fails with no response,
    // which only the browser can see, so the browser project reports it.
    const networkFailure = () => client.get("/posts", { baseURL: "http://127.0.0.1:9/api", timeout: 5000 });

    function crashInClickHandler() {
        // Not inside rendering, so no error boundary catches it: the page keeps
        // working and Sentry's global error handler reports it.
        throw new Error("Controlled click handler error for Sentry monitoring (Assignment 7)");
    }

    function unhandledRejection() {
        // Nobody awaits or catches this promise.
        Promise.reject(new Error("Controlled unhandled promise rejection for Sentry monitoring (Assignment 7)"));
        setResult({ label: "Unhandled promise rejection", status: "sent", body: "Check the browser project in Sentry." });
    }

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

            <section className="card">
                <h2>4. Database error (backend)</h2>
                <p>Queries a table that does not exist. The API answers with its safe 500, and the Node project gets one issue whose trace shows the failed PostgreSQL query.</p>
                <button type="button" className="btn" onClick={() => call("Database error", dbError)} disabled={pending}>
                    Trigger a database error
                </button>
            </section>

            <section className="card">
                <h2>5. Background job failure (backend)</h2>
                <p>The API answers 202 at once; half a second later the background work fails. The Node project gets one issue tagged component=background-demo, and the server keeps running.</p>
                <button type="button" className="btn" onClick={() => call("Background job", backgroundError)} disabled={pending}>
                    Start a failing background job
                </button>
            </section>

            <section className="card">
                <h2>6. Click handler error (browser)</h2>
                <p>Throws inside a button&apos;s click handler. No fallback appears (error boundaries only catch render errors), the page keeps working, and the browser project gets one issue.</p>
                <button type="button" className="btn" onClick={crashInClickHandler}>
                    Crash a click handler
                </button>
            </section>

            <section className="card">
                <h2>7. Unhandled promise rejection (browser)</h2>
                <p>Rejects a promise nobody catches. The browser project gets one issue marked as an unhandled rejection.</p>
                <button type="button" className="btn" onClick={unhandledRejection}>
                    Reject a promise
                </button>
            </section>

            <section className="card">
                <h2>8. Network failure (browser)</h2>
                <p>Calls an address where no server is listening. The API never sees this request, so the browser project reports it as an ApiRequestError (api.outcome=network_error), without any query string.</p>
                <button type="button" className="btn" onClick={() => call("Network failure", networkFailure)} disabled={pending}>
                    Trigger a network failure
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
