import { useEffect, useState } from "react";

import { categoriesApi } from "../api";

// The predefined categories never change while the app runs, so they are
// fetched once and shared by every component (filter bar, create and edit forms).
let cached = null;   // string[] once loaded
let pending = null;  // the in-flight request

function loadCategories() {
    if (!pending) {
        pending = categoriesApi.list()
            .then(({ categories }) => { cached = categories; return categories; })
            .catch((err) => { pending = null; throw err; }); // allow a retry on the next mount
    }
    return pending;
}

/** The category names, alphabetical; [] while loading or if loading failed. */
export function useCategories() {
    const [categories, setCategories] = useState(cached || []);

    useEffect(() => {
        if (cached) return undefined;
        let cancelled = false;

        loadCategories()
            .then((names) => { if (!cancelled) setCategories(names); })
            .catch(() => { /* callers simply hide category controls */ });

        return () => { cancelled = true; };
    }, []);

    return categories;
}
