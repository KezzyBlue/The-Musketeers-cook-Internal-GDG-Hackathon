# FinGuard

FinGuard is a Next.js application with a static HTML/CSS/JavaScript interface, Next.js API routes, and Supabase persistence.

## Run locally

1. Install dependencies with `npm install`.
2. Add `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`.
3. Apply the migrations in `supabase/migrations` to the Supabase project.
4. Start the app with `npm run dev` and open `http://localhost:3000`.

The root page redirects to the static dashboard at `/index.html`. On the Next.js origin, frontend requests use the local `/api/*` routes automatically. Account registration, login, onboarding profile updates, OCR, BNPL, transactions, deposits, and dashboard data use those routes.

Use `?mock=1` to run the browser-only demo engine. The Demo and Guest accounts remain local to the browser. For a separate backend in development (`next dev`), set `?api=https://<backend>&userId=<database-user-id>` (production ignores `userId` and requires the login cookie); same-origin hosting or the included proxy is required for cookie-based account sessions.

## Project layout

```text
src/
  app/                  Next.js pages and API route handlers
  lib/                  Authentication, Supabase, and financial engine
public/
  *.html                Static frontend pages
  css/                  Frontend styles
  js/                   Frontend behavior and API client
  img/                  Frontend images and icons
mock-server/            Local API simulator and proxy
supabase/migrations/    Database schema changes
docs/                   Integration guide and reference material
```

See [docs/integration-guide.md](docs/integration-guide.md) for API routes, local setup, and mock-server usage.
