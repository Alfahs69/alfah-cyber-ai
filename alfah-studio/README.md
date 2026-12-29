# Al’Fah Cyber AI · Voice Studio

A responsive React, TypeScript and Tailwind CSS workspace for Hausa video dubbing, powered by the ElevenLabs Dubbing Projects API.

## Architecture

- `src/` — the Vite + React frontend.
- `api/` — Vercel Functions (Web `Request`/`Response` handlers). Vercel deploys every file in `api/` as a serverless function, so `/api/jobs` and `/api/upload` exist in production. Files under `api/_lib/` are shared helpers and are not routes.
  - `POST /api/upload` — issues a short-lived Vercel Blob client-upload token (video only, max 100 MB). The browser uploads the file directly to Blob, bypassing the 4.5 MB function request-body limit.
  - `POST /api/jobs` — starts a Hausa (`ha`) dubbing project from `{ "url": "https://..." }` or `{ "pathname": "uploads/...", "name": "..." }`. The uploaded blob is deleted after ElevenLabs receives it.
  - `GET /api/jobs` / `GET /api/jobs?id=...` — lists projects or returns one project's status and output links (dubbed audio + subtitles).
  - Any other `/api/*` path returns a JSON 404 instead of an HTML page.
- Every API response, including errors, is JSON. The frontend (`src/api.ts`) reads the response as text first and never assumes it is JSON.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables (Production, Preview and Development). Never put them in frontend code or commit them.

| Name | Purpose |
| --- | --- |
| `ELEVENLABS_API_KEY` | Server-only ElevenLabs key with dubbing access. |
| `BLOB_READ_WRITE_TOKEN` | Added automatically when a Vercel Blob store (private) is connected to the project. |

Redeploy after adding or changing variables.

## Run locally

Install Node.js 20 or later, then run `npm install` and `npm run dev`. The Vite dev server runs the same `api/` handlers through a small adapter in `vite.config.js`, loading variables from `.env.development.local` (pull them with `vercel env pull .env.development.local`).

## Limitations

There are no user accounts yet: anyone who can open the site can list projects and start paid dubbing jobs. Add authentication and per-account authorization before sharing the site publicly. Free and Premium screens are interface previews; billing is not connected.
