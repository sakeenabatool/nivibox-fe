import { useRef, useState } from "react";

import { usersApi } from "../api";
import { getErrorCode, getErrorMessage } from "../api/client";
import { formatDate } from "../utils/format";
import Avatar from "./Avatar";
import ConnectionSettings from "./ConnectionSettings";
import Icon from "./Icon";

// Mirrors the backend rules (the backend is the authority; these only give
// faster feedback before uploading).
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_NAME = 100;

const inCooldown = (iso) => Boolean(iso) && Date.parse(iso) > Date.now();

/**
 * Account settings shown only on your own profile: profile photo, display name
 * and agent connections. `onChange(user)` receives the updated own-profile object from the API.
 */
export default function ProfileSettings({ profile, onChange }) {
    return (
        <section className="card settings" aria-label="Account settings">
            <h2>Account settings</h2>
            <PhotoSettings profile={profile} onChange={onChange} />
            <NameSettings profile={profile} onChange={onChange} />
            <ConnectionSettings />
        </section>
    );
}

function PhotoSettings({ profile, onChange }) {
    const inputRef = useRef(null);
    const [file, setFile] = useState(null);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [pending, setPending] = useState(false);

    function handleSelect(event) {
        const chosen = event.target.files?.[0] || null;
        setSuccess("");
        setError("");
        setFile(null);
        if (!chosen) return;

        if (!PHOTO_TYPES.includes(chosen.type)) {
            setError("The photo must be a JPEG, PNG or WebP image.");
        } else if (chosen.size > MAX_PHOTO_BYTES) {
            setError("The photo must be 2 MB or smaller.");
        } else if (chosen.size === 0) {
            setError("The selected file is empty.");
        } else {
            setFile(chosen);
        }
    }

    async function handleUpload(event) {
        event.preventDefault();
        if (!file) return;

        setPending(true);
        setError("");
        try {
            const { user } = await usersApi.uploadPhoto(file);
            onChange(user);
            setSuccess(profile.avatarUrl ? "Your photo has been replaced." : "Your photo has been uploaded.");
            setFile(null);
            if (inputRef.current) inputRef.current.value = "";
        } catch (err) {
            setError(getErrorMessage(err, "Could not upload the photo."));
        } finally {
            setPending(false);
        }
    }

    const hasPhoto = Boolean(profile.avatarUrl);

    return (
        <form className="settings-row" onSubmit={handleUpload} aria-label="Profile photo">
            <Avatar user={profile} size="lg" alt={hasPhoto ? "Your current profile photo" : "Default avatar (no photo yet)"} />
            <div className="settings-fields">
                <label className="settings-label" htmlFor="photo-input">
                    {hasPhoto ? "Replace your profile photo" : "Upload a profile photo"}
                </label>
                <input
                    id="photo-input"
                    ref={inputRef}
                    type="file"
                    name="photo"
                    accept={PHOTO_TYPES.join(",")}
                    onChange={handleSelect}
                    disabled={pending}
                />
                <p className="hint">JPEG, PNG or WebP, up to 2 MB.</p>
                <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={!file || pending}>
                        <Icon name="photo" />{pending ? "Uploading…" : hasPhoto ? "Replace photo" : "Upload photo"}
                    </button>
                </div>
                {error && <p className="field-error" role="alert">{error}</p>}
                {success && <p className="field-success" role="status">{success}</p>}
            </div>
        </form>
    );
}

function NameSettings({ profile, onChange }) {
    const [name, setName] = useState(profile.name);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [pending, setPending] = useState(false);

    const availableAt = profile.nameChangeAvailableAt;
    const locked = inCooldown(availableAt);

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setSuccess("");

        const trimmed = name.trim();
        if (!trimmed) return setError("Name is required.");
        if (trimmed.length > MAX_NAME) return setError(`Name must be at most ${MAX_NAME} characters.`);
        if (trimmed === profile.name) return setError("The new name must be different from your current name.");

        setPending(true);
        try {
            const { user } = await usersApi.updateName(trimmed);
            onChange(user);
            setName(user.name);
            setSuccess("Your name has been changed.");
        } catch (err) {
            if (getErrorCode(err) === "NAME_CHANGE_COOLDOWN") {
                // Changed elsewhere (another tab or device): show the real next time.
                const next = err.response.data.error.details?.[0]?.nextChangeAt;
                if (next) onChange({ ...profile, nameChangeAvailableAt: next });
                setError(next ? `You can change your name again on ${formatDate(next)}.` : getErrorMessage(err));
            } else {
                setError(getErrorMessage(err, "Could not change your name."));
            }
        } finally {
            setPending(false);
        }
    }

    return (
        <form className="settings-row settings-name" onSubmit={handleSubmit} aria-label="Display name">
            <div className="settings-fields">
                <label className="settings-label" htmlFor="name-input">Display name</label>
                <input
                    id="name-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={MAX_NAME}
                    disabled={locked || pending}
                    autoComplete="name"
                />
                {locked ? (
                    <p className="hint" data-name-cooldown="">
                        <Icon name="clock" />You can change your name again on <strong>{formatDate(availableAt)}</strong>.
                    </p>
                ) : (
                    <p className="hint">After a change, you can change your name again after 6 days (144 hours).</p>
                )}
                <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={locked || pending}>
                        <Icon name="rename" />{pending ? "Saving…" : "Change name"}
                    </button>
                </div>
                {error && <p className="field-error" role="alert">{error}</p>}
                {success && <p className="field-success" role="status">{success}</p>}
            </div>
        </form>
    );
}
