/**
 * @GPT mention helpers (Assignment 6). A mention is real only when the user
 * picked it from the menu; the text then contains the token "@GPT" and the
 * editor keeps the account id. Typing the letters alone is plain text.
 */
import { mentionsApi } from "../api";

// Same rule as the backend (services/mentionService.js): "@GPT" not inside a word or an email.
export const GPT_TOKEN = /(^|[^\w@.])@GPT(?![\w-])/i;
const GPT_TOKEN_GLOBAL = /(^|[^\w@.])(@GPT)(?![\w-])/gi;

export const hasGptToken = (text) => GPT_TOKEN.test(text || "");

/** True when a saved post/comment's mention list includes the AI account. */
export const mentionsAi = (mentions) => Array.isArray(mentions) && mentions.some((m) => m.type === "ai");

/**
 * Splits text into strings and { mention } parts so "@GPT" can be shown as a
 * chip. Only used when the saved item really mentions GPT.
 */
export function splitMentions(text) {
    const parts = [];
    let last = 0;
    for (const match of String(text).matchAll(GPT_TOKEN_GLOBAL)) {
        const start = match.index + match[1].length;
        if (start > last) parts.push(String(text).slice(last, start));
        parts.push({ mention: match[2] });
        last = start + match[2].length;
    }
    if (last < String(text).length) parts.push(String(text).slice(last));
    return parts;
}

// One request per page load; the list (just GPT) does not change.
let mentionablesPromise = null;
export function loadMentionables() {
    if (!mentionablesPromise) {
        mentionablesPromise = mentionsApi.search("").catch(() => {
            mentionablesPromise = null;   // try again next time
            return [];
        });
    }
    return mentionablesPromise;
}
