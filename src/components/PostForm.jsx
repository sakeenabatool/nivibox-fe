import { useState } from "react";

import { getErrorMessage } from "../api/client";
import { hasGptToken } from "../utils/mentions";
import CategorySuggestions from "./CategorySuggestions";
import Icon from "./Icon";
import MentionTextarea from "./MentionTextarea";

/**
 * Title, category, visibility and body form for creating and editing posts.
 * `onSubmit(title, body, category, visibility)` returns a promise. On create
 * the form is cleared; on edit the parent closes it. Visibility is "public"
 * (everyone) or "private" (only the author).
 *
 * `categories` is the predefined list. When it is empty (still loading, or it
 * failed to load) the picker is hidden and no category is sent: the backend
 * then uses "General" for a new post and keeps the current one on edit.
 * `initialCategory` is shown until the user picks one themselves, so the
 * create form can follow the feed's active filter.
 *
 * With the picker shown, "Suggest categories" offers AI suggestions; picking
 * one only sets the picker. `postId` (edit form) lets the server apply the
 * saved post's privacy to that request.
 *
 * The body supports a selected @GPT mention (Assignment 6). onSubmit also
 * gets { mentions, gptConsent }. A private post may mention GPT only with
 * "Allow GPT to read this private post" ticked (gptConsent).
 */
export default function PostForm({
    initialTitle = "",
    initialBody = "",
    initialCategory = "General",
    initialVisibility = "public",
    postId,
    categories = [],
    submitLabel = "Post",
    submitIcon = "publish",
    onSubmit,
    onCancel,
    resetOnSuccess = true,
    initialMentions = [],
    initialGptConsent = false
}) {
    const [title, setTitle] = useState(initialTitle);
    const [body, setBody] = useState(initialBody);
    const [pickedCategory, setPickedCategory] = useState(null); // null = not chosen yet
    const [visibility, setVisibility] = useState(initialVisibility);
    const [selected, setSelected] = useState(() => initialMentions.find((m) => m.type === "ai") || null);
    const [gptConsent, setGptConsent] = useState(initialGptConsent);
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);
    const [resetCount, setResetCount] = useState(0);   // new suggestions box after each reset

    const category = pickedCategory ?? initialCategory;
    const showPicker = categories.length > 0;

    async function handleSubmit(event) {
        event.preventDefault();
        if (pending) return;

        setPending(true);
        setError("");

        try {
            const mentions = selected && hasGptToken(body) ? [{ userId: selected.userId }] : [];
            await onSubmit(title, body, showPicker ? category : undefined, visibility, {
                mentions,
                gptConsent: visibility === "private" ? gptConsent : undefined
            });
            if (resetOnSuccess) {
                setTitle("");
                setBody("");
                setSelected(null);
                setGptConsent(false);
                setPickedCategory(null);
                setVisibility("public");
                setResetCount((n) => n + 1);
            }
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setPending(false);
        }
    }

    return (
        <form className="post-form" onSubmit={handleSubmit}>
            <input
                aria-label="Post title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title"
                maxLength={255}
                required
            />
            {showPicker && (
                <label className="category-field">
                    <span>Category</span>
                    <select
                        aria-label="Post category"
                        value={category}
                        onChange={(e) => setPickedCategory(e.target.value)}
                        required
                    >
                        {/* Keep an unknown current value selectable rather than silently changing it. */}
                        {!categories.includes(category) && <option value={category}>{category}</option>}
                        {categories.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                </label>
            )}
            {showPicker && (
                <CategorySuggestions
                    key={resetCount}
                    title={title}
                    body={body}
                    visibility={visibility}
                    savedPrivate={postId !== undefined && initialVisibility === "private"}
                    postId={postId}
                    selected={category}
                    onPick={setPickedCategory}
                />
            )}
            <label className="category-field">
                <span>Who can see it</span>
                <select aria-label="Post visibility" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                    <option value="public">Public: everyone</option>
                    <option value="private">Private: only me</option>
                </select>
            </label>
            {visibility === "private" && (
                <label className="checkbox-field">
                    <input type="checkbox" checked={gptConsent} onChange={(e) => setGptConsent(e.target.checked)} />
                    <span>Allow GPT to read this private post and its comments (needed to mention @GPT here)</span>
                </label>
            )}
            <MentionTextarea
                aria-label="Post body"
                value={body}
                onChange={setBody}
                selected={selected}
                onSelectedChange={setSelected}
                blockedReason={visibility === "private" && !gptConsent
                    ? "This post is private: tick \"Allow GPT to read this private post\" to mention GPT."
                    : undefined}
                placeholder="What's on your mind? Type @ to ask GPT"
                maxLength={10000}
                rows={4}
                required
            />
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={pending}>
                    <Icon name={submitIcon} />{pending ? "Saving…" : submitLabel}
                </button>
                {onCancel && (
                    <button type="button" className="btn" onClick={onCancel} disabled={pending}>
                        <Icon name="cancel" />Cancel
                    </button>
                )}
            </div>
        </form>
    );
}
