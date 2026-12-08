import type { Schedules } from "../types";

/** Ако нема посебен зимски интервал, основниот се продолжува за 1.4x. */
const WINTER_MULTIPLIER = 1.4;

/** Интервал на полевање што важи сега. Зимата се применува само еднаш. */
export function wateringInterval(s: Schedules, winter: boolean): number {
  if (!winter) return s.wateringDays;
  return s.wateringDaysWinter ?? Math.round(s.wateringDays * WINTER_MULTIPLIER);
}

export function mistingInterval(s: Schedules, winter: boolean): number {
  return Math.round((s.mistingDays ?? 1) * (winter ? WINTER_MULTIPLIER : 1));
}
