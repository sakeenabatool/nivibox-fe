/** Small shared UI states: loading, error (with optional retry), empty, notice. */
import Icon from "./Icon";

export function Loader({ text = "Loading…" }) {
    return <p className="state state-loading" role="status">{text}</p>;
}

export function ErrorMessage({ message, onRetry }) {
    if (!message) return null;

    return (
        <div className="state state-error" role="alert">
            <span>{message}</span>
            {onRetry && (
                <button type="button" className="btn btn-small" onClick={onRetry}>
                    <Icon name="retry" />Try again
                </button>
            )}
        </div>
    );
}

export function EmptyState({ children }) {
    return <p className="state state-empty">{children}</p>;
}

export function Notice({ children }) {
    return <div className="state state-notice" role="status">{children}</div>;
}
