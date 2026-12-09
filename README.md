# Мојот Цвет (Mojot Cvet) — Plant Care App & Vision AI Proxy

**Tech stack:** React, TypeScript, Tailwind CSS, Vite, Capacitor, IndexedDB, Cloudflare Workers

Local-first mobile web and Android application for houseplant care schedules, paired with a
serverless Cloudflare Worker proxy for AI plant identification and diagnostics.

## Architecture

- **`app/`** — React + TypeScript + Tailwind CSS frontend packaged for Android via
  Capacitor. Plant profiles and care schedules live in `IndexedDB` (`idb-keyval`) with
  opt-in local notifications. No login, no account, no server-side user data.
- **`worker/`** — Cloudflare Worker (`wrangler`) that proxies vision and text requests to
  Google Gemini or Groq, keeping the provider API key server-side and requiring a shared
  `X-App-Token` on every request.

See [`app/README.md`](app/README.md) and [`worker/README.md`](worker/README.md) for local
setup and deployment instructions.

## Data flow

```
  phone / browser
  ┌──────────────────────────────────────────────────────────┐
  │ React UI  (Today · My plants · Add)                      │
  │   │                                                      │
  │   ├─► intervals.ts ──► next water / mist / feed dates    │
  │   ├─► notifications.ts ──► local reminders (opt-in)     │
  │   └─► db.ts ──► idb-keyval ──► IndexedDB (plants+photos)│
  └───────────────┬──────────────────────────────────────────┘
                  │  JSON backup / restore (file download)
                  │
                  │  POST + X-App-Token  (only for AI features)
                  ▼
  ┌──────────────────────────────────────────────────────────┐
  │ Cloudflare Worker  worker/src/index.ts                   │
  │   authorize() ──► size + field limits ──► createPlantAi()│
  │        │                                                 │
  │        ├─ key not gsk_/sk- ──► Gemini  (model fallback)  │
  │        └─ key gsk_ ─────────► Groq    (GET /models rank) │
  │                                                          │
  │   extractJsonObject() ──► normalize*() ──► JSON         │
  └──────────────────────────────────────────────────────────┘
```

The app works with no network at all; the Worker is reached only when the user taps
"identify by photo" or "diagnose".

## What the app does

- Daily task list ("Денес"): which plants need watering, misting, fertilising or rotating
  today.
- Per-plant care schedules, with a winter mode that lengthens watering intervals.
- Optional photo identification and problem diagnosis (plant name, care profile, likely
  causes) in Macedonian, powered by a vision model behind the Worker.
- Everything is stored on the device; opt-in local reminders; JSON backup and restore.

## Quick start

```bash
cd app
npm install
npm run dev        # runs fully offline, loads two demo plants
```

The Worker is only needed for photo identification; see [`worker/README.md`](worker/README.md).

## Known limitations

- **The app token is not authentication.** It is built into the app and can be extracted
  from the APK, and the Worker answers with `Access-Control-Allow-Origin: *`.
- **The Worker has no rate limit**, so a leaked token translates directly into model spend.
- **Only Gemini and Groq are supported.** The Worker has no configurable base URL; see the
  provider table in [`worker/README.md`](worker/README.md).
- The app is shown as „Растение“ on the device; "Mojot Cvet" is the project name.
- The user interface is in Macedonian only.
- No automated tests; `npm run typecheck` in `worker/` is the only automated check.
