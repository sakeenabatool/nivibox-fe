/**
 * Sentry for the browser app (Assignment 7).
 *
 *   VITE_SENTRY_DSN                 browser project DSN. Empty = Sentry is off.
 *                                   (A DSN only identifies the project; it is
 *                                   visible in the built JS by design. The
 *                                   SENTRY_AUTH_TOKEN for source maps is secret
 *                                   and is never a VITE_ variable.)
 *   VITE_SENTRY_ENVIRONMENT         default: Vite mode (development / production)
 *   VITE_SENTRY_RELEASE             default "nivibox@development"; use the same
 *                                   value as the backend's SENTRY_RELEASE
 *   VITE_SENTRY_TRACES_SAMPLE_RATE  0..1; default 1.0 in development, 0.1 in production
 *   VITE_SENTRY_DEBUG_TOOLS         "true" adds the /debug/sentry test page
 *
 * Privacy: no Session Replay, no console breadcrumbs, the SDK collects no
 * personal data (dataCollection), the user is an internal id only, and every
 * event, breadcrumb and span goes through utils/telemetryScrub.js.
 */
import * as Sentry from "@sentry/react";
import { createRoutesFromChildren, matchRoutes, Routes, useLocation, useNavigationType } from "react-router-dom";

import { scrubBreadcrumb, scrubEvent, scrubSpan, stripUrl } from "../utils/telemetryScrub";

const env = import.meta.env;
const API_URL = env.VITE_API_URL || "http://localhost:5000/api";

function readSampleRate() {
    const raw = String(env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? "").trim();
    const fallback = env.PROD ? 0.1 : 1.0;
    if (raw === "") return fallback;
    const rate = Number(raw);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
        console.warn(`VITE_SENTRY_TRACES_SAMPLE_RATE must be between 0 and 1; using ${fallback}.`);
        return fallback;
    }
    return rate;
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The API's origin, e.g. "http://localhost:5000" (relative API URLs = this page's origin). */
function apiOrigin() {
    try {
        return new URL(API_URL, window.location.origin).origin;
    } catch {
        return window.location.origin;
    }
}

export const sentryConfig = Object.freeze({
    enabled: Boolean(String(env.VITE_SENTRY_DSN || "").trim()),
    environment: env.VITE_SENTRY_ENVIRONMENT || env.MODE,
    release: env.VITE_SENTRY_RELEASE || "nivibox@development",
    tracesSampleRate: readSampleRate(),
    apiOrigin: apiOrigin(),
    debugTools: env.VITE_SENTRY_DEBUG_TOOLS === "true"
});

const DATA_COLLECTION = Object.freeze({
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false
});

/** Call once, before createRoot (main.jsx). Does nothing without a DSN. */
export function initSentry() {
    if (!sentryConfig.enabled) return;

    Sentry.init({
        dsn: String(env.VITE_SENTRY_DSN).trim(),
        environment: sentryConfig.environment,
        release: sentryConfig.release,
        tracesSampleRate: sentryConfig.tracesSampleRate,
        // sentry-trace / baggage go ONLY to our own API (whose CORS allows
        // them), never to other sites.
        tracePropagationTargets: [new RegExp(`^${escapeRegExp(sentryConfig.apiOrigin)}(/|$)`)],
        dataCollection: DATA_COLLECTION,
        maxBreadcrumbs: 50,
        integrations: (defaults) => [
            ...defaults.filter((i) => !/console|replay/i.test(i.name)),
            // Declarative React Router v7 (BrowserRouter + <Routes>): page
            // loads and navigations are named by route pattern, e.g. /posts/:postId.
            Sentry.reactRouterBrowserTracingIntegration({
                useLocation,
                useNavigationType,
                createRoutesFromChildren,
                matchRoutes
            })
        ],
        beforeSend: (event) => scrubEvent(event),
        beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
        beforeSendSpan: (span) => scrubSpan(span)
    });
}

/** <Routes> with Sentry route-change instrumentation (plain Routes when Sentry is off). */
export const SentryRoutes = sentryConfig.enabled ? Sentry.wrapReactRouterRouting(Routes) : Routes;

/** Options for createRoot: React 19 reports uncaught and recoverable errors here. */
export const rootErrorOptions = sentryConfig.enabled
    ? {
        // Errors caught by a <Sentry.ErrorBoundary> are reported by the boundary
        // itself, so onCaughtError is deliberately NOT set (no double reports).
        onUncaughtError: Sentry.reactErrorHandler(),
        onRecoverableError: Sentry.reactErrorHandler()
    }
    : {};

/** Internal id only (never name or e-mail); null clears it on logout. */
export function setMonitoringUser(user) {
    Sentry.setUser(user && user.id !== undefined ? { id: String(user.id) } : null);
}

/** "/posts/12/comments?x=1" -> "/posts/:id/comments": a bounded route name. */
export function apiRouteName(url) {
    const path = stripUrl(String(url || "")).replace(/^https?:\/\/[^/]+/, "");
    return path.replace(/\/\d+(?=\/|$)/g, "/:id") || "/";
}

class ApiRequestError extends Error {
    constructor(message) {
        super(message);
        this.name = "ApiRequestError";
    }
}

/**
 * Called by the Axios client for every failed request. Reports only what the
 * API itself cannot see: the request never got an answer (network error,
 * timeout, CORS) or a 5xx that did NOT come from our API (e.g. a proxy's
 * 502). API 5xx answers carry our JSON error and are already reported once by
 * the backend (linked to this page's trace). Cancelled requests and normal
 * 4xx answers (401/403/404/409/...) are never reported. No URL query, body or
 * response content is attached.
 */
export function reportApiFailure(error) {
    if (!sentryConfig.enabled || !error) return;
    if (error.code === "ERR_CANCELED" || error.name === "CanceledError") return;

    const response = error.response;
    const status = response ? response.status : null;
    const fromOurApi = response && response.data && response.data.success === false && response.data.error;

    if (response && (status < 500 || fromOurApi)) return;

    const method = String(error.config?.method || "get").toUpperCase();
    const route = apiRouteName(error.config?.url);
    const outcome = response ? String(status) : (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT" ? "timeout" : "network_error");

    Sentry.withScope((scope) => {
        scope.setTag("api.method", method);
        scope.setTag("api.route", route);
        scope.setTag("api.outcome", outcome);
        scope.setFingerprint(["api-request", method, route, outcome]);
        Sentry.captureException(new ApiRequestError(`${method} ${route} failed (${outcome})`));
    });
}

export { Sentry };
