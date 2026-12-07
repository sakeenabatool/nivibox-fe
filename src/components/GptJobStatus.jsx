import { useState } from "react";

import { getErrorMessage } from "../api/client";
import Icon from "./Icon";

/**
 * Status of the newest GPT job for a post or comment (Assignment 6):
 * "GPT is thinking…" while queued/running, a retryable error when it failed,
 * the reason when it was cancelled. Nothing once the reply has arrived (the
 * reply itself is in the thread, with an AI badge).
 */
export default function GptJobStatus({ job, onRetry }) {
    const [retrying, setRetrying] = useState(false);
    const [error, setError] = useState("");

    if (!job || job.status === "completed") return null;

    async function retry() {
        setRetrying(true);
        setError("");
        try {
            await onRetry(job);
        } catch (err) {
            setError(getErrorMessage(err, "Could not retry."));
        } finally {
            setRetrying(false);
        }
    }

    if (job.status === "queued" || job.status === "running") {
        return (
            <p className="gpt-status gpt-thinking" role="status">
                <span className="gpt-dots" aria-hidden="true"><i /><i /><i /></span>
                <span className="tag tag-ai">AI</span> GPT is thinking…
            </p>
        );
    }

    return (
        <div className={`gpt-status gpt-${job.status}`} role="alert">
            <span className="tag tag-ai">AI</span>
            <span>
                {job.status === "failed" ? "GPT could not reply." : "GPT did not reply."}{" "}
                {job.error}
            </span>
            {job.canRetry && (
                <button type="button" className="btn btn-small" onClick={retry} disabled={retrying}>
                    <Icon name="retry" />{retrying ? "Retrying…" : "Retry"}
                </button>
            )}
            {error && <span className="field-error">{error}</span>}
        </div>
    );
}
