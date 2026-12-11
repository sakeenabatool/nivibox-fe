import * as Sentry from "@sentry/react";
import { Link } from "react-router-dom";

import Icon from "./Icon";

/**
 * Catches render errors in the page below it and shows a fallback instead of a
 * blank screen (Assignment 7). <Sentry.ErrorBoundary> reports the error once;
 * without a DSN it is an ordinary error boundary.
 *
 * `inLayout`: the boundary sits inside the navbar layout (the usual case), so
 * the fallback can offer links. The outer boundary in main.jsx uses a plain
 * fallback because the router itself may be what failed.
 */
export default function AppErrorBoundary({ children, inLayout = true }) {
    return (
        <Sentry.ErrorBoundary
            fallback={({ resetError, eventId }) => (
                <div className="page">
                    <section className="card error-fallback" role="alert">
                        <h1>Something went wrong on this page</h1>
                        <p>The error has been reported. You can try again, or go back to the feed.</p>
                        {eventId && <p className="meta">Reference: {eventId.slice(0, 8)}</p>}
                        <div className="form-actions">
                            <button type="button" className="btn btn-primary" onClick={resetError}>
                                <Icon name="retry" />Try again
                            </button>
                            {inLayout
                                ? <Link to="/" className="btn" onClick={resetError}>Go to the feed</Link>
                                : <a href="/" className="btn">Reload the app</a>}
                        </div>
                    </section>
                </div>
            )}
        >
            {children}
        </Sentry.ErrorBoundary>
    );
}
