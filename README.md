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
