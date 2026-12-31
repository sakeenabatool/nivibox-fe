import { lazy, Suspense } from "react";
import { Route, useParams } from "react-router-dom";

import Layout from "./components/Layout";
import { Loader } from "./components/Feedback";
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards";
import { SentryRoutes, sentryConfig } from "./monitoring/sentry";
import BlockedPage from "./pages/BlockedPage";
import ChatRoomPage from "./pages/ChatRoomPage";
import ChatsPage from "./pages/ChatsPage";
import FeedPage from "./pages/FeedPage";
import LoginPage from "./pages/LoginPage";
import NotFoundPage from "./pages/NotFoundPage";
import PostPage from "./pages/PostPage";
import DeleteApprovalPage from "./pages/DeleteApprovalPage";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import UsersPage from "./pages/UsersPage";
import "./App.css";

// The dashboard is the only page that uses Recharts (a large library), so it
// is loaded as a separate chunk the first time someone opens it.
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
// Admin-only, so ordinary users never download it.
const AdminReviewPage = lazy(() => import("./pages/AdminReviewPage"));
const AdminPaymentsPage = lazy(() => import("./pages/AdminPaymentsPage"));
// Stripe sandbox return page (success_url / cancel_url): shows state only.
const PaymentResultPage = lazy(() => import("./pages/PaymentResultPage"));
// Monitoring test page (Assignment 7): only with VITE_SENTRY_DEBUG_TOOLS=true.
const SentryDebugPage = lazy(() => import("./pages/SentryDebugPage"));

/*
 * Pages that depend on a URL id are remounted (key) when the id changes, so
 * each one starts from a clean loading state, e.g. going from one profile
 * straight to another.
 */
function PostRoute() {
    const { postId } = useParams();
    return <PostPage key={postId} postId={postId} />;
}

function ProfileRoute() {
    const { userId } = useParams();
    return <ProfilePage key={userId} userId={userId} />;
}

function ChatRoomRoute() {
    const { chatId } = useParams();
    return <ChatRoomPage key={chatId} chatId={chatId} />;
}

function DeleteApprovalRoute() {
    const { approvalId } = useParams();
    return <DeleteApprovalPage key={approvalId} approvalId={approvalId} />;
}

export default function App() {
    // SentryRoutes = <Routes> wrapped by Sentry, so traces are named by route pattern.
    return (
        <SentryRoutes>
            <Route element={<Layout />}>
                <Route element={<PublicOnlyRoute />}>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                    <Route path="/" element={<FeedPage />} />
                    <Route
                        path="/dashboard"
                        element={<Suspense fallback={<Loader text="Loading dashboard…" />}><DashboardPage /></Suspense>}
                    />
                    <Route path="/posts/:postId" element={<PostRoute />} />
                    <Route path="/users" element={<UsersPage />} />
                    <Route path="/users/:userId" element={<ProfileRoute />} />
                    <Route path="/chats" element={<ChatsPage />} />
                    <Route path="/chats/:chatId" element={<ChatRoomRoute />} />
                    <Route path="/blocked" element={<BlockedPage />} />
                    <Route path="/integrations/delete-approvals/:approvalId" element={<DeleteApprovalRoute />} />
                    <Route
                        path="/payments/result"
                        element={<Suspense fallback={<Loader text="Loading…" />}><PaymentResultPage /></Suspense>}
                    />
                    {sentryConfig.debugTools && (
                        <Route
                            path="/debug/sentry"
                            element={<Suspense fallback={<Loader text="Loading…" />}><SentryDebugPage /></Suspense>}
                        />
                    )}
                </Route>

                <Route element={<AdminRoute />}>
                    <Route
                        path="/admin/review"
                        element={<Suspense fallback={<Loader text="Loading review queue…" />}><AdminReviewPage /></Suspense>}
                    />
                    <Route
                        path="/admin/payments"
                        element={<Suspense fallback={<Loader text="Loading payments…" />}><AdminPaymentsPage /></Suspense>}
                    />
                </Route>

                <Route path="*" element={<NotFoundPage />} />
            </Route>
        </SentryRoutes>
    );
}
