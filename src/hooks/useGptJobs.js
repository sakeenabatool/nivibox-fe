import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { aiJobsApi } from "../api";

export const POLL_MS = 5000;
const ACTIVE = new Set(["queued", "running"]);

export const sourceKey = (type, id) => `${type}:${id}`;

/**
 * GPT jobs of one post and its comments (Assignment 6), from
 * GET /ai-mention-jobs?postId=. Polls every 5 s while any job is queued or
 * running and stops when none is.
 *
 * Returns { latest, completions, refresh, retry }:
 *   latest       Map sourceKey -> the newest job of that post/comment
 *   completions  Map sourceKey -> how many jobs of that source completed
 *                (bumps when a reply arrives, so the thread can reload)
 *   refresh()    load now (after saving something that mentions GPT)
 *   retry(job)   POST /retry for a failed job, then poll again
 */
export function useGptJobs(postId, enabled = true) {
    const [jobs, setJobs] = useState([]);
    const [tick, setTick] = useState(0);
    const timer = useRef(null);

    const refresh = useCallback(() => setTick((t) => t + 1), []);

    useEffect(() => {
        if (!enabled) return undefined;
        let live = true;

        async function load() {
            try {
                const { jobs: loaded } = await aiJobsApi.listForPost(postId);
                if (!live) return;
                setJobs(loaded);
                if (loaded.some((j) => ACTIVE.has(j.status))) timer.current = setTimeout(load, POLL_MS);
            } catch {
                // A failed poll is not shown: try again later while the page is open.
                if (live) timer.current = setTimeout(load, POLL_MS * 2);
            }
        }

        clearTimeout(timer.current);
        load();
        return () => {
            live = false;
            clearTimeout(timer.current);
        };
    }, [postId, enabled, tick]);

    const retry = useCallback(async (job) => {
        const { job: updated } = await aiJobsApi.retry(job.id);
        setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
        refresh();
    }, [refresh]);

    const latest = new Map();
    const completions = new Map();
    for (const job of jobs) {   // ordered by id: the last one wins
        const key = sourceKey(job.sourceType, job.sourceId);
        latest.set(key, job);
        if (job.status === "completed") completions.set(key, (completions.get(key) || 0) + 1);
    }

    return { latest, completions, refresh, retry };
}

export const GptJobsContext = createContext(null);

/** The jobs of the surrounding CommentSection (null outside one). */
export const useGptJobsContext = () => useContext(GptJobsContext);

/**
 * Calls onArrive(delta) when the number of completed jobs for `key` grows
 * after the first load (not for replies that were already there).
 */
export function useOnGptReply(completions, key, onArrive) {
    const count = completions?.get(key) || 0;
    const seen = useRef(null);
    const callback = useRef(onArrive);
    useEffect(() => { callback.current = onArrive; });

    useEffect(() => {
        if (seen.current !== null && count > seen.current) callback.current(count - seen.current);
        seen.current = count;
    }, [count]);
}
