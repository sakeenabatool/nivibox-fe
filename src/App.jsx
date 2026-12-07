import { lazy, Suspense } from "react";
import { Route, Routes, useParams } from "react-router-dom";

import Layout from "./components/Layout";
import { Loader } from "./components/Feedback";
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards";
import BlockedPage from "./pages/BlockedPage";
import ChatRoomPage from "./pages/ChatRoomPage";
import ChatsPage from "./pages/ChatsPage";
import FeedPage from "./pages/FeedPage";
import LoginPage from "./pages/LoginPage";
import NotFoundPage from "./pages/NotFoundPage";
import PostPage from "./pages/PostPage";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import UsersPage from "./pages/UsersPage";
import "./App.css";

// The dashboard is the only page that uses Recharts (a large library), so it
// is loaded as a separate chunk the first time someone opens it.
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
// Admin-only, so ordinary users never download it.
const AdminReviewPage = lazy(() => import("./pages/AdminReviewPage"));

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

export default function App() {
    return (
        <Routes>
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
                </Route>

                <Route element={<AdminRoute />}>
                    <Route
                        path="/admin/review"
                        element={<Suspense fallback={<Loader text="Loading review queue…" />}><AdminReviewPage /></Suspense>}
                    />
                </Route>

                <Route path="*" element={<NotFoundPage />} />
            </Route>
        </Routes>
    );
}
