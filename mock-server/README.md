# Local API simulator

This server serves the static frontend from the repo root and simulates the API routes with the same `FG.backendLocal` logic used by `?mock=1`.

## Run

```powershell
node mock-server/server.mjs
```

Open `http://localhost:3000`. The local Demo account has sample data; new registered users are stored in `mock-server/data.json` (ignored by Git).

To proxy to a running Next.js backend, start Next.js on another port and run:

```powershell
$env:BACKEND_URL = 'http://localhost:3001'
node mock-server/server.mjs
```

The proxy forwards request cookies and `Set-Cookie` responses so auth routes work across the local ports.

The server supports the auth and profile routes used by the frontend plus the seven financial API routes. OCR uses fixture data chosen by the uploaded filename; it does not call Gemini.

The optional contract script writes test records. Use it only with disposable data:

```powershell
$env:API = 'http://localhost:3001'
$env:USER_ID = '123'
node mock-server/test-contract.mjs
```
