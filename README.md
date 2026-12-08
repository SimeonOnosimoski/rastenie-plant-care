# Мојот Цвет (Mojot Cvet) — Plant Care App & Vision AI Proxy

Offline-first mobile web and Android application for houseplant care schedules, paired with a serverless Cloudflare Worker proxy for AI plant identification and diagnostics.

## Architecture

- **`app/`** — React + TypeScript + Tailwind CSS frontend packaged for Android via Capacitor. Stores plant profiles and care schedules locally in `IndexedDB` (`idb-keyval`) with opt-in local notifications.
- **`worker/`** — Cloudflare Worker (`wrangler`) acting as a secure API proxy to OpenAI-compatible vision models (Groq / OpenRouter), keeping provider API keys server-side and authenticating requests via `X-App-Token`.

See [`app/README.md`](app/README.md) and [`worker/README.md`](worker/README.md) for local setup and deployment instructions.

## What the app does

- Daily task list ("Денес"): which plants need watering, misting, fertilising or rotating today.
- Per-plant care schedules, with a winter mode that lengthens watering intervals.
- Optional photo identification and problem diagnosis (plant name, care profile, likely causes) in Macedonian,
  powered by a vision model behind the Worker.
- Everything is stored on the device; opt-in local reminders; JSON backup and restore.

## Quick start

```bash
cd app
npm install
npm run dev        # runs fully offline, loads two demo plants
```

The Worker is only needed for photo identification; see [`worker/README.md`](worker/README.md).
