import { Navigate, Outlet, useLocation } from "react-router-dom";

import NotFoundPage from "../pages/NotFoundPage";
import { useAuth } from "../hooks/useAuth";
import { Loader } from "./Feedback";

/** Only for logged-in users; others are sent to /login and returned afterwards. */
export function ProtectedRoute() {
    const { user, status } = useAuth();
    const location = useLocation();

    if (status === "loading") return <Loader text="Checking your session…" />;
    if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

    return <Outlet />;
}

/**
 * Admin pages: signed-in admins only. Others see the ordinary "not found"
 * page, so the route does not advertise itself. This only shapes the UI;
 * the server checks the role from the database on every admin API call.
 */
export function AdminRoute() {
    const { user, status } = useAuth();
    const location = useLocation();

    if (status === "loading") return <Loader text="Checking your session…" />;
    if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
    if (user.role !== "admin") return <NotFoundPage />;

    return <Outlet />;
}

/**
 * Login / register pages: a logged-in user is sent on. This guard re-renders as
 * soon as login() sets the user, so it must honour the page the user originally
 * asked for (state.from), otherwise it would always win the race to "/".
 */
export function PublicOnlyRoute() {
    const { user, status } = useAuth();
    const location = useLocation();

    if (status === "loading") return <Loader text="Checking your session…" />;
    if (user) return <Navigate to={location.state?.from?.pathname || "/"} replace />;

    return <Outlet />;
}
