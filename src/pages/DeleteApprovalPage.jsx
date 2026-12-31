import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { integrationsApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import { ErrorMessage, Loader, Notice } from "../components/Feedback";
import Icon from "../components/Icon";
import { formatDate } from "../utils/format";

const NAMES = { chatgpt: "ChatGPT", claude: "Claude", antigravity: "Antigravity" };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const ENDED = {
    approved: "You approved this. Go back to the agent and tell it to continue. Nothing is deleted until it does.",
    expired: "This request expired. Nothing was deleted. Ask the agent to start again.",
    used: "This request was already used.",
    disconnected: "This agent is disconnected, so it cannot delete anything."
};

/**
 * An agent asked to delete a post. Only the browser session that connected the
 * agent can open and approve this page; the server checks that and the post.
 */
export default function DeleteApprovalPage({ approvalId }) {
    const [approval, setApproval] = useState(null);
    const [declined, setDeclined] = useState(false);
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);

    useEffect(() => {
        let cancelled = false;
        integrationsApi.getDeleteApproval(approvalId)
            .then((result) => { if (!cancelled) setApproval(result.approval); })
            .catch((err) => { if (!cancelled) setError(getErrorMessage(err, "Could not load this request.")); });
        return () => { cancelled = true; };
    }, [approvalId]);

    async function answer(work) {
        setPending(true);
        setError("");
        try {
            await work();
        } catch (err) {
            if (getErrorCode(err) === "APPROVAL_NOT_ACTIVE") setApproval((a) => ({ ...a, status: "expired" }));
            else setError(getErrorMessage(err, "Could not save your answer."));
        } finally {
            setPending(false);
        }
    }

    const approve = () => answer(async () => setApproval((await integrationsApi.approveDelete(approvalId)).approval));
    const decline = () => answer(async () => { await integrationsApi.declineDelete(approvalId); setDeclined(true); });

    if (declined) return <div className="page"><Notice>You kept your post. The agent cannot delete it.</Notice><Link to="/">Back to the feed</Link></div>;
    if (!approval) return error ? <ErrorMessage message={error} /> : <Loader text="Loading the request…" />;

    const { post, impact } = approval;
    const agent = NAMES[approval.provider];

    return (
        <div className="page">
            <section className="card" aria-labelledby="approval-title">
                <h1 id="approval-title">Let {agent} delete this post?</h1>
                <div className="approval-post">
                    <h2>{post.title}</h2>
                    <p className="meta">{formatDate(post.createdAt)} · {post.visibility === "private" ? "Private" : "Public"} · post {post.id}</p>
                    <p>{post.excerpt}</p>
                </div>
                <p>
                    Also deleted with it: {count(impact.comments, "comment or reply", "comments and replies")},{" "}
                    {count(impact.likes, "like", "likes")} and {count(impact.shares, "share", "shares")}.{" "}
                    <strong>This cannot be undone.</strong>
                </p>
                {approval.status === "pending" ? (
                    <div className="form-actions">
                        <button type="button" className="btn btn-danger" onClick={approve} disabled={pending}>
                            <Icon name="delete" />{pending ? "Saving…" : "Approve deletion"}
                        </button>
                        <button type="button" className="btn" onClick={decline} disabled={pending}><Icon name="cancel" />Keep my post</button>
                    </div>
                ) : <Notice>{ENDED[approval.status]}</Notice>}
                <ErrorMessage message={error} />
            </section>
        </div>
    );
}
