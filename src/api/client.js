import axios from "axios";

import { reportApiFailure } from "../monitoring/sentry";

/**
 * Single Axios instance for the whole app.
 * - baseURL points at the Express API (override with VITE_API_URL).
 * - withCredentials: true makes the browser send the HttpOnly session cookie.
 *   The frontend never reads or stores the token itself.
 */
export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const client = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    headers: { "Content-Type": "application/json" },
    timeout: 15000
});

let onUnauthorized = null;

/** AuthContext registers a callback so any 401 logs the user out of the UI. */
export function setUnauthorizedHandler(handler) {
    onUnauthorized = handler;
}

// Requests where a 401 is an expected answer, not an expired session.
const AUTH_PROBES = ["/auth/me", "/auth/login", "/auth/register"];

client.interceptors.response.use(
    (response) => response,
    (error) => {
        const status = error.response?.status;
        const url = error.config?.url || "";

        if (status === 401 && onUnauthorized && !AUTH_PROBES.some((p) => url.startsWith(p))) {
            onUnauthorized();
        }

        // The one place request failures reach Sentry (Assignment 7). Normal
        // 4xx answers and API errors the backend already reported are skipped.
        reportApiFailure(error);

        return Promise.reject(error);
    }
);

/**
 * Turns an Axios error into a user-facing message using the API's
 * { success: false, error: { code, message, details } } format.
 *
 * - Any HTTP response (401, 403, 404, 500, ...) uses the API's own message.
 * - A timeout gets its own message.
 * - No response at all means the request never completed in the browser. That
 *   is either a server that is down OR a CORS rejection: browsers hide the
 *   difference from JavaScript on purpose, so the message covers both and names
 *   the two addresses that must match.
 */
export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
    if (!error?.response) {
        if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
            return "The server took too long to respond. Please try again.";
        }
        return `Cannot reach the server at ${API_BASE_URL}. Check that the backend is running and that ` +
            `CLIENT_ORIGIN in backend/.env matches this page's address (${window.location.origin}).`;
    }

    const apiError = error.response.data?.error;
    if (!apiError) return fallback;

    if (Array.isArray(apiError.details) && apiError.details.length > 0) {
        return apiError.details.map((d) => d.message).join(". ");
    }

    return apiError.message || fallback;
}

/**
 * Absolute URL for a file the API serves, e.g. a user's avatarUrl
 * ("/api/uploads/avatars/<file>"). Paths are resolved against the API's origin.
 */
export function assetUrl(path) {
    if (!path) return null;
    return new URL(path, new URL(API_BASE_URL, window.location.origin)).href;
}

/** The API error code (e.g. "USER_BLOCKED"), if any. */
export function getErrorCode(error) {
    return error?.response?.data?.error?.code;
}

export default client;
