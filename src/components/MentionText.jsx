import { mentionsAi, splitMentions } from "../utils/mentions";

/**
 * Text with its @GPT mention drawn as a chip, only when the saved item really
 * mentions GPT (`mentions` from the API). Plain "@GPT" typed by hand stays text.
 */
export default function MentionText({ text, mentions, className }) {
    if (!mentionsAi(mentions)) return <p className={className}>{text}</p>;
    return (
        <p className={className}>
            {splitMentions(text).map((part, i) => (typeof part === "string"
                ? part
                : <span key={i} className="mention-inline" title="GPT (AI) was mentioned">{part.mention}</span>))}
        </p>
    );
}
