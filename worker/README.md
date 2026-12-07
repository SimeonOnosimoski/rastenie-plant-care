# Растение — Vision Proxy Worker

Lightweight Cloudflare Worker that proxies plant photo requests from the
Android app "Растение" to any **OpenAI-compatible Chat Completions** vision
endpoint (Groq free tier by default, OpenRouter, etc.).
The provider API key never leaves the Worker; the app authenticates with a
shared secret sent in the `X-App-Token` header.

## Configuration

| Binding | Type | Default | Purpose |
| --- | --- | --- | --- |
| `VISION_API_URL` | var | `https://api.groq.com/openai/v1/chat/completions` | OpenAI-compatible chat completions endpoint |
| `VISION_MODEL` | var | `meta-llama/llama-4-scout-17b-16e-instruct` | Vision-capable model served by that endpoint |
| `VISION_API_KEY` | secret | — | API key for the provider |
| `APP_CLIENT_SECRET` | secret | — | Shared secret the Android app sends as `X-App-Token` |

## Endpoints

Both endpoints require `POST` and a matching `X-App-Token` header
(otherwise `401`). CORS is enabled for all responses.

### `POST /identify`

```json
{ "imageBase64": "<base64 image>", "mimeType": "image/jpeg" }
```

Returns `{ "candidates": [ ... ] }` — top 3 plant guesses sorted by
confidence descending, each with a rich Macedonian care profile:
`shortSummaryMk`, automatic `schedules` (watering/misting/fertilizing/rotating
days, `mistingDays: null` for plants that hate wet leaves), `quickBadgesMk`
levels, and a detailed `careGuideMk` (watering, light/spot, humidity/leaves,
feeding/soil, pruning, common mistake, toxicity warning or `null`).

### `POST /diagnose`

```json
{ "imageBase64": "<base64 image>", "mimeType": "image/jpeg", "plantNameMk": "Монстера", "symptomsMk": ["Жолти листови", "Дамки на листовите"] }
```

`symptomsMk` е опционална листа на симптоми (1-tap чипови во апликацијата)
што се вградуваат во промптот за постресна дијагноза.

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

The endpoint and model can be changed in `wrangler.toml` (`[vars]`), e.g. for
OpenRouter:

```toml
VISION_API_URL = "https://openrouter.ai/api/v1/chat/completions"
VISION_MODEL = "meta-llama/llama-4-scout"
```

## Run and test locally

Create a `.dev.vars` file in `worker/` (never commit it — it is gitignored):

```
VISION_API_KEY=gsk_your_groq_key_here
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

The deployed URL is printed at the end; point the Android app at
`https://rastenie-gemini-proxy.<your-subdomain>.workers.dev`.
