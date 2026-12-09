export const DAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;
export const DAY_LONG = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
] as const;
const MONTH_SHORT = [
  "Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sept", "Okt", "Nov", "Dez",
] as const;

/** Montag = 0 … Sonntag = 6 */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** Montag 00:00 (lokale Zeit) der Woche von `date`. */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - weekdayIndex(d));
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** ISO-8601-Kalenderwoche. */
export function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

/** „7. Dez“ */
export function formatDayMonth(date: Date): string {
  return `${date.getDate()}. ${MONTH_SHORT[date.getMonth()]}`;
}

/** „KW 50 · 7.–13. Dez“ bzw. „KW 1 · 29. Dez – 4. Jan“ */
export function weekLabel(date: Date): string {
  const start = startOfWeek(date);
  const end = addDays(start, 6);
  const range =
    start.getMonth() === end.getMonth()
      ? `${start.getDate()}.–${formatDayMonth(end)}`
      : `${formatDayMonth(start)} – ${formatDayMonth(end)}`;
  return `KW ${isoWeek(date)} · ${range}`;
}

/** „Sa., 13. Dez“ */
export function formatWeekdayDate(date: Date): string {
  return `${DAY_SHORT[weekdayIndex(date)]}., ${formatDayMonth(date)}`;
}

/** YYYY-MM-DD in lokaler Zeit */
export function toIsoDate(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}
