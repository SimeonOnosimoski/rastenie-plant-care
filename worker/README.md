# Мојот Цвет — Vision Proxy Worker

Lightweight Cloudflare Worker that proxies plant photo requests from the
"Мојот Цвет" app to a vision model. It uses the **Google Gemini API** when
`VISION_API_KEY` is a Gemini key (`AIza...`), trying a list of models in turn
if one is out of daily quota or unavailable, and falls back to an
**OpenAI-compatible Chat Completions** endpoint (Groq, OpenRouter, ...) for
other keys.
The provider API key never leaves the Worker; the app authenticates with a
shared secret sent in the `X-App-Token` header.

## Configuration

| Binding | Type | Default | Purpose |
| --- | --- | --- | --- |
| `VISION_API_URL` | var | Gemini root in `wrangler.toml` | Only a hint: ignored for Gemini keys, which always call Google directly |
| `VISION_MODEL` | var | `meta-llama/llama-4-scout-17b-16e-instruct` | Vision model for the Groq / OpenAI-compatible fallback (and an optional Gemini model override) |
| `VISION_API_KEY` | secret | — | Gemini key (`AIza...`) or Groq / OpenRouter key |
| `APP_CLIENT_SECRET` | secret | — | Shared secret the Android app sends as `X-App-Token` |

## Endpoints

All endpoints require `POST` and a matching `X-App-Token` header
(otherwise `401`). CORS is enabled for all responses.

### `POST /identify`

```json
{ "imageBase64": "<base64 image>", "mimeType": "image/jpeg" }
```

Returns `{ "candidates": [ ... ] }`: the top 3 plant guesses sorted by confidence, each with
`commonNameMk`, `latinName`, `confidence`, `visualCluesMk` and `shortSummaryMk`.
The care profile is requested separately from `/care-guide`.

### `POST /care-guide`

```json
{ "commonNameMk": "Монстера", "latinName": "Monstera deliciosa", "userNotes": "" }
```

Only `commonNameMk` is required. Returns the care profile in Macedonian: `shortSummaryMk`,
`schedules`, `quickBadgesMk` and `careGuideMk`.

### `POST /diagnose`

```json
{ "imageBase64": "<base64 image>", "mimeType": "image/jpeg", "plantNameMk": "Монстера", "symptomsMk": ["Жолти листови", "Дамки на листовите"] }
```

`symptomsMk` is an optional list of symptoms picked in the app. It is added to the prompt
to narrow down the diagnosis.

Returns `{ "causes": [ ... ] }` — top 3 problem causes ranked by likelihood,
in natural Macedonian.

## Setup

```bash
cd worker
npx wrangler login
```

## Set secrets

```bash
npx wrangler secret put VISION_API_KEY
# paste your Groq / OpenRouter / other provider API key, then Enter

npx wrangler secret put APP_CLIENT_SECRET
# paste the shared secret that the Android app sends as X-App-Token, then Enter
```

For a non-Gemini provider, the endpoint and model can be changed in
`wrangler.toml` (`[vars]`), e.g. for OpenRouter:

```toml
VISION_API_URL = "https://openrouter.ai/api/v1/chat/completions"
VISION_MODEL = "meta-llama/llama-4-scout"
```

## Run and test locally

Create a `.dev.vars` file in `worker/` (never commit it — it is gitignored):

```
VISION_API_KEY=your_gemini_or_groq_key_here
APP_CLIENT_SECRET=choose-a-shared-secret
```

Then start the dev server:

```bash
npx wrangler dev
```

Test with curl (in a second terminal):

```bash
curl -X POST http://127.0.0.1:8787/identify \
  -H "Content-Type: application/json" \
  -H "X-App-Token: choose-a-shared-secret" \
  -d '{"imageBase64":"<base64>","mimeType":"image/jpeg"}'
```

## Deploy

```bash
npx wrangler deploy
```

The deployed URL is printed at the end; point the app's `VITE_API_URL` at
`https://rastenie-gemini-proxy.<your-subdomain>.workers.dev` (the Worker keeps its
original name, `rastenie-gemini-proxy`, so that the deployed URL does not change).
