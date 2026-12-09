export interface Env {
  VISION_API_KEY: string;
  VISION_MODEL?: string;
  APP_CLIENT_SECRET: string;
}

const GEMINI_API_ROOT = "https://generativelanguage.googleapis.com/v1beta";
/**
 * Primary: gemini-4-hydrogen; при исцрпена дневна квота (429) или недостапен
 * модел се провача на gemini-3.5-flash-lite, па gemini-3.1-flash-lite.
 * Исто за vision и за текст повици.
 */
const DEFAULT_GEMINI_MODELS = ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

/** Околу 6 MB слика. Апликацијата праќа многу помали (1024px). */
const MAX_IMAGE_BASE64_LENGTH = 8_000_000;

/** Upper bound on a request body, checked before it is buffered and parsed. */
const MAX_BODY_BYTES = 9_000_000;

/**
 * Every string that reaches a prompt is capped here. Without a cap a single
 * request can spend the whole output-token budget on one repeated field, and
 * the text is interpolated into the prompt verbatim.
 */
const MAX_NAME_LENGTH = 120;
const MAX_SYMPTOM_LENGTH = 80;
const MAX_SYMPTOMS = 10;

function cleanBoundedText(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

const GROQ_API_ROOT = "https://api.groq.com/openai/v1";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-App-Token",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

function error(message: string, status: number): Response {
  return json({ error: message }, status);
}

/** Тајните може да дојдат со случаен празен простор — тримирај пред употреба/споредба. */
function trimSecret(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Reject any request that does not carry the shared app secret in X-App-Token. */
function authorize(request: Request, env: Env): Response | null {
  const token = trimSecret(request.headers.get("X-App-Token") ?? undefined);
  if (!token || token !== trimSecret(env.APP_CLIENT_SECRET)) {
    return error("Unauthorized", 401);
  }
  return null;
}

interface ImagePayload {
  imageBase64: string;
  mimeType: string;
}

/** Body can only be read once, so parse and validate in a single pass. */
async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return null;
  }
  if (typeof body !== "object" || body === null) return null;
  return body as Record<string, unknown>;
}

function extractImage(body: Record<string, unknown>): ImagePayload | null {
  const imageBase64 = body.imageBase64;
  const mimeType = body.mimeType;
  if (typeof imageBase64 !== "string" || imageBase64.length === 0) return null;
  if (typeof mimeType !== "string" || !mimeType.startsWith("image/")) return null;
  return { imageBase64, mimeType };
}

/** Отстрани data-URL префикс и сè што не е base64 (празни места, нови редови). */
function cleanBase64(imageBase64: string): string {
  return imageBase64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
}

/** Gemini прифаќа само познати image mime типови — се друго оди како jpeg. */
function safeMime(mimeType: string): string {
  return /^(image\/(jpeg|jpg|png|webp|heic|heif|gif))$/i.test(mimeType) ? mimeType.toLowerCase() : "image/jpeg";
}

/**
 * Стрипува markdown fences и парсира НАЈНАДВОРЕШНИОТ { ... } блок од
 * одговорот на моделот — без разлика дали има објаснувачки текст околу него.
 */
function extractJsonObject(text: string): unknown {
  let s = text.trim();
  const fenceStart = s.match(/^```[a-zA-Z]*\s*/);
  if (fenceStart) s = s.slice(fenceStart[0].length);
  if (s.endsWith("```")) s = s.slice(0, -3).trimEnd();

  const start = s.indexOf("{");
  if (start === -1) throw new Error("Model response contains no JSON object");

  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) throw new Error("Model response contains an unterminated JSON object");
  return JSON.parse(s.slice(start, end + 1));
}

// --- дефанзивна нормализација: модели враќаат непредвидлив JSON ---

/** /identify враќа лесни кандидати — полниот водич за нега се генерира дури во /care-guide. */
interface IdentifiedCandidate {
  commonNameMk: string;
  latinName: string;
  confidence: number;
  /** 2-3 кратки конкретни визуелни црти за да се спореди кандидатот со растението. */
  visualCluesMk: string[];
  shortSummaryMk: string;
}

/** /care-guide враќа темелен водич за едно потврдено растение. */
interface CareGuideResult {
  commonNameMk: string;
  latinName: string;
  shortSummaryMk: string;
  schedules: {
    /** Активен интервал — соодветен на тековната сезона. */
    wateringDays: number;
    wateringDaysSummer: number;
    wateringDaysWinter: number;
    mistingDays: number | null;
    fertilizingDays: number;
    rotatingDays: number;
  };
  quickBadgesMk: {
    waterLevel: string;
    lightLevel: string;
    humidityLevel: string;
    difficulty: string;
  };
  careGuideMk: {
    wateringDetail: string;
    seasonalNote: string;
    lightAndSpot: string;
    humidityAndLeaves: string;
    feedingAndSoil: string;
    pruningAndPropagation: string;
    commonMistake: string;
    toxicityWarning: string | null;
  };
}

interface DiagnosedCause {
  titleMk: string;
  likelihoodPercent: number;
  checkFirstMk: string;
  actionStepMk: string;
}

function asObject(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function cleanText(v: unknown, fallback = ""): string {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

function cleanNumber(v: unknown, fallback: number): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const parsed = Number(v.trim().replace(",", "."));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/** Процент 0–100; „92“, 91.6 и слично се прифаќаат и заокружуваат. */
function cleanPercent(v: unknown, fallback: number): number {
  return Math.min(100, Math.max(0, Math.round(cleanNumber(v, fallback))));
}

/** Интервал во денови, барем 1. */
function cleanInterval(v: unknown, fallback: number): number {
  return Math.max(1, Math.round(cleanNumber(v, fallback)));
}

/** Интервал или null — сè што не е валиден број станува null (без прскање). */
function cleanNullableInterval(v: unknown): number | null {
  const n =
    typeof v === "number" ? v : typeof v === "string" ? Number(v.trim().replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function cleanNullableText(v: unknown): string | null {
  if (v === null) return null;
  if (typeof v === "string" && v.trim()) return v.trim();
  return null;
}

function normalizeIdentify(value: unknown): { candidates: IdentifiedCandidate[] } {
  const container = asObject(value);
  const list = Array.isArray(value) ? value : asArray(container.candidates);
  const candidates = list.flatMap((raw): IdentifiedCandidate[] => {
    const c = asObject(raw);
    return [
      {
        commonNameMk: cleanText(c.commonNameMk, "Растение"),
        latinName: cleanText(c.latinName),
        confidence: cleanPercent(c.confidence, 50),
        visualCluesMk: asArray(c.visualCluesMk)
          .map((clue) => cleanText(clue))
          .filter((clue) => clue !== "")
          .slice(0, 3),
        shortSummaryMk: cleanText(c.shortSummaryMk),
      },
    ];
  });
  candidates.sort((a, b) => b.confidence - a.confidence);
  return { candidates: candidates.slice(0, 3) };
}

/** Сезона според UTC месец: 12–2 зима, 6–9 лето, инаку пролет/есен. */
function currentSeason(): { seasonMk: string; month: number } {
  const month = new Date().getUTCMonth();
  const seasonMk =
    month === 11 || month <= 1 ? "зима" : month >= 5 && month <= 8 ? "лето" : "пролет/есен";
  return { seasonMk, month };
}

function normalizeCareGuide(value: unknown): CareGuideResult {
  const c = asObject(value);
  const schedules = asObject(c.schedules);
  const badges = asObject(c.quickBadgesMk);
  const guide = asObject(c.careGuideMk);

  const summer = cleanInterval(schedules.wateringDaysSummer, cleanInterval(schedules.wateringDays, 7));
  const winter = cleanInterval(schedules.wateringDaysWinter, Math.max(1, summer + 2));
  const { month } = currentSeason();
  // Активниот интервал секогаш го пресметуваме серверски од сезоната,
  // за да не зависи од тоа дали моделот ја знае денешната дата.
  const wateringDays =
    month === 11 || month <= 1 ? winter : month >= 5 && month <= 8 ? summer : Math.max(1, Math.round((summer + winter) / 2));

  return {
    commonNameMk: cleanText(c.commonNameMk, "Растение"),
    latinName: cleanText(c.latinName),
    shortSummaryMk: cleanText(c.shortSummaryMk),
    schedules: {
      wateringDays,
      wateringDaysSummer: summer,
      wateringDaysWinter: winter,
      mistingDays: cleanNullableInterval(schedules.mistingDays),
      fertilizingDays: cleanInterval(schedules.fertilizingDays, 14),
      rotatingDays: cleanInterval(schedules.rotatingDays, 7),
    },
    quickBadgesMk: {
      waterLevel: cleanText(badges.waterLevel, "Умерено"),
      lightLevel: cleanText(badges.lightLevel, "Светло без директно сонце"),
      humidityLevel: cleanText(badges.humidityLevel, "Нормална"),
      difficulty: cleanText(badges.difficulty, "Средно"),
    },
    careGuideMk: {
      wateringDetail: cleanText(guide.wateringDetail),
      seasonalNote: cleanText(guide.seasonalNote),
      lightAndSpot: cleanText(guide.lightAndSpot),
      humidityAndLeaves: cleanText(guide.humidityAndLeaves),
      feedingAndSoil: cleanText(guide.feedingAndSoil),
      pruningAndPropagation: cleanText(guide.pruningAndPropagation),
      commonMistake: cleanText(guide.commonMistake),
      toxicityWarning: cleanNullableText(guide.toxicityWarning),
    },
  };
}

function normalizeDiagnose(value: unknown): { causes: DiagnosedCause[] } {
  const container = asObject(value);
  const list = Array.isArray(value) ? value : asArray(container.causes);
  const causes = list.flatMap((raw): DiagnosedCause[] => {
    const c = asObject(raw);
    return [
      {
        titleMk: cleanText(c.titleMk, "Проблем"),
        likelihoodPercent: cleanPercent(c.likelihoodPercent, 50),
        checkFirstMk: cleanText(c.checkFirstMk),
        actionStepMk: cleanText(c.actionStepMk),
      },
    ];
  });
  causes.sort((a, b) => b.likelihoodPercent - a.likelihoodPercent);
  return { causes: causes.slice(0, 3) };
}

// --- upstream errors ---

/** Грешка од upstream API: status + краток детал од телото, без тајни. */
class UpstreamError extends Error {
  constructor(
    provider: string,
    public readonly status: number,
    public readonly shortDetail: string,
    /** true = вреди да се проба следниот модел (квота, празен/невалиден одговор…). */
    public readonly retryable = false,
  ) {
    super(`${provider} (${status}): ${shortDetail}`);
    this.name = "UpstreamError";
  }
}

/** Groq decommissionира/менува модели — ова се сигнали за fallback. */
function isModelUnavailable(err: UpstreamError): boolean {
  return err.status === 404 || /model_not_found|decommissioned|does not exist|not found/i.test(err.shortDetail);
}

/** Groq сметката без ниту еден vision-модел — јасна порака наместо криптичен 502. */
const NO_VISION_MODEL_MESSAGE =
  "Овој Groq клуч нема активен модел за слики. Внесете бесплатен Gemini API клуч (AIza...).";

class NoVisionModelError extends Error {
  constructor() {
    super(NO_VISION_MODEL_MESSAGE);
    this.name = "NoVisionModelError";
  }
}

// --- Gemini (клучови AIza...) ---

async function callGemini(
  apiKey: string,
  model: string,
  prompt: string,
  image: ImagePayload | null,
  temperature: number,
): Promise<string> {
  const parts: unknown[] = [{ text: prompt }];
  if (image) {
    parts.push({ inline_data: { mime_type: safeMime(image.mimeType), data: cleanBase64(image.imageBase64) } });
  }
  const res = await fetch(
    `${GEMINI_API_ROOT}/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        // 4096: gemini-4-hydrogen може да издели thought токени пред JSON-от —
        // поголем буџет спречува сечење на македонскиот JSON на пола.
        generationConfig: { temperature, maxOutputTokens: 4096, responseMimeType: "application/json" },
      }),
    },
  );

  if (!res.ok) {
    const rawBody = await res.text();
    console.error("Gemini failure:", model, res.status, rawBody);
    throw new UpstreamError("Gemini", res.status, rawBody.slice(0, 300));
  }

  const data = await res.json<{ candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] }>();
  // Отфрли ги внатрешните reasoning делови (thought) за да не го расипат JSON.parse.
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text.trim()) {
    console.error("Gemini failure:", model, res.status, "empty completion");
    throw new UpstreamError("Gemini", res.status, "Gemini returned an empty completion", true);
  }
  return text;
}

function geminiModelCandidates(env: Env): string[] {
  const override = trimSecret(env.VISION_MODEL);
  if (override && /gemini/i.test(override) && !DEFAULT_GEMINI_MODELS.includes(override)) {
    return [override, ...DEFAULT_GEMINI_MODELS];
  }
  return DEFAULT_GEMINI_MODELS;
}

/** JSON парсирање на одговорот — невалиден JSON е retryable грешка. */
function parseModelJson(provider: string, text: string): unknown {
  try {
    return extractJsonObject(text);
  } catch (err) {
    throw new UpstreamError(
      provider,
      200,
      `invalid JSON in completion: ${err instanceof Error ? err.message : "unknown parse error"}`,
      true,
    );
  }
}

/**
 * Дали за оваа грешка вреди да се проба следниот Gemini модел: исцрпена квота
 * (429), серверски проблеми (500/503), пензиониран/непознат модел (404,
 * model_not_found) или празен/невалиден одговор (retryable).
 */
function shouldTryNextGeminiModel(err: UpstreamError): boolean {
  return err.retryable || err.status === 429 || err.status === 500 || err.status === 503 || isModelUnavailable(err);
}

/**
 * Gemini повик со автоматски fallback низ DEFAULT_GEMINI_MODELS при 404,
 * 429 (квота), 500/503, празен completion или невалиден JSON — повикот никогаш
 * не пропаѓа поради еден модел ако следниот може да одговори.
 * Го враќа парсираниот JSON објект, не суровиот текст.
 */
async function callGeminiWithFallback(
  env: Env,
  prompt: string,
  image: ImagePayload | null,
  temperature: number,
): Promise<unknown> {
  let lastErr: UpstreamError | null = null;
  for (const model of geminiModelCandidates(env)) {
    try {
      const text = await callGemini(trimSecret(env.VISION_API_KEY), model, prompt, image, temperature);
      return parseModelJson("Gemini", text);
    } catch (err) {
      if (err instanceof UpstreamError && shouldTryNextGeminiModel(err)) {
        console.error(`Gemini model "${model}" unusable (${err.status}) — trying next candidate`);
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr ?? new Error("No Gemini model candidates available");
}

// --- Groq (клучови gsk_...) — динамичко откривање модели преку GET /models ---

async function fetchGroqModelIds(baseUrl: string, apiKey: string): Promise<string[]> {
  const res = await fetch(`${baseUrl}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Groq /models failure: status=${res.status} body=${body.slice(0, 2000)}`);
    throw new UpstreamError("Groq", res.status, body.slice(0, 300).replace(/\s+/g, " ").trim() || "no response body");
  }
  const data = await res.json<{ data?: { id?: string; active?: boolean }[] }>();
  return (data.data ?? [])
    .filter((m) => typeof m.id === "string" && m.id.trim() !== "" && m.active !== false)
    .map((m) => (m.id as string).trim());
}

function rankBy(id: string, pref: RegExp[]): number {
  const i = pref.findIndex((rx) => rx.test(id));
  return i === -1 ? pref.length : i;
}

const VISION_PREF = [
  /llama-4-scout/i,
  /llama-4-maverick/i,
  /llama-4/i,
  /vision/i,
  /qwen/i,
  /pixtral/i,
  /llava/i,
];

/** Активни мультимодални модели, најсилни/најпогодни први. */
function pickVisionModels(ids: string[]): string[] {
  return ids
    .filter((id) => /vision|llama-4|qwen|pixtral|llava/i.test(id))
    .sort((a, b) => rankBy(a, VISION_PREF) - rankBy(b, VISION_PREF));
}

const TEXT_PREF = [/llama-3\.3-70b/i, /llama-3\.3/i, /70b/i, /llama-4/i, /llama/i];
const NON_TEXT_MODEL = /whisper|tts|playai|guard|embed|distil/i;

/** Активни текст-модели за Stage 2: llama-3.3-70b, па други llama. */
function pickTextModels(ids: string[]): string[] {
  return ids
    .filter((id) => !NON_TEXT_MODEL.test(id))
    .sort((a, b) => rankBy(a, TEXT_PREF) - rankBy(b, TEXT_PREF));
}

/**
 * Пробува кандидат-модели редоследно; ако некој врати 404/model_not_found/
 * decommissioned (задоцнет листа од /models), продолжува со следниот —
 * повикот никогаш не пропаѓа само поради пензионирано име на модел.
 */
async function tryModelCandidates(
  models: string[],
  label: string,
  run: (model: string) => Promise<string>,
): Promise<string> {
  let lastErr: UpstreamError | null = null;
  for (const model of models) {
    try {
      return await run(model);
    } catch (err) {
      if (err instanceof UpstreamError && isModelUnavailable(err)) {
        console.error(`${label} model "${model}" unavailable — trying next candidate`);
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr ?? new Error("No candidate models available");
}

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

interface GroqMessage {
  role: "system" | "user";
  content: string | ContentPart[];
}

/**
 * Еден OpenAI-компатибилен chat/completions повик (Groq). Без response_format:
 * json_object режим често се одбива на мультимодални (image) барања со 400 —
 * моделот се инструктира во prompt-от, а парсирањето минува низ extractJsonObject().
 * При !res.ok: логира точниот статус и тело и фрла UpstreamError со краток детал.
 */
async function callGroqChat(
  baseUrl: string,
  apiKey: string,
  model: string,
  messages: GroqMessage[],
  temperature: number,
): Promise<string> {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, temperature }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`Groq upstream failure: model=${model} status=${res.status} body=${body.slice(0, 2000)}`);
    throw new UpstreamError("Groq", res.status, body.slice(0, 300).replace(/\s+/g, " ").trim() || "no response body");
  }

  const data = await res.json<{ choices?: { message?: { content?: string } }[] }>();
  const text = data.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) {
    console.error(`Groq upstream failure: model=${model} status=${res.status} body=empty completion`);
    throw new UpstreamError("Groq", res.status, "Groq returned an empty completion");
  }
  return text;
}

// --- провајдер-агностичен интерфејс за двата stages ---

interface PlantAi {
  /** Stage 1: vision повик со фотографија; враќа парсиран JSON. */
  vision(prompt: string, image: ImagePayload): Promise<unknown>;
  /** Stage 2: текст-повик без слика; враќа парсиран JSON. */
  text(prompt: string): Promise<unknown>;
}

function createGeminiAi(env: Env): PlantAi {
  return {
    vision: (prompt, image) => callGeminiWithFallback(env, prompt, image, 0.2),
    text: (prompt) => callGeminiWithFallback(env, prompt, null, 0.2),
  };
}

function createGroqAi(env: Env): PlantAi {
  const apiKey = trimSecret(env.VISION_API_KEY);
  // Groq's root is hardcoded. An earlier VISION_API_URL binding was never read,
  // so pointing it at another OpenAI-compatible host had no effect.
  const baseUrl = GROQ_API_ROOT;

  return {
    async vision(prompt, image) {
      const ids = await fetchGroqModelIds(baseUrl, apiKey);
      const picked = pickVisionModels(ids);
      if (picked.length === 0) throw new NoVisionModelError();
      // VISION_MODEL (ако е поставен) оди прв, но останува покриен со fallback.
      const override = trimSecret(env.VISION_MODEL);
      const candidates = override ? [override, ...picked.filter((m) => m !== override)] : picked;
      const messages: GroqMessage[] = [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: { url: `data:${image.mimeType};base64,${image.imageBase64}` },
            },
          ],
        },
      ];
      const text = await tryModelCandidates(candidates, "Groq vision", (model) =>
        callGroqChat(baseUrl, apiKey, model, messages, 0.2),
      );
      return parseModelJson("Groq", text);
    },

    async text(prompt) {
      const ids = await fetchGroqModelIds(baseUrl, apiKey);
      const candidates = pickTextModels(ids);
      if (candidates.length === 0) {
        throw new UpstreamError("Groq", 404, "сметката нема активен текст-модел");
      }
      const text = await tryModelCandidates(candidates, "Groq text", (model) =>
        callGroqChat(baseUrl, apiKey, model, [{ role: "user", content: prompt }], 0.4),
      );
      return parseModelJson("Groq", text);
    },
  };
}

/**
 * Provider is chosen by exclusion, not by an AIza prefix: current Google AI
 * Studio keys are 53 characters and do not start with AIza, so a prefix test
 * would misroute them. Anything that is not a known non-Google prefix
 * (`gsk_` for Groq, `sk-` for OpenAI/OpenRouter) is treated as a Gemini key.
 * Note that `sk-` keys are sent to Groq's hardcoded root, so an OpenRouter key
 * will fail there — only Groq keys work on that path.
 */
function createPlantAi(env: Env): PlantAi {
  const apiKey = trimSecret(env.VISION_API_KEY);
  if (apiKey.startsWith("gsk_") || apiKey.startsWith("sk-")) return createGroqAi(env);
  if (apiKey) return createGeminiAi(env);
  // Празен клуч нема да стигне тука — fetch handler-от врати 500 порано.
  return createGroqAi(env);
}

// --- two-stage pipeline ---

interface Stage1Result {
  species: { latinName: string; englishName: string; confidence: number }[];
  observedCondition: string;
}

/**
 * Stage 1 — визуелна идентификација на видот (англиски/латински).
 * Работи и со Gemini и со Groq vision-модели.
 */
async function identifyFromPhoto(ai: PlantAi, image: ImagePayload): Promise<IdentifiedCandidate[]> {
  const prompt =
    "You are an expert plant botanist. CAREFULLY analyze the plant in the photo BEFORE ranking candidates. " +
    "Study in detail: (1) leaf shape, (2) leaf edges/margins, (3) venation pattern, " +
    "(4) stem type (herbaceous, woody, succulent, climbing), and (5) overall growth habit. " +
    "Then rank the 3 most likely SPECIFIC botanical species. " +
    "Return ONLY raw JSON, with no markdown fences and no commentary, in exactly this structure: " +
    '{"candidates":[{"commonNameMk":"вообичаено македонско име на видот","latinName":"точен латински бинар","confidence":0-100,"visualCluesMk":["кратка конкретна визуелна црта","црта 2"],"shortSummaryMk":"една топла реченица што го опишува растението"}]} ' +
    "Give exactly 3 candidates ranked by confidence (highest first). " +
    "visualCluesMk: 2-3 short, concrete visual traits in Macedonian, specific to that species " +
    "(form of leaf, margin, venation, stem, habit — e.g. „листата е срцевидна со изразени жилки“), " +
    "so the user can visually compare each candidate with their plant and verify which one matches. " +
    "commonNameMk must be the common Macedonian name of THAT exact species — never a generic name like „Собно растение“. " +
    "Use precise species-level latin names (e.g. Monstera deliciosa, Sansevieria trifasciata, Ficus elastica). " +
    'FORBIDDEN: generic names such as "Houseplant", "Foliage plant", "Indoor plant", "Succulent", "Unknown". ' +
    "If truly uncertain between species, list the closest specific species with lower confidence values. " +
    "Do NOT include care instructions, schedules or care guides — identification only.";

  const parsed = await ai.vision(prompt, image);

  const result = normalizeIdentify(parsed);
  if (result.candidates.length === 0) {
    throw new Error("Vision stage returned no species candidates");
  }
  return result.candidates;
}

/**
 * Stage 1 за /diagnose — визуелна идентификација на видот (англиски/латински)
 * + опис на видената здравствена состојба за Stage 2.
 * Работи и со Gemini и со Groq vision-модели.
 */
async function callStage1Vision(ai: PlantAi, image: ImagePayload): Promise<Stage1Result> {
  const prompt =
    "You are an expert botanist. Examine the plant in the photo and identify its SPECIFIC botanical species. " +
    "Base the identification on leaf shape, venation, color, leaf margin, arrangement, stems and overall growth habit. " +
    "Return ONLY raw JSON, with no markdown fences and no commentary, in exactly this structure: " +
    '{"candidates":[{"latinName":"exact latin binomial","englishName":"common English name","confidence":0-100}],"observedCondition":"one-paragraph plain-English description of the plant\'s visible health state (pests, discoloration, spots, wilting, or healthy)"} ' +
    "Give exactly 3 candidates ranked by confidence (highest first). " +
    "Use precise species-level names (e.g. Monstera deliciosa, Sansevieria trifasciata, Ficus elastica). " +
    'FORBIDDEN: generic names such as "Houseplant", "Foliage plant", "Indoor plant", "Succulent", "Unknown". ' +
    "If truly uncertain between species, list the closest specific species with lower confidence values.";

  const obj = asObject(await ai.vision(prompt, image));
  const species = asArray(obj.candidates).map((raw) => {
    const c = asObject(raw);
    return {
      latinName: cleanText(c.latinName),
      englishName: cleanText(c.englishName),
      confidence: cleanPercent(c.confidence, 50),
    };
  });
  if (species.length === 0) {
    throw new Error("Vision stage returned no species candidates");
  }
  return { species, observedCondition: cleanText(obj.observedCondition) };
}

function formatSpeciesList(stage1: Stage1Result): string {
  return stage1.species
    .map((s, i) => `${i + 1}. ${s.latinName}${s.englishName ? ` (${s.englishName})` : ""} — визуелна доверба ${s.confidence}%`)
    .join("; ");
}

const CARE_GUIDE_JSON_SHAPE = `{
  "commonNameMk": "string",
  "latinName": "string",
  "shortSummaryMk": "string",
  "schedules": {
    "wateringDays": "number — активен интервал, соодветен на тековната сезона",
    "wateringDaysSummer": number,
    "wateringDaysWinter": number,
    "mistingDays": "number или null",
    "fertilizingDays": number,
    "rotatingDays": number
  },
  "quickBadgesMk": {
    "waterLevel": "string",
    "lightLevel": "string",
    "humidityLevel": "string",
    "difficulty": "string"
  },
  "careGuideMk": {
    "wateringDetail": "string",
    "seasonalNote": "string",
    "lightAndSpot": "string",
    "humidityAndLeaves": "string",
    "feedingAndSoil": "string",
    "pruningAndPropagation": "string",
    "commonMistake": "string",
    "toxicityWarning": "string или null"
  }
}`;

const DIAGNOSE_JSON_SHAPE = `{
  "causes": [
    {
      "titleMk": "string",
      "likelihoodPercent": number,
      "checkFirstMk": "string",
      "actionStepMk": "string"
    }
  ]
}`;

const MK_LANGUAGE_RULE =
  "Одговори исклучиво на природен, топол и секојдневен македонски јазик, како што зборува просечен македонски градинар. " +
  "Користи чист македонски градинарски речник: полевање (никогаш „заливање“ или „поливане“), прихрана (наместо „ѓубрење“ или „торене“), " +
  "прскање, саксија, почва, штетници, влажност. Строго избегнувај српски и бугарски зборови, изрази и конструкции. " +
  "Користи најпрво вообичаени македонски имиња за собни растенија (на пр. монстера, фикус, сансевиерија, спатифилум), " +
  "а латинското име стави го во заграда. Не мешај други јазици освен латинските имиња.";

const RAW_JSON_RULE = "Врати само чист JSON без markdown fences и без дополнителен текст. ";

/** Темелен македонски водич за едно потврдено растение (POST /care-guide). */
async function callCareGuide(
  ai: PlantAi,
  commonNameMk: string,
  latinName: string,
  userNotes: string,
): Promise<unknown> {
  const { seasonMk } = currentSeason();
  const prompt =
    `${MK_LANGUAGE_RULE} ` +
    `Корисникот ПОТВРДИ дека растението е „${commonNameMk}“${latinName ? ` (лат. ${latinName})` : ""}. ` +
    (userNotes ? `Забелешки од корисникот за неговата ситуација: ${userNotes}. Вземи ги предвид. ` : "") +
    `Моментално е ${seasonMk}. ` +
    `Напиши темелен, практичен водич за нега STRICTLY за ова едно потврдено растение — без општи совети и без друга биљка. ` +
    "schedules — распоред задачи во денови: wateringDaysSummer (полевање лето), wateringDaysWinter (полевање зима — " +
    "знатно поретко за повеќето собни растенија), wateringDays — АКТИВНИОТ интервал, мора да е еднаков на " +
    `интервалот за тековната сезона (${seasonMk}), mistingDays (прскање лисја, или null ако растението мрази мокри лисја — ` +
    "на пр. сукуленти и мушкатли), fertilizingDays (прихрана) и rotatingDays (вртење кон светлината); " +
    "quickBadgesMk — кратки етикети: waterLevel („Често“, „Умерено“ или „Ретко“), " +
    "lightLevel (на пр. „Светло без директно сонце“, „Директно сонце“, „Полусенка“), " +
    "humidityLevel (на пр. „Висока (сака прскање)“, „Нормална“, „Сув воздух“) " +
    "и difficulty (на пр. „Лесно за нега“, „Средно“); " +
    "careGuideMk — детален водич на македонски: wateringDetail (точно колку вода, проверка на почвата со прст), " +
    `seasonalNote (што конкретно се менува во ${seasonMk} — количина вода, место и посебни вниманија), ` +
    "lightAndSpot (најдоброто место во стан или на балкон, со предупредување за промаи и радијатори), " +
    "humidityAndLeaves (прскање, бришење прашина и избегнување гниење на лисја), " +
    "feedingAndSoil (тип ѓубриво и честота, и кога е време за пресадување), " +
    "pruningAndPropagation (остранување суви лисја за погуст раст + како се размножува — резници, деленка), " +
    "commonMistake (една конкретна грешка што почнувачите ја прават со ова растение) " +
    "и toxicityWarning (јасно предупредување ако е отровно за мачки, кучиња или деца, " +
    "или null ако е сосема безбедно). " +
    RAW_JSON_RULE +
    `Точна JSON структура:\n${CARE_GUIDE_JSON_SHAPE}`;

  return ai.text(prompt);
}

/** Stage 2 — македонска дијагноза врз основа на видот и состојбата од Stage 1. */
async function callStage2Diagnose(
  ai: PlantAi,
  stage1: Stage1Result,
  plantNameMk: string,
  symptomLine: string,
): Promise<unknown> {
  const prompt =
    `${MK_LANGUAGE_RULE} ` +
    `Корисникот има собно растение кое се вика „${plantNameMk}“. ` +
    `Визуелната анализа го идентификуваше како: ${formatSpeciesList(stage1)}. ` +
    `Опис на видената состојба на фотографијата: ${stage1.observedCondition || "нема забележителни абнормалности"}. ` +
    "Врз основа на видот, видената состојба и симптомите, дијагностицирај го проблемот " +
    "и врати ТОЧНО 3 најверојатни причини, подредени по likelihoodPercent во опаѓачки редослед. " +
    symptomLine +
    "За секоја причина: titleMk (кратко име на проблемот), likelihoodPercent (0–100), " +
    "checkFirstMk (што прво да провери, конкретно и практично) и actionStepMk (еден јасен чекор за решавање). " +
    RAW_JSON_RULE +
    `Точна JSON структура:\n${DIAGNOSE_JSON_SHAPE}`;

  return ai.text(prompt);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const knownPath = path === "/identify" || path === "/diagnose" || path === "/care-guide";
    if (request.method !== "POST" || !knownPath) {
      return error("Not found. Use POST /identify, POST /diagnose or POST /care-guide.", 404);
    }

    const unauthorized = authorize(request, env);
    if (unauthorized) return unauthorized;

    const apiKey = (env.VISION_API_KEY || "").trim();
    if (!apiKey) {
      return error("Server is not configured: VISION_API_KEY is missing.", 500);
    }

    // Reject an oversized body before request.json() buffers it. A chunked
    // request has no Content-Length, so the per-field limits below still apply.
    const declaredLength = Number(request.headers.get("Content-Length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      return error("Барањето е преголемо.", 413);
    }

    const body = await readJsonBody(request);
    if (!body) {
      return error("Invalid request: body must be valid JSON.", 400);
    }

    try {
      const ai = createPlantAi(env);

      if (path === "/care-guide") {
        const commonNameMk = cleanBoundedText(body.commonNameMk, MAX_NAME_LENGTH);
        if (!commonNameMk) {
          return error('Invalid body. Expected JSON: { "commonNameMk": string, "latinName"?: string, "userNotes"?: string }.', 400);
        }
        const latinName = cleanBoundedText(body.latinName, MAX_NAME_LENGTH);
        const userNotes = cleanBoundedText(body.userNotes, 500);
        const guide = await callCareGuide(ai, commonNameMk, latinName, userNotes);
        return json(normalizeCareGuide(guide));
      }

      if (path === "/diagnose" && !cleanBoundedText(body.plantNameMk, MAX_NAME_LENGTH)) {
        // Провери пред платениот AI повик.
        return error('Invalid body. "plantNameMk" is required.', 400);
      }

      // /identify и /diagnose бараат фотографија.
      const image = extractImage(body);
      if (!image) {
        return error('Invalid body. Expected JSON with "imageBase64" (string) and "mimeType" (image/* string).', 400);
      }

      if (image.imageBase64.length > MAX_IMAGE_BASE64_LENGTH) {
        return error("Фотографијата е преголема.", 413);
      }

      if (path === "/identify") {
        const candidates = await identifyFromPhoto(ai, image);
        return json({ candidates });
      }

      // /diagnose — Stage 1 (vision) па Stage 2 (текст).
      const stage1 = await callStage1Vision(ai, image);

      const plantNameMk = cleanBoundedText(body.plantNameMk, MAX_NAME_LENGTH);
      if (!plantNameMk) {
        return error('Invalid body. Expected JSON: { "imageBase64": string, "mimeType": string, "plantNameMk": string, "symptomsMk"?: string[] }.', 400);
      }

      // Опционални симптоми избрани со 1 допир во апликацијата.
      const symptomsMk = (Array.isArray(body.symptomsMk) ? body.symptomsMk : [])
        .flatMap((s) => (typeof s === "string" && s.trim() ? [s.trim().slice(0, MAX_SYMPTOM_LENGTH)] : []))
        .slice(0, MAX_SYMPTOMS);
      const symptomLine =
        symptomsMk.length > 0
          ? `Корисникот пријавува следниве симптоми: ${symptomsMk.join(", ")}. Користете ги за да ги стесните најверојатните причини кон оние што совпаѓаат со симптомите. `
          : "";

      const result = await callStage2Diagnose(ai, stage1, plantNameMk, symptomLine);
      return json(normalizeDiagnose(result));
    } catch (err) {
      if (err instanceof NoVisionModelError) {
        return error(NO_VISION_MODEL_MESSAGE, 502);
      }
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error(`Upstream pipeline failure: ${message}`);
      return error("Услугата за препознавање моментално не е достапна. Обидете се повторно.", 502);
    }
  },
};
