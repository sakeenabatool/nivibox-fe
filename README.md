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

## Tests and pull-request checks (Assignment 9)

Requires **Node 22 LTS (22.22 or later) or Node 24 (24.15 or later)**: Vite 8,
Vitest 5 and jsdom 31 need it. CI uses Node 22.

```
npm ci
npm run lint
npm test          # Vitest + React Testing Library + jsdom, single run
npm run test:watch
npm run build
```

- Tests live next to the code (`src/**/*.test.jsx`); shared setup is in
  `src/test/setup.js`.
- Every test mocks the API modules at the boundary (`vi.mock('../api')`), so no
  request reaches the backend, OpenAI, Brevo or Stripe. Sentry is mocked for
  all tests and `VITE_SENTRY_DSN` is blanked, whatever `.env.local` holds.
- Covered: `PostForm` (exact submit arguments, reset, error alert, private
  @GPT consent), `MentionTextarea` (open, keyboard pick, plain "@GPT", Escape,
  blocked option), `RouteGuards` (loader, guest redirect, user vs admin),
  `AuthProvider` (session restore, 401 = guest, login/logout, nothing in
  storage, 401 handler only for protected calls) and the Stripe badge UI
  (pending is never shown as a badge; only the server's active badge is).

### Branches and pull requests

- `main`: reviewed releases. `development`: integration branch.
- Start each task from the latest `development`:

  ```
  git switch development
  git pull origin development
  git switch -c feature/short-description
  ```

- Open a PR `feature/* -> development`. The **frontend-checks** job
  (`.github/workflows/ci.yml`: lint, test, build) must be green and one
  reviewer must approve before merging. Releases go through a second PR
  `development -> main` with the same checks.
- GitHub Actions only runs checks; nothing is deployed. The app runs on
  localhost.
