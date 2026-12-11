# Frontend and backend integration

The UI is served from `public/`. Its shared API client is `public/js/api.js`; page scripts call `FG.backend.*` and never access Supabase directly. Next.js route handlers in `src/app/api/` own database access.

## Local development

Run Next.js with `npm run dev` and open `http://localhost:3000`. The frontend detects its HTTP origin and sends requests to that same origin, so authentication cookies and `/api/*` requests stay together. Apply all SQL files in `supabase/migrations/` before registering or saving data.

Use `?mock=1` to switch the browser to its local demo engine. The `Demo` and `Guest` accounts are intentionally browser-only; a registered account uses the auth and profile endpoints.

To use a separate backend, pass its base URL and an existing database user ID:

```text
/index.html?api=http://localhost:3001&userId=123
```

The API routes accept the `userId` query/body value only when the backend runs in development (`next dev`). A production build (`next build` + `next start`, Vercel) ignores it and requires the login cookie, so nobody can read or change another user's data by guessing an ID. Cookie-based login works best when the frontend and backend share an origin. For separate ports, use the included proxy:

```powershell
$env:BACKEND_URL = 'http://localhost:3001'
node mock-server/server.mjs
```

Then open `http://localhost:3000`. The proxy forwards requests and auth cookies to the Next.js server.

## Connected routes

| Purpose | API |
| --- | --- |
| Register / login / logout | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout` |
| Read or update signed-in account/profile | `GET` / `PATCH /api/auth/me` |
| Dashboard and financial forecast | `GET /api/dashboard?userId=...` |
| OCR for BNPL, expenses, and income | `POST /api/ocr/extract` |
| Analyze / confirm BNPL decision | `POST /api/bnpl/analyze`, `POST /api/bnpl/confirm` |
| Save expense / income | `POST /api/transactions/expense`, `POST /api/transactions/income` |
| Create / remove / close a saving jar | `POST /api/goals`, `DELETE /api/goals?goalId=...`, `PATCH /api/goals?goalId=...` |
| Deposit to a backend saving jar | `POST /api/goals/deposit` |

Profile setup stores the recurring income and fixed-expense schedules, monthly living-spend estimate, and safety buffer. Transactions, debt decisions, and saving-jar creation/deposits use their route handlers for registered accounts. Demo/Guest data remains in browser storage.

## Notes

- `src/lib/finguard/` is the canonical TypeScript implementation of the backend financial engine. `public/js/engine.js` is the browser-side mock copy.
- `docs/reference/` contains the original integration contract and backend implementation notes for reference; route handlers in `src/app/api/` are the running implementation.
- Use `node mock-server/test-contract.mjs` only against a disposable user/database: it writes sample BNPL and transaction records.
