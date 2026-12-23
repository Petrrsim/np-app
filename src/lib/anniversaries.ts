import type { DecryptedEntry } from "@/types/db";
import { chronological, toDay } from "@/lib/stats";

export const LOOKBACK_YEARS = [1, 2, 3] as const;
export type LookbackYear = typeof LOOKBACK_YEARS[number];
const DAY_MS = 86_400_000;
export const WARNING_THRESHOLD: Record<LookbackYear, number> = { 1: 3, 2: 2, 3: 1 };

export interface LookbackDay {
  day: number;
  entries: DecryptedEntry[];
  warning: boolean;
}
export interface LookbackWindow {
  years: LookbackYear;
  center: number;
  days: LookbackDay[];
  warning: boolean;
}

export function validRating(value: unknown): number | null {
  // Legacy logs may contain numeric strings. Missing and out-of-scale values (including 0)
  // must never be treated as a recorded minimum.
  if (value == null || (typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? n : null;
}

/** Compare a valid individual state rating to the selected lookback year threshold. */
export function isWarningRating(value: unknown, years: LookbackYear): boolean {
  const rating = validRating(value);
  return rating !== null && rating <= WARNING_THRESHOLD[years];
}

/** A single low mood, energy or flow rating qualifies, regardless of other scores. */
export function hasLookbackWarning(entry: DecryptedEntry, years: LookbackYear): boolean {
  return [entry.mood, entry.energy, entry.flow].some((value) => isWarningRating(value, years));
}

/** Shift a calendar date, clamping Feb 29 to Feb 28 in non-leap years. */
export function anniversaryDay(day: number, years: number): number {
  const original = new Date(day * DAY_MS);
  const year = original.getUTCFullYear() + years;
  const month = original.getUTCMonth();
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(original.getUTCDate(), last)) / DAY_MS;
}

/** Three calendar-day windows, centered on today's date 1, 2 and 3 years earlier. */
export function lookbackWindows(entries: DecryptedEntry[], today: number): LookbackWindow[] {
  const centers = LOOKBACK_YEARS.map((years) => ({ years, center: anniversaryDay(today, -years) }));
  const dates = new Set(centers.flatMap(({ center }) => [center - 1, center, center + 1]));
  const byDay = new Map<number, DecryptedEntry[]>();
  const relevant = chronological(entries.filter((entry) => dates.has(toDay(entry.entry_date))));
  for (const entry of relevant) {
    const day = toDay(entry.entry_date);
    const list = byDay.get(day);
    if (list) list.push(entry);
    else byDay.set(day, [entry]);
  }
  return centers.map(({ years, center }) => {
    const days = [center - 1, center, center + 1].map((day): LookbackDay => {
      const entries = byDay.get(day) ?? [];
      return { day, entries, warning: entries.some((entry) => hasLookbackWarning(entry, years)) };
    });
    return { years, center, days, warning: days.some((day) => day.warning) };
  });
}
