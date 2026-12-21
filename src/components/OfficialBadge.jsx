import Icon from "./Icon";

/**
 * The purchased NiviBox "official" profile badge (Assignment 8).
 * It is an app feature someone paid for in the Stripe SANDBOX: it does NOT
 * mean the person's identity was checked, and the label says so.
 */
export default function OfficialBadge() {
    return (
        <span
            className="tag tag-badge"
            title="Purchased NiviBox app badge (sandbox). Not identity verification."
        >
            <Icon name="badge" size={14} />Official badge
            <span className="tag-badge-note">· purchased app badge</span>
        </span>
    );
}
