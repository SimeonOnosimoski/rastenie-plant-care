import { Capacitor } from "@capacitor/core";
import { LocalNotifications, type LocalNotificationSchema } from "@capacitor/local-notifications";
import type { NotificationSettings, Plant } from "../types";
import { addDaysISO, todayISO } from "./dates";

/**
 * Нотификациите се строго opt-in: никогаш не бараме дозвола автоматски,
 * а кога е вклучено закажуваме 14-дневни потсетници (ID 1001..1014) —
 * само за денови што навистина имаат задачи, со почит кон Зимски режим.
 */
const REMINDER_IDS = Array.from({ length: 14 }, (_, i) => 1001 + i);

export const NOTIFICATION_TIME_OPTIONS = ["08:30", "10:00", "18:00"] as const;

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/** Бара дозвола — ЈА ПОВИКУВА САМО рачниот вклучувач, никогаш автоматски. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNativePlatform()) return false;
  const current = await LocalNotifications.checkPermissions();
  if (current.display === "granted") return true;
  if (current.display === "denied") return false;
  const requested = await LocalNotifications.requestPermissions();
  return requested.display === "granted";
}

/** Колку задачи стануваат актуелни на даден датум (или порано — недовршени). */
function dueTaskCountOn(plants: Plant[], dateISO: string, winterMode: boolean): number {
  let count = 0;
  for (const p of plants) {
    if (p.nextWaterDate <= dateISO) count++;
    if (p.nextMistDate !== null && p.nextMistDate <= dateISO) count++;
    if (!winterMode && p.nextFertilizeDate <= dateISO) count++; // прихраната е паузирана во зима
    if (p.nextRotateDate <= dateISO) count++;
  }
  return count;
}

function reminderBody(count: number): string {
  return count === 1 ? "Денес 1 задача чека нега." : `Денес ${count} задачи чекаат нега.`;
}

async function cancelAllReminders(): Promise<void> {
  await LocalNotifications.cancel({
    notifications: REMINDER_IDS.map((id) => ({ id })),
  });
}

/**
 * Ги чисти сите закажани потсетници, па — ако е вклучено — закажува нови
 * за наредните 14 дена (само денови со задачи). Кога е исклучено,
 * апликацијата останува целосно тивка.
 */
export async function applyNotificationSchedule(
  plants: Plant[],
  settings: NotificationSettings,
  winterMode: boolean,
): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await cancelAllReminders();
    if (!settings.enabled) return;
    const [hourRaw, minuteRaw] = settings.time.split(":");
    const hour = Number(hourRaw);
    const minute = Number(minuteRaw);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return;
    const today = todayISO();
    const notifications: LocalNotificationSchema[] = [];
    for (let offset = 0; offset < REMINDER_IDS.length; offset++) {
      const dateISO = addDaysISO(today, offset);
      const count = dueTaskCountOn(plants, dateISO, winterMode);
      if (count === 0) continue;
      const at = new Date(
        `${dateISO}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`,
      );
      if (at.getTime() <= Date.now()) continue; // поминато време денес — прескакни
      notifications.push({
        id: REMINDER_IDS[offset],
        title: "Растение",
        body: reminderBody(count),
        schedule: { at, allowWhileIdle: true },
      });
    }
    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
  } catch {
    // Нотификациите не смеат никогаш да ја сопрат апликацијата.
  }
}
