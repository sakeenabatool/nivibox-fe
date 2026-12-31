/**
 * API functions, one per backend endpoint (see API_CONTRACT.md).
 * Each returns the `data` (and `meta` for lists) from the response envelope
 * { success: true, data, meta? } so components never parse envelopes.
 */
import client, { API_BASE_URL } from "./client";

const unwrap = (response) => response.data.data;
const unwrapList = (response) => ({ items: response.data.data, meta: response.data.meta });

// ---------------------------------------------------------------- auth
export const authApi = {
    register: (name, email, password) =>
        client.post("/auth/register", { name, email, password }).then(unwrap),          // { user, expiresAt }
    login: (email, password) =>
        client.post("/auth/login", { email, password }).then(unwrap),                   // { user, expiresAt }
    logout: () => client.post("/auth/logout").then(unwrap),                             // { message }
    me: () => client.get("/auth/me").then(unwrap)                                       // { user }
};

// ---------------------------------------------------------------- users
export const usersApi = {
    list: ({ search, limit = 20, offset = 0 } = {}) =>
        client.get("/users", { params: { search: search || undefined, limit, offset } }).then(unwrapList),
    get: (id) => client.get(`/users/${id}`).then(unwrap),                               // { user }
    posts: (id, { limit = 20, offset = 0 } = {}) =>
        client.get(`/users/${id}/posts`, { params: { limit, offset } }).then(unwrapList),
    // Own account only: the backend always uses the session user, never an id.
    updateName: (name) => client.patch("/users/me", { name }).then(unwrap),            // { user }
    uploadPhoto: (file) => {
        const form = new FormData();
        form.append("photo", file);
        // Overrides the JSON default so Axios sends multipart; the browser adds the boundary.
        return client.put("/users/me/photo", form, { headers: { "Content-Type": "multipart/form-data" } })
            .then(unwrap);                                                              // { user }
    }
};

// ---------------------------------------------------------------- posts
export const postsApi = {
    list: ({ limit = 20, offset = 0,category } = {}) =>
        client.get("/posts", { params: { limit, offset,category:category||undefined } }).then(unwrapList),
    get: (id) => client.get(`/posts/${id}`).then(unwrap),                               // { post }
    // category and visibility ("public" | "private") are optional: omitted →
    // "General"/"public" on create, unchanged on update.
    // Both return { post, moderation } (moderation: see API_CONTRACT.md §4.3).
    // extra.mentions: [{ userId }] chosen in the editor (only a SELECTED @GPT
    // counts); extra.gptConsent: the owner allows GPT to read a private post.
    create: (title, body, category, visibility, { mentions, gptConsent } = {}) =>
        client.post("/posts", {
            title, body, category: category || undefined, visibility: visibility || undefined, mentions, gptConsent
        }).then(unwrap),
    update: (id, title, body, category, visibility, { mentions, gptConsent } = {}) =>
        client.put(`/posts/${id}`, {
            title, body, category: category || undefined, visibility: visibility || undefined, mentions, gptConsent
        }).then(unwrap),
    remove: (id) => client.delete(`/posts/${id}`).then(unwrap),                          // { id, deleted }
    like: (id) => client.put(`/posts/${id}/like`).then(unwrap),                         // { postId, likeCount, likedByMe }
    unlike: (id) => client.delete(`/posts/${id}/like`).then(unwrap),                    // { postId, likeCount, likedByMe }
    share: (id, userId) => client.post(`/posts/${id}/shares`, { userId }).then(unwrap), // { share, shareCount }
    // Author only. Save the accepted (possibly edited) summary; sourceHash from the
    // draft makes the server refuse (409 CONTENT_CHANGED) if the post changed since.
    saveSummary: (id, summary, sourceHash) =>
        client.put(`/posts/${id}/summary`, { summary, sourceHash }).then(unwrap),               // { post }
    clearSummary: (id) => client.delete(`/posts/${id}/summary`).then(unwrap)                    // { post }
};
// ---------------------------------------------------------------- categories
export const categoriesApi = {
    list: () => client.get("/categories").then(unwrap)                                  // { categories }
};
// ---------------------------------------------------------------- comments & replies
export const commentsApi = {
    listForPost: (postId, { limit = 20, offset = 0 } = {}) =>
        client.get(`/posts/${postId}/comments`, { params: { limit, offset } }).then(unwrapList),
    create: (postId, body, mentions) => client.post(`/posts/${postId}/comments`, { body, mentions }).then(unwrap), // { comment }
    listReplies: (commentId, { limit = 50, offset = 0 } = {}) =>
        client.get(`/comments/${commentId}/replies`, { params: { limit, offset } }).then(unwrapList),
    reply: (commentId, postId, body, mentions) =>
        client.post(`/comments/${commentId}/replies`, { body, postId, mentions }).then(unwrap),    // { comment }
    update: (id, body, mentions) => client.put(`/comments/${id}`, { body, mentions }).then(unwrap), // { comment }
    remove: (id) => client.delete(`/comments/${id}`).then(unwrap)                         // { id, deleted, deletedReplies }
};

// ---------------------------------------------------------------- chats
export const chatsApi = {
    start: (userId) => client.post("/chats", { userId }).then(unwrap),                   // { chat }
    list: ({ limit = 50, offset = 0 } = {}) =>
        client.get("/chats", { params: { limit, offset } }).then(unwrapList),
    messages: (chatId, { limit = 50, offset = 0 } = {}) =>
        client.get(`/chats/${chatId}/messages`, { params: { limit, offset } }).then(unwrapList),
    send: (chatId, body) => client.post(`/chats/${chatId}/messages`, { body }).then(unwrap) // { message }
};

// ---------------------------------------------------------------- dashboard
export const dashboardApi = {
    // Always the signed-in user's own dashboard; period is 7 or 30 (days).
    get: (period = 7) => client.get("/dashboard", { params: { period } }).then(unwrap)  // see docs/DASHBOARD_API.md
};

// ---------------------------------------------------------------- audit
export const auditApi = {
    // Change history of one record (newest first). Non-admins may only view records they own.
    history: (table, recordId, { limit = 20, offset = 0 } = {}) =>
        client.get(`/audit/${table}/${encodeURIComponent(recordId)}`, { params: { limit, offset } }).then(unwrapList)
};

// ---------------------------------------------------------------- AI (read only: nothing is saved)
export const aiApi = {
    // { suggestions: [{ categoryId, reason }] } (at most 3; categoryId is a category name).
    // Private text needs confirmPrivateSend: true. `signal` (AbortController) cancels the request.
    suggestCategories: ({ postText, visibility, postId, confirmPrivateSend }, { signal } = {}) =>
        client.post("/ai/category-suggestions",
            { postText, visibility, postId, confirmPrivateSend: confirmPrivateSend || undefined },
            { signal }).then(unwrap),
    // Author only. { draft: { summary, sourceHash, generatedAt } }; nothing is saved.
    suggestSummary: (postId, { confirmPrivateSend } = {}, { signal } = {}) =>
        client.post(`/ai/posts/${postId}/summary-suggestion`, { confirmPrivateSend: confirmPrivateSend || undefined }, { signal })
            .then(unwrap)
};

// ---------------------------------------------------------------- GPT mentions (Assignment 6)
export const mentionsApi = {
    // [{ id, name: "GPT", type: "ai" }]: accounts that can be @mentioned.
    search: (query = "") => client.get("/mentionables", { params: { query } }).then(unwrap)
};

export const aiJobsApi = {
    // GPT jobs of a post and its comments: [{ id, sourceType, sourceId, status, responseCommentId, error, canRetry }]
    listForPost: (postId) => client.get("/ai-mention-jobs", { params: { postId } }).then(unwrap),     // { jobs }
    get: (id) => client.get(`/ai-mention-jobs/${id}`).then(unwrap),                                   // { job }
    retry: (id) => client.post(`/ai-mention-jobs/${id}/retry`).then(unwrap)                           // { job }
};

// ---------------------------------------------------------------- admin (role checked by the server on every call)
export const adminApi = {
    // Pending posts and comments, oldest first. type: "post" | "comment" | undefined (both).
    queue: ({ type, limit = 20, offset = 0 } = {}) =>
        client.get("/admin/moderation/queue", { params: { type: type || undefined, limit, offset } }).then(unwrapList),
    // decision: "approved" | "rejected"; reason required to reject. contentHash
    // (from the queue item) makes the server refuse if the author edited it since.
    decide: (type, id, { decision, reason, contentHash }) =>
        client.post(`/admin/moderation/${type}/${id}/decision`, { decision, reason: reason || undefined, contentHash })
            .then(unwrap),                                                               // { decision }
    // Sandbox payments. status: pending|paid|failed|expired|partially_refunded|refunded;
    // from/to: "YYYY-MM-DD" (inclusive). meta: { total, limit, offset, filters, summary }.
    payments: ({ status, from, to, limit = 20, offset = 0 } = {}) =>
        client.get("/admin/payments", {
            params: { status: status || undefined, from: from || undefined, to: to || undefined, limit, offset }
        }).then(unwrapList),
    payment: (id) => client.get(`/admin/payments/${id}`).then(unwrap)                 // { payment } with events
};

// ---------------------------------------------------------------- payments (Stripe SANDBOX, Assignment 8)
export const paymentsApi = {
    // { offer: { productCode, name, description, amountMinor, currency, sandbox, enabled },
    //   badge: { type, active, grantedAt, revokedAt, transactionId }, transactions: [...] } + meta
    me: ({ limit = 10, offset = 0 } = {}) =>
        client.get("/payments/me", { params: { limit, offset } }).then((r) => ({ ...r.data.data, meta: r.data.meta })),
    // Sends NO amount, currency or user: the server sets the price and uses the session user.
    // { transaction, checkoutUrl, reused }
    startBadgeCheckout: () => client.post("/payments/badge/checkout", {}).then(unwrap)
};

// ---------------------------------------------------------------- agent connections (Assignment 10)
export const integrationsApi = {
    // { connections: [{ provider, status, connectionId, connectedAt, lastUsedAt, expiresAt }], setup } (never a credential)
    list: () => client.get("/integrations").then(unwrap),
    // { provider, code, expiresAt }: shown once and kept only in memory.
    createPairingCode: (provider) => client.post("/integrations/pairing-codes", { provider }).then(unwrap),
    disconnect: (connectionId) => client.delete(`/integrations/${connectionId}`).then(unwrap),
    claudePackageUrl: `${API_BASE_URL}/integrations/claude-package`,
    getDeleteApproval: (id) => client.get(`/integrations/delete-approvals/${id}`).then(unwrap),          // { approval }
    approveDelete: (id) => client.post(`/integrations/delete-approvals/${id}/approve`).then(unwrap),     // { approval }
    declineDelete: (id) => client.delete(`/integrations/delete-approvals/${id}`).then(unwrap)
};

// ---------------------------------------------------------------- blocks
export const blocksApi = {
    block: (userId) => client.post(`/blocks/${userId}`).then(unwrap),                    // { block }
    unblock: (userId) => client.delete(`/blocks/${userId}`).then(unwrap),                // { userId, unblocked }
    list: ({ limit = 50, offset = 0 } = {}) =>
        client.get("/blocks", { params: { limit, offset } }).then(unwrapList)
};
