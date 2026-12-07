import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { getErrorMessage } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import Icon from "../components/Icon";

export default function RegisterPage() {
    const { register } = useAuth();
    const navigate = useNavigate();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        setPending(true);
        setError("");
        try {
            await register(name, email, password);
            navigate("/", { replace: true });
        } catch (err) {
            setError(getErrorMessage(err));
            setPending(false);
        }
    }

    return (
        <div className="auth-page card">
            <h1>Create an account</h1>

            <form className="auth-form" onSubmit={handleSubmit}>
                <label>
                    Name
                    <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
                </label>
                <label>
                    Email
                    <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={255} />
                </label>
                <label>
                    Password <span className="hint">(8–72 characters)</span>
                    <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} maxLength={72} />
                </label>
                {error && <p className="field-error" role="alert">{error}</p>}
                <button type="submit" className="btn btn-primary" disabled={pending}>
                    <Icon name="register" />{pending ? "Creating account…" : "Create account"}
                </button>
            </form>

            <p className="auth-switch">
                Already registered? <Link to="/login">Log in</Link>
            </p>
        </div>
    );
}
