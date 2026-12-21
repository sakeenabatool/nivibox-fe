import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { getErrorMessage } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import AppErrorBoundary from "./AppErrorBoundary";
import Avatar from "./Avatar";
import Icon from "./Icon";

export default function Layout() {
    const { user, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);

    async function handleLogout() {
        setPending(true);
        setError("");
        try {
            await logout();
            navigate("/login", { replace: true });
        } catch (err) {
            setError(getErrorMessage(err, "Could not log out. Please try again."));
            setPending(false);
        }
    }

    return (
        <div className="app">
            <header className="navbar">
                <Link to="/" className="brand">Nivibox</Link>

                {user && (
                    <nav className="nav-links">
                        <NavLink to="/" end><Icon name="feed" />Feed</NavLink>
                        <NavLink to="/dashboard"><Icon name="dashboard" />Dashboard</NavLink>
                        <NavLink to="/users" end><Icon name="people" />People</NavLink>
                        <NavLink to="/chats"><Icon name="chats" />Chats</NavLink>
                        <NavLink to="/blocked"><Icon name="blocked" />Blocked</NavLink>
                        {/* Convenience only: the server rejects non-admins on every admin call. */}
                        {user.role === "admin" && <NavLink to="/admin/review"><Icon name="review" />Review</NavLink>}
                        {user.role === "admin" && <NavLink to="/admin/payments"><Icon name="payment" />Payments</NavLink>}
                        <NavLink to={`/users/${user.id}`} className="nav-profile"><Avatar user={user} size="sm" />{user.name}</NavLink>
                        <button type="button" className="btn btn-small" onClick={handleLogout} disabled={pending}>
                            <Icon name="logout" />{pending ? "Logging out…" : "Log out"}
                        </button>
                    </nav>
                )}
            </header>

            {error && <p className="state state-error" role="alert">{error}</p>}

            <main className="content">
                {/* A page that fails to render shows a fallback; the navbar stays.
                    key: navigating to another page clears the error. */}
                <AppErrorBoundary key={location.pathname}>
                    <Outlet />
                </AppErrorBoundary>
            </main>
        </div>
    );
}
