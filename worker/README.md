# Мојот Цвет — Vision Proxy Worker

Cloudflare Worker that proxies plant photo requests from the "Мојот Цвет" app to a
vision model. It picks a provider from the shape of `VISION_API_KEY` and tries a list of
models in turn when one is out of daily quota or unavailable.

The provider API key never leaves the Worker. The app authenticates with a shared secret
in the `X-App-Token` header.

## Provider selection

The provider is chosen by **exclusion**, not by an `AIza` prefix:

| Key prefix | Provider | Endpoint |
| --- | --- | --- |
| `gsk_` | Groq | `https://api.groq.com/openai/v1` (hardcoded) |
| `sk-` | Groq | same hardcoded Groq root — see the caveat below |
| anything else | Google Gemini | `https://generativelanguage.googleapis.com/v1beta` |

Current Google AI Studio keys are 53 characters and do not start with `AIza`, so a prefix
test would misroute them. Anything that is not a known non-Google prefix is therefore
treated as a Gemini key.

**OpenRouter is not supported.** `sk-` keys are sent to Groq's hardcoded root, so an
OpenRouter key (`sk-or-...`) will be rejected there with a 401. There is no configurable
base URL: an earlier `VISION_API_URL` binding was declared but never read, so setting it
had no effect, and it has been removed. To add another OpenAI-compatible host, change
`GROQ_API_ROOT` in `src/index.ts` — that is the only place the URL appears.

On the Groq path the worker calls `GET /models` first and ranks whatever is active, rather
than hardcoding model names, because Groq decommissions models without notice. Vision
candidates are filtered by `vision|llama-4|qwen|pixtral|llava` and ordered by preference;
text candidates exclude `whisper|tts|playai|guard|embed|distil`. A model that returns 404
or `model_not_found` mid-list is skipped and the next candidate is tried.

## Configuration

| Binding | Type | Default | Purpose |
| --- | --- | --- | --- |
| `VISION_MODEL` | var | `meta-llama/llama-4-scout-17b-16e-instruct` | Tried first on the Groq path; also overrides the Gemini model list when it contains `gemini` |
| `VISION_API_KEY` | secret | — | Gemini key, or a Groq `gsk_` key |
| `APP_CLIENT_SECRET` | secret | — | Shared secret the Android app sends as `X-App-Token` |

Secrets are set with `npx wrangler secret put <NAME>`; they are not in `wrangler.toml`.

## Request limits

| Limit | Value | Where |
| --- | --- | --- |
| Body size | 9 MB, rejected on `Content-Length` before buffering | `MAX_BODY_BYTES` |
| Base64 image | 8,000,000 characters (~6 MB) | `MAX_IMAGE_BASE64_LENGTH` |
| `commonNameMk`, `latinName`, `plantNameMk` | 120 characters | `MAX_NAME_LENGTH` |
| `userNotes` | 500 characters | inline in the handler |
| `symptomsMk` | 10 entries × 80 characters | `MAX_SYMPTOMS`, `MAX_SYMPTOM_LENGTH` |

The body limit is checked against the declared `Content-Length` only. A chunked request has
no such header, so the per-field limits are what actually bound the prompt — every string
interpolated into a prompt is truncated, which keeps one request from spending the output
token budget on a repeated field.

## Endpoints

All endpoints require `POST` and a matching `X-App-Token` header (otherwise `401`).
`OPTIONS` is answered with `204`; responses carry `Access-Control-Allow-Origin: *`.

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

The active `wateringDays` is always recomputed server-side from the current UTC month
(winter / summer / midpoint), so the answer does not depend on whether the model knows
today's date.

### `POST /diagnose`

```json
{ "imageBase64": "<base64 image>", "mimeType": "image/jpeg", "plantNameMk": "Монстера", "symptomsMk": ["Жолти листови", "Дамки на листовите"] }
```

Runs two stages: a vision call that identifies the species and describes the visible
condition, then a text call that ranks causes. `symptomsMk` is an optional list of
symptoms picked in the app, added to the second prompt to narrow the diagnosis.

Returns `{ "causes": [ ... ] }` — top 3 problem causes ranked by likelihood,
in natural Macedonian.

## Setup

```bash
cd worker
npm install
npx wrangler login
```

## Set secrets

```bash
npx wrangler secret put VISION_API_KEY
# paste your Gemini key or Groq (gsk_...) key, then Enter

npx wrangler secret put APP_CLIENT_SECRET
# paste the shared secret that the Android app sends as X-App-Token, then Enter
```

Generate the shared secret with `openssl rand -hex 32`.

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

Type-check without deploying:

```bash
npm run typecheck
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

## Limitations

- **The shared token is not authentication.** It ships inside the app bundle and can be
  extracted from the APK, so it only stops casual third-party traffic. Combined with
  `Access-Control-Allow-Origin: *`, any page that has the token can spend the account's
  model quota.
- **No rate limiting.** Every authenticated request reaches the provider. Put Cloudflare
  Rate Limiting or WAF rules in front of the Worker before publishing the app.
- **Model names drift.** The Gemini fallback list is hardcoded
  (`gemini-4-hydrogen`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`); a 404 on all
  three fails the request. The Groq path is more durable because it discovers models at
  call time.
- **No tests.** `npm run typecheck` is the only automated check.
