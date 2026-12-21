/** Formats an ISO timestamp from the API for display, e.g. "6 Nov 2026, 14:30". */
export function formatDate(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Formats a calendar date "YYYY-MM-DD" from the API, e.g. "16 Nov" or, with
 * withYear, "16 Nov 2026". The date is already a day in the server's time
 * zone, so it is NOT parsed with new Date(): that would read it as UTC
 * midnight and could show the previous day in the browser's time zone.
 */
export function formatDay(ymd, { withYear = false } = {}) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
    if (!match) return ymd || "";

    const label = `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]}`;
    return withYear ? `${label} ${match[1]}` : label;
}

/** "10 Nov – 16 Nov 2026", or with both years when the range crosses a year. */
export function formatDayRange(start, end) {
    const sameYear = start?.slice(0, 4) === end?.slice(0, 4);
    return `${formatDay(start, { withYear: !sameYear })} – ${formatDay(end, { withYear: true })}`;
}

/**
 * Formats an integer amount in MINOR units (cents) from the API, e.g.
 * formatMoney(500, "USD") -> "$5.00". Never does float maths on money.
 */
export function formatMoney(minor, currency) {
    if (!Number.isInteger(minor) || typeof currency !== "string") return "";
    try {
        return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
    } catch {
        return `${(minor / 100).toFixed(2)} ${currency}`;
    }
}

/** Adds items to a list, skipping any whose id is already present. */
export function mergeById(existing, incoming) {
    const seen = new Set(existing.map((item) => item.id));
    return [...existing, ...incoming.filter((item) => !seen.has(item.id))];
}
