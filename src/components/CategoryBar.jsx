import { useCallback, useEffect, useRef, useState } from "react";

import Icon from "./Icon";

/**
 * Horizontal row of category "chips", like YouTube's. "All" is first and means
 * no filter (selected === ""). Scroll arrows appear only when chips overflow.
 */
export default function CategoryBar({ categories, selected, onSelect }) {
    const scrollerRef = useRef(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const updateArrows = useCallback(() => {
        const el = scrollerRef.current;
        if (!el) return;
        setCanScrollLeft(el.scrollLeft > 0);
        setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    }, []);

    // Recalculate the arrows whenever the bar's width changes (window resize, rotation).
    useEffect(() => {
        const el = scrollerRef.current;
        if (!el) return undefined;
        const observer = new ResizeObserver(updateArrows);
        observer.observe(el);
        return () => observer.disconnect();
    }, [updateArrows]);

    // On first show, bring the selected chip into view (e.g. after a refresh on ?category=Gaming).
    useEffect(() => {
        const el = scrollerRef.current;
        const chip = el?.querySelector('[aria-pressed="true"]');
        if (el && chip) {
            el.scrollLeft = Math.max(0, chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2);
        }
    }, []);

    function scrollByPage(direction) {
        const el = scrollerRef.current;
        if (el) el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: "smooth" });
    }

    const chip = (value, label) => (
        <button
            key={value || "all"}
            type="button"
            className={`category-chip${selected === value ? " active" : ""}`}
            aria-pressed={selected === value}
            onClick={() => onSelect(value)}
        >
            {label}
        </button>
    );

    return (
        <div className="category-bar" role="group" aria-label="Filter posts by category">
            {canScrollLeft && (
                <button type="button" className="category-arrow category-arrow-left" onClick={() => scrollByPage(-1)} aria-label="Scroll categories left">
                    <Icon name="back" />
                </button>
            )}

            <div className="category-scroller" ref={scrollerRef} onScroll={updateArrows}>
                {chip("", "All")}
                {categories.map((name) => chip(name, name))}
            </div>

            {canScrollRight && (
                <button type="button" className="category-arrow category-arrow-right" onClick={() => scrollByPage(1)} aria-label="Scroll categories right">
                    <Icon name="next" />
                </button>
            )}
        </div>
    );
}