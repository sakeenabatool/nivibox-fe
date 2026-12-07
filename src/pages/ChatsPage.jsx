import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { chatsApi } from "../api";
import { getErrorMessage } from "../api/client";
import Avatar from "../components/Avatar";
import { EmptyState, ErrorMessage, Loader } from "../components/Feedback";
import { useAuth } from "../hooks/useAuth";
import { formatDate } from "../utils/format";

export default function ChatsPage() {
    const { user } = useAuth();
    const [chats, setChats] = useState([]);
    const [status, setStatus] = useState("loading");
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;

        chatsApi.list({ limit: 100 })
            .then(({ items }) => {
                if (cancelled) return;
                setChats(items);
                setStatus("ready");
            })
            .catch((err) => {
                if (cancelled) return;
                setError(getErrorMessage(err, "Could not load your conversations."));
                setStatus("error");
            });

        return () => { cancelled = true; };
    }, [reloadKey]);

    function retry() {
        setStatus("loading");
        setReloadKey((k) => k + 1);
    }

    return (
        <div className="page">
            <h1>Chats</h1>

            {status === "loading" && <Loader text="Loading conversations…" />}
            {status === "error" && <ErrorMessage message={error} onRetry={retry} />}
            {status === "ready" && chats.length === 0 && (
                <EmptyState>
                    No conversations yet. Open someone's profile from <Link to="/users">People</Link> and press “Message”.
                </EmptyState>
            )}

            {status === "ready" && chats.length > 0 && (
                <ul className="chat-list">
                    {chats.map((chat) => (
                        <li key={chat.id}>
                            <Link to={`/chats/${chat.id}`} className="card chat-row" data-chat-id={chat.id}>
                                <Avatar user={chat.otherParticipant} size="md" />
                                <span className="chat-name">
                                    {chat.otherParticipant.name}
                                    {chat.isBlocked && <span className="tag tag-danger">blocked</span>}
                                </span>
                                <span className="chat-preview">
                                    {chat.lastMessage
                                        ? `${chat.lastMessage.senderId === user.id ? "You: " : ""}${chat.lastMessage.body}`
                                        : "No messages yet"}
                                </span>
                                <span className="meta">
                                    {formatDate(chat.lastMessage ? chat.lastMessage.createdAt : chat.createdAt)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
