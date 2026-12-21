# Nivibox frontend

React 19 + Vite client for the Nivibox social app.

```
npm install
cp .env.example .env.local   # then fill in your own values (never commit it)
npm run dev                  # http://localhost:5173 (the backend's CLIENT_ORIGIN)
npm run lint
npm run build
```

`VITE_API_URL` points at the API (default `http://localhost:5000/api`).

Sentry (Assignment 7) is set with `VITE_SENTRY_DSN` and the other `VITE_SENTRY_*`
variables in `.env.example`. With no DSN it is off. Setup, privacy rules,
source-map upload and the demo steps are documented in the backend repository:
`docs/SENTRY.md`.

Stripe SANDBOX badge payments (Assignment 8) need **no frontend variable**:
there is no Stripe key in the frontend at all. The profile page shows the
server's price and a "Buy official badge (sandbox)" button that redirects to
Stripe-hosted Checkout; `/payments/result` only shows the state the server
reports (the badge is granted by Stripe's webhook on the backend); admins get
`/admin/payments`. Setup, API contract and the test plan are in the backend
repository: `docs/STRIPE_PAYMENTS.md`.
