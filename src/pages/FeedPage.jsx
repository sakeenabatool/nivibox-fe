import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { postsApi } from "../api";
import { getErrorMessage } from "../api/client";
import CategoryBar from "../components/CategoryBar";
import { EmptyState, ErrorMessage, Loader } from "../components/Feedback";
import Icon from "../components/Icon";
import PostCard from "../components/PostCard";
import PostForm from "../components/PostForm";
import { moderationMessage } from "../utils/moderation";
import { useCategories } from "../hooks/useCategories";
import { mergeById } from "../utils/format";
import { mentionsAi } from "../utils/mentions";

const PAGE_SIZE = 20;

export default function FeedPage() {
    // The selected category lives in the URL (/?category=Music), so a refresh,
    // the back button and a copied link all keep the filter. "" means All.
    const [searchParams, setSearchParams] = useSearchParams();
    const category = searchParams.get("category") || "";

    // If the list cannot be loaded, the chips and the form's picker are hidden; the feed still works.
    const categories = useCategories();
    // The loaded posts, tagged with the category they were loaded for. While the
    // tag differs from the selected category, the feed shows the loader, so posts
    // of one category are never shown under another chip.
    const [feed, setFeed] = useState({ category: null, posts: [], total: 0 });
    const [failure, setFailure] = useState(null); // { category, message }
    const [reloadKey, setReloadKey] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState("");
    const [createNotice, setCreateNotice] = useState("");
    const [gptPostId, setGptPostId] = useState(null);   // the new post asked GPT: link to where the reply appears

    const status = feed.category === category ? "ready" : failure?.category === category ? "error" : "loading";

    // First page of posts, reloaded whenever the category changes.
    useEffect(() => {
        let cancelled = false;

        postsApi.list({ limit: PAGE_SIZE, category })
            .then(({ items, meta }) => {
                if (cancelled) return;
                setFeed({ category, posts: items, total: meta.total });
                setFailure(null);
                setMoreError("");
            })
            .catch((err) => {
                if (cancelled) return;
                setFailure({ category, message: getErrorMessage(err, "Could not load the feed.") });
            });

        return () => { cancelled = true; };
    }, [category, reloadKey]);

    function selectCategory(name) {
        setSearchParams(name ? { category: name } : {});
    }

    function retry() {
        setFailure(null);
        setReloadKey((k) => k + 1);
    }

    async function loadMore() {
        setLoadingMore(true);
        setMoreError("");
        try {
            const { items, meta } = await postsApi.list({ limit: PAGE_SIZE, offset: feed.posts.length, category });
            // Ignore the answer if the user switched category while it was loading.
            setFeed((prev) => (
                prev.category === category
                    ? { ...prev, posts: mergeById(prev.posts, items), total: meta.total }
                    : prev
            ));
        } catch (err) {
            setMoreError(getErrorMessage(err, "Could not load more posts."));
        } finally {
            setLoadingMore(false);
        }
    }

    async function createPost(title, body, postCategory, visibility, gptOptions) {
        const { post, moderation } = await postsApi.create(title, body, postCategory, visibility, gptOptions);
        // E.g. "flagged … hidden until an admin reviews it" or "moderation unavailable".
        setCreateNotice(moderationMessage(moderation) || "");
        setGptPostId(mentionsAi(post.mentions) ? post.id : null);

        if (category && post.category !== category) {
            // The new post is not in the filtered category: show All so it is visible.
            setSearchParams({});
            return;
        }

        setFeed((prev) => ({ ...prev, posts: [post, ...prev.posts], total: prev.total + 1 }));
    }

    function replacePost(updated) {
        // Edited into another category while filtering: it no longer belongs in this list.
        if (category && updated.category !== category) {
            removePost(updated.id);
            return;
        }
        setFeed((prev) => ({ ...prev, posts: prev.posts.map((p) => (p.id === updated.id ? updated : p)) }));
    }

    function removePost(id) {
        setFeed((prev) => ({
            ...prev,
            posts: prev.posts.filter((p) => p.id !== id),
            total: Math.max(0, prev.total - 1)
        }));
    }

    return (
        <div className="page">
            <h1>Feed</h1>

            <section className="card" aria-label="New post">
                <h2>Create a post</h2>
                {/* While a filter is active, new posts start in that category. */}
                <PostForm
                    categories={categories}
                    initialCategory={category || "General"}
                    onSubmit={createPost}
                    submitLabel="Publish"
                />
                {createNotice && <p className="state state-notice" role="status">{createNotice}</p>}
                {gptPostId && (
                    <p className="state state-notice" role="status">
                        <span className="tag tag-ai">AI</span> GPT will reply in the comments.{" "}
                        <Link to={`/posts/${gptPostId}`}>Open the post to see its answer</Link>
                    </p>
                )}
            </section>

            {categories.length > 0 && (
                <CategoryBar categories={categories} selected={category} onSelect={selectCategory} />
            )}

            {status === "loading" && <Loader text="Loading posts…" />}
            {status === "error" && <ErrorMessage message={failure.message} onRetry={retry} />}
            {status === "ready" && feed.posts.length === 0 && (
                <EmptyState>
                    {category ? `No posts in ${category} yet.` : "No posts yet. Write the first one above."}
                </EmptyState>
            )}

            {status === "ready" && feed.posts.map((post) => (
                <PostCard key={post.id} post={post} onUpdated={replacePost} onDeleted={removePost} />
            ))}

            {status === "ready" && feed.posts.length < feed.total && (
                <button type="button" className="btn" onClick={loadMore} disabled={loadingMore}>
                    <Icon name="more" />{loadingMore ? "Loading…" : "Load more posts"}
                </button>
            )}
            <ErrorMessage message={moreError} />
        </div>
    );
}