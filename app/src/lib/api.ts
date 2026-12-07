import type { CareGuideResponse, DiagnosisCause, IdentifyCandidate } from "../types";
import { dataUrlToBase64 } from "./image";

/**
 * Поврзување со безбедниот прокси-сервер (Cloudflare Worker).
 * Поставете го во .env:
 *   VITE_API_URL=https://<worker>.workers.dev
 *   VITE_APP_TOKEN=<истата тајна како APP_CLIENT_SECRET на серверот>
 */
const API_URL = import.meta.env.VITE_API_URL ?? "";
const APP_TOKEN = import.meta.env.VITE_APP_TOKEN ?? "";

export function isApiConfigured(): boolean {
  return API_URL !== "" && APP_TOKEN !== "";
}

async function post<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-App-Token": APP_TOKEN },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    // Серверот враќа { error: "..." } со точниот root cause — прикажи него,
    // наместо генеричка порака со само статусен код.
    let detail = "";
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body.error === "string" && body.error.trim()) detail = body.error.trim();
    } catch {
      // одговорот не е JSON — останува генеричката порака
    }
    throw new Error(detail || `Серверот одговори со грешка (${response.status}). Обидете се повторно.`);
  }
  return response.json() as Promise<T>;
}

export async function identifyPlant(dataUrl: string): Promise<IdentifyCandidate[]> {
  const { mimeType, base64 } = dataUrlToBase64(dataUrl);
  const result = await post<{ candidates: IdentifyCandidate[] }>("/identify", {
    imageBase64: base64,
    mimeType,
  });
  return [...result.candidates].sort((a, b) => b.confidence - a.confidence);
}

export async function diagnosePlant(
  dataUrl: string,
  plantNameMk: string,
  symptomsMk: string[] = [],
): Promise<DiagnosisCause[]> {
  const { mimeType, base64 } = dataUrlToBase64(dataUrl);
  const result = await post<{ causes: DiagnosisCause[] }>("/diagnose", {
    imageBase64: base64,
    mimeType,
    plantNameMk,
    symptomsMk,
  });
  return result.causes;
}

/** Темелен водич за нега за едно потврдено растение (POST /care-guide). */
export async function fetchCareGuide(payload: {
  commonNameMk: string;
  latinName?: string;
  userNotes?: string;
}): Promise<CareGuideResponse> {
  return post<CareGuideResponse>("/care-guide", payload);
}
