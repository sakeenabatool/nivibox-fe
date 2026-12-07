import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { getErrorMessage } from "../api/client";
import { ErrorMessage } from "../components/Feedback";
import { useAuth } from "../hooks/useAuth";
import Icon from "../components/Icon";

export default function LoginPage() {
    const { login, bootError } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);

    // Return to the page the user originally asked for.
    const from = location.state?.from?.pathname || "/";

    async function handleSubmit(event) {
        event.preventDefault();
        setPending(true);
        setError("");
        try {
            await login(email, password);
            navigate(from, { replace: true });
        } catch (err) {
            setError(getErrorMessage(err));
            setPassword("");
            setPending(false);
        }
    }

    return (
        <div className="auth-page card">
            <h1>Log in</h1>
            <ErrorMessage message={bootError} />

            <form className="auth-form" onSubmit={handleSubmit}>
                <label>
                    Email
                    <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={255} />
                </label>
                <label>
                    Password
                    <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </label>
                {error && <p className="field-error" role="alert">{error}</p>}
                <button type="submit" className="btn btn-primary" disabled={pending}>
                    <Icon name="login" />{pending ? "Logging in…" : "Log in"}
                </button>
            </form>

            <p className="auth-switch">
                No account yet? <Link to="/register">Create one</Link>
            </p>
        </div>
    );
}
