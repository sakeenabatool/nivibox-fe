import { useCallback, useEffect, useMemo, useState } from "react";

import { authApi } from "../api";
import { getErrorMessage, setUnauthorizedHandler } from "../api/client";
import { setMonitoringUser } from "../monitoring/sentry";
import { AuthContext } from "./authContext";

/**
 * Restores the session on page load with GET /api/auth/me (the browser sends
 * the HttpOnly cookie automatically) and exposes login / register / logout.
 * Nothing auth-related is stored in localStorage.
 */
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [status, setStatus] = useState("loading"); // "loading" until /auth/me has answered
    const [bootError, setBootError] = useState("");

    useEffect(() => {
        let cancelled = false;

        authApi.me()
            .then((data) => { if (!cancelled) setUser(data.user); })
            .catch((error) => {
                if (cancelled) return;
                setUser(null);
                // 401 simply means "not logged in"; anything else is worth showing.
                if (error.response?.status !== 401) setBootError(getErrorMessage(error));
            })
            .finally(() => { if (!cancelled) setStatus("ready"); });

        return () => { cancelled = true; };
    }, []);

    // Sentry sees the internal user id only, and none after logout or a 401.
    useEffect(() => {
        setMonitoringUser(user);
    }, [user]);

    // Any 401 from a protected endpoint means the session ended (expired or
    // logged out elsewhere): drop the user so ProtectedRoute redirects to /login.
    useEffect(() => {
        setUnauthorizedHandler(() => setUser(null));
        return () => setUnauthorizedHandler(null);
    }, []);

    const login = useCallback(async (email, password) => {
        const data = await authApi.login(email, password);
        setBootError("");
        setUser(data.user);
        return data.user;
    }, []);

    const register = useCallback(async (name, email, password) => {
        const data = await authApi.register(name, email, password);
        setBootError("");
        setUser(data.user);
        return data.user;
    }, []);

    const logout = useCallback(async () => {
        await authApi.logout();
        setUser(null);
    }, []);

    // After the user changes their own name or photo: keep the navbar and every
    // "is this me?" check in sync. Only the account fields are kept, not
    // profile-page extras such as postCount.
    const updateUser = useCallback((updated) => {
        setUser((current) => (current && updated && current.id === updated.id
            ? { ...current, name: updated.name, avatarUrl: updated.avatarUrl }
            : current));
    }, []);

    const value = useMemo(
        () => ({ user, status, bootError, login, register, logout, updateUser }),
        [user, status, bootError, login, register, logout, updateUser]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
