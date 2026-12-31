import { useCallback, useEffect, useId, useState } from "react";

import { integrationsApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import { formatDate } from "../utils/format";
import { ErrorMessage, Loader } from "./Feedback";
import Icon from "./Icon";

const POLL_MS = 3000;

const AGENTS = [
    { provider: "chatgpt", name: "ChatGPT", logo: "/integrations/chatgpt.svg", wide: true, about: "Through your own private Secure MCP Tunnel." },
    { provider: "claude", name: "Claude", logo: "/integrations/claude.svg", about: "In the Claude Desktop app, as a private extension." },
    { provider: "antigravity", name: "Antigravity", logo: "/integrations/antigravity.svg", about: "In the Google Antigravity app, as a local server." }
];

// The words come from the server's state. A download or a copied command never counts as connected.
const STATUS = {
    setup_needed: { label: "Setup needed", tag: "tag-muted" },
    connected: { label: "Connected", tag: "tag-paid" },
    expired: { label: "Expired", tag: "tag-pending" },
    disconnected: { label: "Disconnected", tag: "tag-muted" }
};

function describeError(err, fallback) {
    if (!err?.response) return "Local server is offline. Start the Nivibox backend, then try again.";
    if (getErrorCode(err) === "UNAUTHENTICATED") return "Log in to Nivibox first.";
    return getErrorMessage(err, fallback);
}

/** Own profile only: connect ChatGPT, Claude or Antigravity on this computer (Assignment 10). */
export default function ConnectionSettings() {
    const [data, setData] = useState(null);
    const [error, setError] = useState("");

    const refresh = useCallback(async () => {
        try {
            const result = await integrationsApi.list();
            setData(result);
            setError("");
            return result.connections;
        } catch (err) {
            setError(describeError(err, "Could not load your connections."));
            return null;
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        integrationsApi.list()
            .then((result) => { if (!cancelled) setData(result); })
            .catch((err) => { if (!cancelled) setError(describeError(err, "Could not load your connections.")); });
        return () => { cancelled = true; };
    }, []);

    return (
        <section className="connections" aria-labelledby="connections-title">
            <h3 id="connections-title">Connection settings</h3>
            <p className="meta">
                Let an AI agent on this computer create, edit and delete your posts and comment for you. It never sees your
                password, and it stops working when you log out.
            </p>
            <ErrorMessage message={error} onRetry={refresh} />
            {!data && !error && <Loader text="Loading connections…" />}
            {data && (
                <div className="connection-grid">
                    {AGENTS.map((agent) => (
                        <AgentCard
                            key={agent.provider}
                            agent={agent}
                            connection={data.connections.find((c) => c.provider === agent.provider)}
                            setup={data.setup}
                            refresh={refresh}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}

function AgentCard({ agent, connection, setup, refresh }) {
    const titleId = useId();
    const stepsId = useId();
    const [open, setOpen] = useState(false);
    const [pairing, setPairing] = useState(null);     // { code, expiresAt, previousId }
    const [codeExpired, setCodeExpired] = useState(false);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");

    const connected = connection.status === "connected";
    const paired = Boolean(pairing) && connected && connection.connectionId !== pairing.previousId;
    const waiting = Boolean(pairing) && !paired && !codeExpired;

    // While a code is on screen, watch for the installer using it, and hide the code when its time is up.
    useEffect(() => {
        if (!waiting) return undefined;
        const poll = setInterval(refresh, POLL_MS);
        const expiry = setTimeout(() => setCodeExpired(true), Math.max(0, Date.parse(pairing.expiresAt) - Date.now()));
        return () => { clearInterval(poll); clearTimeout(expiry); };
    }, [waiting, pairing, refresh]);

    async function act(name, work, fallback) {
        setBusy(name);
        setError("");
        try { await work(); } catch (err) { setError(describeError(err, fallback)); } finally { setBusy(""); }
    }

    const createCode = () => act("code", async () => {
        const { code, expiresAt } = await integrationsApi.createPairingCode(agent.provider);
        setCodeExpired(false);
        setPairing({ code, expiresAt, previousId: connection.connectionId });
    }, "Could not create a code.");

    const disconnect = () => act("disconnect", async () => {
        await integrationsApi.disconnect(connection.connectionId);
        setPairing(null);
        await refresh();
    }, "Could not disconnect.");

    const status = STATUS[connection.status];

    return (
        <article className="connection-card" aria-labelledby={titleId}>
            <div className="connection-head">
                <img
                    className={agent.wide ? "connection-logo connection-logo-wide" : "connection-logo"}
                    src={agent.logo}
                    alt={`${agent.name} logo`}
                />
                <span className={`tag ${status.tag}`} role="status">{status.label}</span>
            </div>
            <h4 id={titleId}>{agent.name}</h4>
            <p className="meta">{agent.about}</p>
            {connected && (
                <p className="meta">
                    Since {formatDate(connection.connectedAt)}.{" "}
                    {connection.lastUsedAt ? `Last used ${formatDate(connection.lastUsedAt)}.` : "Not used yet."}
                </p>
            )}
            {connection.status === "expired" && <p className="meta">Session ended, reconnect with a new code.</p>}

            <div className="form-actions">
                <button type="button" className="btn btn-primary btn-small" aria-expanded={open} aria-controls={stepsId} onClick={() => setOpen((v) => !v)}>
                    <Icon name="connect" />{open ? "Hide steps" : connected ? "Setup steps" : `Set up ${agent.name}`}
                </button>
                <button type="button" className="btn btn-small" onClick={() => act("refresh", refresh)} disabled={busy !== ""}>
                    <Icon name="retry" />Refresh status
                </button>
                {connected && (
                    <button type="button" className="btn btn-small btn-danger" onClick={disconnect} disabled={busy !== ""}>
                        <Icon name="cancel" />{busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
                    </button>
                )}
            </div>
            <ErrorMessage message={error} />

            <div id={stepsId} hidden={!open} className="connection-steps">
                {open && (
                    <Steps provider={agent.provider} setup={setup}>
                        <div className="pairing">
                            {waiting && (
                                <>
                                    <p className="pairing-code"><span className="visually-hidden">Pairing code: </span><code>{pairing.code}</code></p>
                                    <p className="hint">Works once, until {formatDate(pairing.expiresAt)}. Never paste it into a chat with the agent.</p>
                                    <p className="meta" role="status">Waiting for {agent.name} to connect…</p>
                                </>
                            )}
                            {paired && <p className="field-success" role="status">{agent.name} is connected.</p>}
                            {codeExpired && !paired && <p className="field-error" role="alert">Code expired. Create a new code and try again.</p>}
                            <button type="button" className="btn btn-small" onClick={createCode} disabled={busy !== ""}>
                                <Icon name="key" />{busy === "code" ? "Creating…" : pairing ? "Create a new code" : "Create pairing code"}
                            </button>
                        </div>
                    </Steps>
                )}
            </div>
        </article>
    );
}

/** The steps the user carries out themselves. `children` is the pairing-code control. */
function Steps({ provider, setup, children }) {
    if (!setup) return <p className="meta">Agent setup is only available when Nivibox runs on your own computer.</p>;

    const serverPath = setup.serverPath.replaceAll("\\", "/");
    const pairCommand = `node "${serverPath}" pair --provider ${provider}`;
    const notBuilt = !setup.serverBuilt && (
        <p className="field-error" role="alert">The plugin is not built yet. In backend/nivibox-plugin run: npm install, then npm run build.</p>
    );

    if (provider === "claude") {
        return (
            <ol>
                <li>
                    Download the private Nivibox extension.
                    {setup.claudePackageBuilt
                        ? <a className="btn btn-small" href={integrationsApi.claudePackageUrl} download><Icon name="download" />Download extension (.mcpb)</a>
                        : notBuilt || <p className="field-error" role="alert">The extension is not built yet. In backend/nivibox-plugin run: npm run build.</p>}
                </li>
                <li>Create a code. You will paste it in the next step.{children}</li>
                <li>
                    In Claude Desktop open <strong>Settings → Extensions → Advanced settings → Install Extension…</strong>, choose the
                    file, read what it asks for, and paste the code in <strong>Pairing code</strong>. Then turn the extension on.
                </li>
                <li>Reconnecting later? Open the Nivibox extension&apos;s settings in Claude and replace the old code with a new one.</li>
            </ol>
        );
    }

    if (provider === "antigravity") {
        const config = JSON.stringify({ mcpServers: { nivibox: { command: "node", args: [serverPath, "--provider", "antigravity"] } } }, null, 2);
        return (
            <>
                {notBuilt}
                <ol>
                    <li>
                        Add this to <code>.agents/mcp_config.json</code> in the project you open in Antigravity (or to{" "}
                        <code>~/.gemini/config/mcp_config.json</code> for every project). If the file exists, add only the{" "}
                        <code>nivibox</code> part.
                        <Snippet label="Antigravity configuration" text={config} />
                    </li>
                    <li>Create a code.{children}</li>
                    <li>Run this in a terminal and type the code when it asks.<Snippet label="Pairing command" text={pairCommand} /></li>
                    <li>
                        In Antigravity trust the workspace, open <strong>Plugins → Installed → MCP Servers</strong>, and choose{" "}
                        <strong>⋮ → Restart</strong> next to nivibox. Approve each tool when Antigravity asks.
                    </li>
                </ol>
            </>
        );
    }

    return (
        <>
            {notBuilt}
            <p className="meta">
                ChatGPT cannot open a server on your computer directly. OpenAI&apos;s Secure MCP Tunnel makes an outgoing connection
                for it, so Nivibox itself is never put on the internet. Use a tunnel that only you can use, and never share its ID.
            </p>
            <ol>
                <li>Create a code.{children}</li>
                <li>Run this in a terminal and type the code when it asks.<Snippet label="Pairing command" text={pairCommand} /></li>
                <li>
                    In <a href="https://platform.openai.com/settings/organization/tunnels" target="_blank" rel="noreferrer">OpenAI tunnel settings</a>{" "}
                    create your tunnel and download <code>tunnel-client</code>. You also need a runtime API key.
                </li>
                <li>
                    Start the tunnel in PowerShell. Put your tunnel ID in the second line, and type the key when it asks.
                    <Snippet
                        label="Tunnel commands"
                        text={[
                            "$env:CONTROL_PLANE_API_KEY = Read-Host \"Runtime API key\"",
                            `tunnel-client init --sample sample_mcp_stdio_local --profile nivibox --tunnel-id YOUR_TUNNEL_ID --mcp-command "node ${serverPath} --provider chatgpt"`,
                            "tunnel-client run --profile nivibox"
                        ].join("\n")}
                    />
                </li>
                <li>
                    At <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">chatgpt.com/plugins</a> choose{" "}
                    <strong>+ → Add custom MCP server → Tunnel</strong>, pick your tunnel, read the warning and create it. Keep it private.
                </li>
            </ol>
            <p className="hint">
                No Tunnel option, or no permission to create one? This account cannot use the required tunnel. Ask the owner of your
                OpenAI organization for Tunnels access, or use Claude or Antigravity.
            </p>
        </>
    );
}

function Snippet({ label, text }) {
    const [message, setMessage] = useState("");

    async function copy() {
        try {
            await navigator.clipboard.writeText(text);
            setMessage("Copied");
        } catch {
            setMessage("Select the text and copy it");
        }
    }

    return (
        <div className="snippet">
            <pre tabIndex={0} aria-label={label}>{text}</pre>
            <button type="button" className="btn btn-small" onClick={copy} aria-label={`Copy ${label}`}><Icon name="copy" />Copy</button>
            <span className="hint" role="status">{message}</span>
        </div>
    );
}
