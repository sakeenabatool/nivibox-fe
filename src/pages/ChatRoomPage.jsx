import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { chatsApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import Avatar from "../components/Avatar";
import BodyForm from "../components/BodyForm";
import { EmptyState, ErrorMessage, Loader, Notice } from "../components/Feedback";
import { useAuth } from "../hooks/useAuth";
import { formatDate } from "../utils/format";
import Icon from "../components/Icon";

const PAGE_SIZE = 50;
const POLL_MS = 5000;

/** Merge messages by id and keep them in chronological order. */
function mergeMessages(existing, incoming) {
    const byId = new Map(existing.map((m) => [m.id, m]));
    for (const m of incoming) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id);
}

/** One conversation. Rendered with key={chatId}, so it remounts per chat. */
export default function ChatRoomPage({ chatId }) {
    const { user } = useAuth();
    const [chat, setChat] = useState(null);
    const [messages, setMessages] = useState([]);
    const [total, setTotal] = useState(0);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [blocked, setBlocked] = useState(false);
    const [sendRejected, setSendRejected] = useState("");
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [olderError, setOlderError] = useState("");
    const bottomRef = useRef(null);
    const lastMessageId = messages.length ? messages[messages.length - 1].id : null;

    // Initial load: conversation details (from the chat list) + latest messages.
    useEffect(() => {
        let cancelled = false;

        Promise.all([chatsApi.messages(chatId, { limit: PAGE_SIZE }), chatsApi.list({ limit: 100 })])
            .then(([{ items, meta }, { items: chats }]) => {
                if (cancelled) return;
                const found = chats.find((c) => c.id === Number(chatId)) || null;
                setChat(found);
                setBlocked(Boolean(found?.isBlocked));
                setMessages(items);
                setTotal(meta.total);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                const code = getErrorCode(err);
                if (code === "NOT_CHAT_PARTICIPANT") {
                    setError("You are not a participant in this conversation.");
                    setStatus("denied");
                } else if (code === "CHAT_NOT_FOUND" || err.response?.status === 400) {
                    setError("This conversation does not exist.");
                    setStatus("denied");
                } else {
                    setError(getErrorMessage(err, "Could not load this conversation."));
                    setStatus("error");
                }
            });

        return () => { cancelled = true; };
    }, [chatId, reloadKey]);

    // Poll for new messages while the conversation is open.
    useEffect(() => {
        if (status !== "ready") return undefined;

        const timer = setInterval(() => {
            chatsApi.messages(chatId, { limit: PAGE_SIZE })
                .then(({ items, meta }) => {
                    setMessages((prev) => mergeMessages(prev, items));
                    setTotal(meta.total);
                })
                .catch(() => { /* transient; the next poll retries. A 401 is handled globally. */ });
        }, POLL_MS);

        return () => clearInterval(timer);
    }, [chatId, status]);

    // Keep the newest message in view.
    useEffect(() => {
        if (lastMessageId !== null) bottomRef.current?.scrollIntoView({ block: "end" });
    }, [lastMessageId]);

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    async function loadOlder() {
        setLoadingOlder(true);
        setOlderError("");
        try {
            const { items, meta } = await chatsApi.messages(chatId, { limit: PAGE_SIZE, offset: messages.length });
            setMessages((prev) => mergeMessages(items, prev));
            setTotal(meta.total);
        } catch (err) {
            setOlderError(getErrorMessage(err, "Could not load older messages."));
        } finally {
            setLoadingOlder(false);
        }
    }

    async function send(text) {
        const { message } = await chatsApi.send(chatId, text);
        setMessages((prev) => mergeMessages(prev, [message]));
        setTotal((t) => t + 1);
        // A successful send proves no block exists (e.g. it was lifted meanwhile).
        setBlocked(false);
        setSendRejected("");
    }

    function handleSendError(err) {
        if (getErrorCode(err) === "USER_BLOCKED") {
            setBlocked(true);
            setSendRejected(
                `Your message was not sent. You can't message ${chat?.otherParticipant.name || "this user"} because one of you has blocked the other. ` +
                "Your text has been kept, and earlier messages remain visible."
            );
            return true; // handled: keep the typed text, show the explanation above
        }
        return false;
    }

    if (status === "loading") return <Loader text="Loading conversation…" />;
    if (status === "denied") {
        return (
            <div className="page">
                <ErrorMessage message={error} />
                <p><Link to="/chats" className="icon-link"><Icon name="back" />Back to chats</Link></p>
            </div>
        );
    }
    if (status === "error") return <ErrorMessage message={error} onRetry={retry} />;

    const otherName = chat?.otherParticipant.name || "Conversation";

    return (
        <div className="page chat-room">
            <p><Link to="/chats" className="icon-link"><Icon name="back" />All chats</Link></p>
            <h1 className="chat-title">
                {chat && <Avatar user={chat.otherParticipant} size="md" />}
                {chat ? <Link to={`/users/${chat.otherParticipant.id}`}>{otherName}</Link> : otherName}
            </h1>

            {messages.length < total && (
                <button type="button" className="btn btn-small" onClick={loadOlder} disabled={loadingOlder}>
                    <Icon name="more" />{loadingOlder ? "Loading…" : "Load older messages"}
                </button>
            )}
            <ErrorMessage message={olderError} />

            <div className="messages" aria-live="polite">
                {messages.length === 0 && <EmptyState>No messages yet. Say hello!</EmptyState>}
                {messages.map((m) => {
                    const mine = m.senderId === user.id;
                    return (
                        <div key={m.id} className={`message ${mine ? "mine" : "theirs"}`} data-message-id={m.id}>
                            <p className="message-body">{m.body}</p>
                            {m.sharedPost && (
                                <Link to={`/posts/${m.sharedPost.id}`} className="shared-post icon-link">
                                    <Icon name="share" />View post: {m.sharedPost.title}
                                </Link>
                            )}
                            <p className="meta byline">
                                <Avatar user={mine ? user : m.sender} size="sm" />
                                {mine ? "You" : m.sender.name} · {formatDate(m.createdAt)}
                            </p>
                        </div>
                    );
                })}
                <div ref={bottomRef} />
            </div>

            {sendRejected ? (
                <ErrorMessage message={sendRejected} />
            ) : (
                blocked && <Notice>Messaging is unavailable because one of you has blocked the other. Earlier messages are still visible.</Notice>
            )}

            <BodyForm
                placeholder={`Message ${otherName}…`}
                label="Message"
                submitLabel="Send"
                rows={2}
                onSubmit={send}
                onError={handleSendError}
            />
        </div>
    );
}
