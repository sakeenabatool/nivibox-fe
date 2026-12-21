/** Labels for sandbox payment states (user profile, result page, admin portal). */
export const PAYMENT_STATUS_LABELS = {
    pending: "Pending",
    paid: "Paid",
    failed: "Failed",
    expired: "Expired / canceled",
    partially_refunded: "Partially refunded",
    refunded: "Refunded"
};

export const PAYMENT_STATUSES = Object.keys(PAYMENT_STATUS_LABELS);
