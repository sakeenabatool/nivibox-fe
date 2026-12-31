import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { hasGptToken, loadMentionables, splitMentions } from "../utils/mentions";

/**
 * A textarea with @mentions (Assignment 6). Typing "@" opens a menu with GPT
 * (labelled AI). Arrow keys move, Enter/Tab or a click picks, Escape closes.
 * Picking inserts "@GPT " at the caret, keeps the caret after it, and makes
 * the mention SELECTED: `selected` holds { userId, name, type } and the token
 * is drawn as a chip. Only a selected mention is sent to the server; typing
 * the letters "@GPT" by hand stays plain text.
 *
 * Props: value / onChange(text), selected / onSelectedChange(mention | null),
 * blockedReason (string: GPT may not be mentioned here, e.g. a private post
 * without the owner's opt-in), plus any textarea props.
 */
export default function MentionTextarea({ value, onChange, selected, onSelectedChange, blockedReason, ...textareaProps }) {
    const textareaRef = useRef(null);
    const backdropRef = useRef(null);
    const pendingCaret = useRef(null);           // where the caret goes after a pick
    const [options, setOptions] = useState([]);
    const [menu, setMenu] = useState(null);      // { start, query } while "@..." is being typed
    const [active, setActive] = useState(0);
    const listId = useId();

    useEffect(() => {
        let live = true;
        loadMentionables().then((list) => { if (live) setOptions(list); });
        return () => { live = false; };
    }, []);

    // Place the caret as soon as the picked text is in the textarea. Waiting for
    // an animation frame let a fast next keystroke land in the wrong place.
    useLayoutEffect(() => {
        if (pendingCaret.current === null) return;
        const caret = pendingCaret.current;
        pendingCaret.current = null;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(caret, caret);
    });

    const matches = menu ? options.filter((o) => o.name.toLowerCase().startsWith(menu.query.toLowerCase())) : [];
    const open = matches.length > 0;

    function updateMenu(text, caret) {
        const match = /(^|[\s(])@(\w{0,20})$/.exec(text.slice(0, caret));
        if (match && options.length > 0) {
            setMenu({ start: caret - match[2].length - 1, query: match[2] });
            setActive(0);
        } else {
            setMenu(null);
        }
    }

    function handleChange(event) {
        const text = event.target.value;
        onChange(text);
        // Deleting the token un-selects the mention.
        if (selected && !hasGptToken(text)) onSelectedChange(null);
        updateMenu(text, event.target.selectionStart);
    }

    function pick(option) {
        if (!menu || blockedReason) return;
        const el = textareaRef.current;
        const token = `@${option.name} `;
        const next = value.slice(0, menu.start) + token + value.slice(el.selectionStart);
        pendingCaret.current = menu.start + token.length;

        onChange(next);
        onSelectedChange({ userId: option.id, name: option.name, type: option.type });
        setMenu(null);
    }

    function handleKeyDown(event) {
        if (!open) return;
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => (i + 1) % matches.length);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => (i - 1 + matches.length) % matches.length);
        } else if (event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            pick(matches[active]);
        } else if (event.key === "Escape") {
            event.preventDefault();
            setMenu(null);
        }
    }

    function handleCaretMove(event) {
        if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || event.type === "click") {
            updateMenu(event.target.value, event.target.selectionStart);
        }
    }

    function syncScroll() {
        if (backdropRef.current) backdropRef.current.scrollTop = textareaRef.current.scrollTop;
    }

    // The backdrop mirrors the text exactly; only a SELECTED @GPT is highlighted.
    const parts = selected ? splitMentions(value) : [value];

    return (
        <div className="mention-field">
            <div className={`mention-editor${selected ? " has-mention" : ""}`}>
                <div className="mention-backdrop" ref={backdropRef} aria-hidden="true">
                    {parts.map((part, i) => (typeof part === "string"
                        ? <span key={i}>{part}</span>
                        : <mark key={i} className="mention-mark">{part.mention}</mark>))}
                    {"\n"}
                </div>
                <textarea
                    {...textareaProps}
                    ref={textareaRef}
                    value={value}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    onKeyUp={handleCaretMove}
                    onClick={handleCaretMove}
                    onScroll={syncScroll}
                    onBlur={() => setMenu(null)}
                    aria-autocomplete="list"
                    aria-expanded={open}
                    aria-controls={open ? listId : undefined}
                    aria-activedescendant={open ? `${listId}-${active}` : undefined}
                />
            </div>

            {open && (
                <ul className="mention-menu" role="listbox" id={listId} aria-label="Mention">
                    {matches.map((option, i) => (
                        <li
                            key={option.id}
                            id={`${listId}-${i}`}
                            role="option"
                            aria-selected={i === active}
                            aria-disabled={Boolean(blockedReason)}
                            className={`mention-option${i === active ? " active" : ""}${blockedReason ? " disabled" : ""}`}
                            // mousedown + preventDefault: pick before the textarea loses focus.
                            onMouseDown={(e) => { e.preventDefault(); pick(option); }}
                            onMouseEnter={() => setActive(i)}
                        >
                            <span className="mention-option-name">@{option.name}</span>
                            <span className="tag tag-ai">AI</span>
                            <span className="mention-option-hint">
                                {blockedReason || "Ask GPT: it replies in this thread"}
                            </span>
                        </li>
                    ))}
                </ul>
            )}

            {selected && (
                <div className="mention-selected">
                    <span className="mention-chip">
                        @{selected.name}<span className="tag tag-ai">AI</span>
                        <button type="button" className="chip-remove" onClick={() => onSelectedChange(null)} aria-label={`Remove the ${selected.name} mention`}>
                            ×
                        </button>
                    </span>
                    <p className="gpt-disclosure">
                        GPT is an AI. When you post this, your text and a short excerpt of the thread are sent to
                        OpenAI so GPT can reply here. Do not include anything you would not share.
                    </p>
                    {blockedReason && <p className="field-error" role="alert">{blockedReason}</p>}
                </div>
            )}
        </div>
    );
}
