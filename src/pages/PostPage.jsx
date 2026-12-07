import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { postsApi } from "../api";
import AuditHistory from "../components/AuditHistory";
import { getErrorMessage } from "../api/client";
import { CommentSection } from "../components/CommentThread";
import { ErrorMessage, Loader } from "../components/Feedback";
import PostCard from "../components/PostCard";
import Icon from "../components/Icon";
import { useAuth } from "../hooks/useAuth";

const POST_SOURCES = [{ table: "posts", label: "Post" }];
const POST_FIELD_LABELS = { title: "Title", body: "Description", category: "Category" };

/** One post with its comment thread. Rendered with key={postId}, so it remounts per post. */
export default function PostPage({ postId }) {
    const navigate = useNavigate();
    const { user } = useAuth();
    const [post, setPost] = useState(null);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;

        postsApi.get(postId)
            .then(({ post: loaded }) => {
                if (cancelled) return;
                setPost(loaded);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                const notFound = err.response?.status === 404 || err.response?.status === 400;
                setError(notFound ? "This post does not exist or has been deleted." : getErrorMessage(err, "Could not load the post."));
                setStatus(notFound ? "missing" : "error");
            });

        return () => { cancelled = true; };
    }, [postId, reloadKey]);

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    const changeCount = (delta) =>
        setPost((p) => (p ? { ...p, commentCount: Math.max(0, p.commentCount + delta) } : p));

    return (
        <div className="page">
            <p><Link to="/" className="icon-link"><Icon name="back" />Back to feed</Link></p>

            {status === "loading" && <Loader text="Loading post…" />}
            {status === "missing" && <ErrorMessage message={error} />}
            {status === "error" && <ErrorMessage message={error} onRetry={retry} />}

            {status === "ready" && post && (
                <>
                    <PostCard
                        post={post}
                        linkToDetail={false}
                        onUpdated={setPost}
                        onDeleted={() => navigate("/", { replace: true })}
                    />
                    {user && post.author.id === user.id && (
                        <AuditHistory
                            userId={user.id}
                            recordId={post.id}
                            sources={POST_SOURCES}
                            fieldLabels={POST_FIELD_LABELS}
                            heading="Edit history"
                            hint="Every edit to this post is recorded with what changed and when. Only you can see this."
                            refreshKey={`${post.title}|${post.body}|${post.category}`}
                        />
                    )}
                    <CommentSection
                        postId={post.id}
                        post={post}
                        onCountChange={changeCount}
                        jobsRefreshKey={`${post.body}|${post.gptConsent}|${(post.mentions || []).length}`}
                    />
                </>
            )}
        </div>
    );
}
