import { get, set } from "idb-keyval";
import type {
  CareGuideMk,
  Diagnosis,
  DiagnosisCause,
  NotificationSettings,
  Plant,
  PlantPhoto,
  QuickBadgesMk,
  Schedules,
} from "../types";
import { addDaysISO, todayISO } from "./dates";
import { newId } from "./id";

const PLANTS_KEY = "mojot-cvet:plants";
const DONE_PREFIX = "mojot-cvet:done:";
const WINTER_KEY = "mojot-cvet:winter-mode";
const NOTIF_ENABLED_KEY = "mojot-cvet:notif-enabled";
const NOTIF_TIME_KEY = "mojot-cvet:notif-time";
const DEFAULT_NOTIF_TIME = "08:30";

// --- помошници за безбедно читање на непознати податоци ---

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

function isoOrNull(v: unknown): string | null {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

// --- миграција: стари записи (careCardMk / рамни интервали) -> богат профил ---

function schedulesFrom(o: Record<string, unknown>): Schedules {
  const s = obj(o.schedules);
  return {
    wateringDays: num(s.wateringDays, num(o.wateringDays, 3)),
    mistingDays: numOrNull(s.mistingDays),
    fertilizingDays: num(s.fertilizingDays, num(o.fertilizeDays, 14)),
    rotatingDays: num(s.rotatingDays, num(o.rotateDays, 7)),
    ...(numOrNull(s.wateringDaysWinter) !== null
      ? { wateringDaysWinter: numOrNull(s.wateringDaysWinter)! }
      : {}),
  };
}

function quickBadgesFrom(o: Record<string, unknown>, schedules: Schedules): QuickBadgesMk {
  const q = obj(o.quickBadgesMk);
  return {
    waterLevel: str(
      q.waterLevel,
      schedules.wateringDays <= 3 ? "Често" : schedules.wateringDays <= 10 ? "Умерено" : "Ретко",
    ),
    lightLevel: str(q.lightLevel, "Светло без директно сонце"),
    humidityLevel: str(q.humidityLevel, "Нормална"),
    difficulty: str(q.difficulty, "Лесно за нега"),
  };
}

function careGuideFrom(o: Record<string, unknown>): CareGuideMk {
  const g = obj(o.careGuideMk);
  const legacyCard = obj(o.careCardMk); // стар 5-полен формат
  const legacyToxicity =
    legacyCard.toxicityWarning === null || typeof legacyCard.toxicityWarning === "string"
      ? legacyCard.toxicityWarning
      : null;
  const toxicity =
    g.toxicityWarning === null
      ? null
      : typeof g.toxicityWarning === "string"
        ? g.toxicityWarning
        : legacyToxicity;
  return {
    wateringDetail: str(g.wateringDetail, str(legacyCard.water, "Поливајте кога горниот слој земја е сув на допир.")),
    seasonalNote: typeof g.seasonalNote === "string" && g.seasonalNote.trim() ? g.seasonalNote.trim() : undefined,
    lightAndSpot: str(g.lightAndSpot, str(legacyCard.light, "Светло место без директно пладневно сонце.")),
    humidityAndLeaves: str(g.humidityAndLeaves, "Бришете ја прашината од лисјата со влажна крпа."),
    feedingAndSoil: str(
      g.feedingAndSoil,
      str(legacyCard.feeding, str(legacyCard.soil, "Ѓубрете умерено во сезоната на растење.")),
    ),
    pruningAndCare: str(g.pruningAndCare, "Отстранувајте ги сувите лисја редовно за погуст раст."),
    commonMistake: str(
      g.commonMistake,
      "Премногу вода е почест проблем од премалку — секогаш проверете ја почвата пред поливање.",
    ),
    toxicityWarning: toxicity,
  };
}

function photosFrom(o: Record<string, unknown>): PlantPhoto[] {
  return arr(o.photos).flatMap((raw) => {
    const p = obj(raw);
    if (typeof p.id !== "string" || typeof p.dataUrl !== "string") return [];
    return [
      {
        id: p.id,
        dataUrl: p.dataUrl,
        createdAt: str(p.createdAt, new Date().toISOString()),
        note: typeof p.note === "string" ? p.note : undefined,
      },
    ];
  });
}

function diagnosesFrom(o: Record<string, unknown>): Diagnosis[] {
  return arr(o.diagnoses).flatMap((raw) => {
    const d = obj(raw);
    if (typeof d.id !== "string") return [];
    const causes: DiagnosisCause[] = arr(d.causes).flatMap((rawCause) => {
      const c = obj(rawCause);
      if (typeof c.titleMk !== "string") return [];
      return [
        {
          titleMk: c.titleMk,
          likelihoodPercent:
            typeof c.likelihoodPercent === "number" && Number.isFinite(c.likelihoodPercent)
              ? Math.min(100, Math.max(0, c.likelihoodPercent))
              : 0,
          checkFirstMk: str(c.checkFirstMk),
          actionStepMk: str(c.actionStepMk),
        },
      ];
    });
    return [{ id: d.id, createdAt: str(d.createdAt, new Date().toISOString()), causes }];
  });
}

/** Никогаш не фрла: непознати/стари записи добиваат безбедни стандардни вредности. */
export function normalizePlant(raw: unknown): Plant | null {
  if (!raw || typeof raw !== "object") return null;
  const o = obj(raw);
  const schedules = schedulesFrom(o);
  const today = todayISO();
  const commonNameMk = str(o.commonNameMk, "Растение");
  return {
    id: typeof o.id === "string" && o.id ? o.id : newId(),
    nickname: str(o.nickname, commonNameMk),
    commonNameMk,
    latinName: str(o.latinName),
    shortSummaryMk: str(o.shortSummaryMk),
    schedules,
    nextWaterDate: isoOrNull(o.nextWaterDate) ?? addDaysISO(today, schedules.wateringDays),
    nextMistDate:
      o.nextMistDate === null
        ? null
        : (isoOrNull(o.nextMistDate) ??
          (schedules.mistingDays !== null ? addDaysISO(today, schedules.mistingDays) : null)),
    nextFertilizeDate:
      isoOrNull(o.nextFertilizeDate) ?? addDaysISO(today, schedules.fertilizingDays),
    nextRotateDate: isoOrNull(o.nextRotateDate) ?? addDaysISO(today, schedules.rotatingDays),
    quickBadgesMk: quickBadgesFrom(o, schedules),
    careGuideMk: careGuideFrom(o),
    photos: photosFrom(o),
    diagnoses: diagnosesFrom(o),
  };
}

// --- јавен API ---

/** Враќа null само при прво пуштање. Грешка при читање се фрла понатаму. */
export async function loadPlants(): Promise<Plant[] | null> {
  const stored = await get<unknown>(PLANTS_KEY);
  if (stored === null || stored === undefined) return null;
  if (!Array.isArray(stored)) return [];
  const plants: Plant[] = [];
  let changed = false;
  for (const raw of stored) {
    const normalized = normalizePlant(raw);
    if (normalized) plants.push(normalized);
    if (!normalized || JSON.stringify(normalized) !== JSON.stringify(raw)) changed = true;
  }
  if (changed) await set(PLANTS_KEY, plants); // само-лекување на стари записи
  return plants;
}

export async function savePlants(plants: Plant[]): Promise<void> {
  await set(PLANTS_KEY, plants);
}

/** Завршени задачи за конкретен датум (за „X од Y завршени“). */
export async function loadDoneCount(date: string): Promise<number> {
  try {
    const v = await get<number>(DONE_PREFIX + date);
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export async function incrementDoneCount(date: string): Promise<number> {
  const next = (await loadDoneCount(date)) + 1;
  try {
    await set(DONE_PREFIX + date, next);
  } catch {
    // ако не успее запишувањето, бројачот само нема да се запамти
  }
  return next;
}

/** Враќа null ако никогаш не е поставувано (тогаш важи сезонската стандардна вредност). */
export async function loadWinterMode(): Promise<boolean | null> {
  try {
    const v = await get<boolean>(WINTER_KEY);
    return typeof v === "boolean" ? v : null;
  } catch {
    return null;
  }
}

export async function saveWinterMode(enabled: boolean): Promise<void> {
  await set(WINTER_KEY, enabled);
}

/** Нотификации: строго opt-in, стандард исклучено на 08:30. */
export async function loadNotificationSettings(): Promise<NotificationSettings> {
  try {
    const [enabled, time] = await Promise.all([
      get<unknown>(NOTIF_ENABLED_KEY),
      get<unknown>(NOTIF_TIME_KEY),
    ]);
    return {
      enabled: enabled === true,
      time:
        typeof time === "string" && /^\d{2}:\d{2}$/.test(time) ? time : DEFAULT_NOTIF_TIME,
    };
  } catch {
    return { enabled: false, time: DEFAULT_NOTIF_TIME };
  }
}

export async function saveNotificationEnabled(enabled: boolean): Promise<void> {
  await set(NOTIF_ENABLED_KEY, enabled);
}

export async function saveNotificationTime(time: string): Promise<void> {
  await set(NOTIF_TIME_KEY, time);
}
