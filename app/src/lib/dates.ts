/** Помошни функции за датуми (локални ISO датуми YYYY-MM-DD). */

export function toISODate(d: Date): string {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Колку дена е датумот поминат (0 = денес, 1 = вчера...). */
export function daysOverdue(iso: string): number {
  const today = new Date(todayISO() + "T12:00:00");
  const due = new Date(iso + "T12:00:00");
  return Math.round((today.getTime() - due.getTime()) / 86400000);
}

/** Краток човечки опис на рокот: „Денес", „Вчера", „Пред 3 дена", „Утре". */
export function dueLabel(iso: string): string {
  const diff = daysOverdue(iso);
  if (diff === 0) return "Денес";
  if (diff === 1) return "Вчера";
  if (diff === -1) return "Утре";
  if (diff > 1) return `Пред ${diff} дена`;
  return `За ${-diff} дена`;
}

export function formatDateMk(iso: string): string {
  return new Intl.DateTimeFormat("mk-MK", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso + "T12:00:00"));
}

/** Зимска сезона: ноември (10) до февруари (1) — стандардно вклучен Зимски режим. */
export function isWinterSeason(): boolean {
  const month = new Date().getMonth();
  return month >= 10 || month <= 1;
}
