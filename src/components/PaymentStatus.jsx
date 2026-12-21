import { PAYMENT_STATUS_LABELS } from "../utils/payments";

const TONE = {
    pending: "tag-pending",
    paid: "tag-paid",
    failed: "tag-danger",
    expired: "tag-muted",
    partially_refunded: "tag-pending",
    refunded: "tag-muted"
};

/** A status pill. A pending row with a declined attempt says so (the Checkout page stays open for a retry). */
export function PaymentStatus({ tx }) {
    const declined = tx.status === "pending" && tx.failureCode;
    return (
        <span className={`tag ${declined ? "tag-danger" : TONE[tx.status] || ""}`}>
            {declined ? "Declined (checkout still open)" : PAYMENT_STATUS_LABELS[tx.status] || tx.status}
        </span>
    );
}
