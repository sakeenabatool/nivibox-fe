import { useState } from "react";

import { assetUrl } from "../api/client";
import Icon from "./Icon";

const SIZES = { sm: 24, md: 36, lg: 96 };

/**
 * A user's profile photo, or the default avatar when the user has none or the
 * image cannot be loaded (deleted file, expired session, network error).
 *
 * `alt` defaults to "" because the avatar is almost always shown next to the
 * user's name, which already carries the meaning for screen readers.
 */
export default function Avatar({ user, size = "md", alt = "" }) {
    const src = user?.avatarUrl ? assetUrl(user.avatarUrl) : null;
    const [failedSrc, setFailedSrc] = useState(null);
    const px = SIZES[size] || SIZES.md;

    if (src && failedSrc !== src) {
        return (
            <img
                className={`avatar avatar-${size}`}
                src={src}
                alt={alt}
                width={px}
                height={px}
                loading="lazy"
                onError={() => setFailedSrc(src)}
            />
        );
    }

    return (
        <span
            className={`avatar avatar-${size} avatar-default`}
            role={alt ? "img" : undefined}
            aria-label={alt || undefined}
            aria-hidden={alt ? undefined : "true"}
            data-default-avatar=""
        >
            <Icon name="profile" size={Math.round(px * 0.55)} />
        </span>
    );
}
