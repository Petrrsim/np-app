import type { DecryptedEntry } from "@/types/db";
import { chronological, mean, toDay } from "@/lib/stats";

// A reminder-specific estimate, not a universal definition of Neural Performance.
// A small success adjustment keeps the three state ratings dominant.
const LOW_DAY = 5;
const LOW_EVENT = 4;
const DEEP_DAY = 3.5;
const DEEP_EVENT = 3;
const DAY_MS = 86_400_000;

export type DipSeverity = "low" | "deep" | "critical";
export interface DipDay {
  day: number;
  score: number;
  lowest: number;
  severity: DipSeverity;
  entries: DecryptedEntry[];
}
export interface DipPeriod {
  start: number;
  end: number;
  severity: DipSeverity;
  days: DipDay[];
  lowest: number;
}
export interface Anniversary extends DipPeriod {
  key: string;
  years: 1 | 2 | 3;
  anniversaryStart: number;
  anniversaryEnd: number;
}

const severityRank = { low: 1, deep: 2, critical: 3 } as const;

function metric(value: unknown): number | null {
  // Imported entries can contain numeric strings, including a real recorded minimum of 1.
  // Missing and out-of-scale values must never be treated as a recorded minimum.
  if (value == null || (typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? n : null;
}

export function reminderScore(entry: DecryptedEntry): number | null {
  const state = mean([entry.mood, entry.energy, entry.flow].map(metric).filter((n): n is number => n !== null));
  if (state === null) return null;
  const success = entry.success_step == null ? 0 : Number(entry.success_step);
  const adjustment = success === -1 || success === 1 ? success * 0.5 : 0;
  return Math.max(1, Math.min(12, state + adjustment));
}

/** Adjacent qualifying calendar days form one period; unlogged/normal days break it. */
export function dipPeriods(entries: DecryptedEntry[]): DipPeriod[] {
  const byDay = new Map<number, DecryptedEntry[]>();
  for (const entry of chronological(entries)) {
    const day = toDay(entry.entry_date);
    if (!Number.isFinite(day)) continue;
    const list = byDay.get(day);
    if (list) list.push(entry);
    else byDay.set(day, [entry]);
  }
  const periods: DipPeriod[] = [];
  for (const [day, logs] of byDay) {
    const scores = logs.map(reminderScore).filter((n): n is number => n !== null);
    const score = mean(scores);
    if (score === null) continue;
    const lowest = Math.min(...scores);
    const hasMinimum = logs.some((e) => metric(e.mood) === 1 || metric(e.flow) === 1);
    if (!hasMinimum && score > LOW_DAY && lowest > LOW_EVENT) continue;
    const severity: DipSeverity = hasMinimum ? "critical" : score <= DEEP_DAY || lowest <= DEEP_EVENT ? "deep" : "low";
    const dip: DipDay = { day, score, lowest, severity, entries: logs };
    const previous = periods.at(-1);
    if (previous && previous.end + 1 === day) {
      previous.end = day;
      previous.days.push(dip);
      previous.lowest = Math.min(previous.lowest, lowest);
      if (severityRank[severity] > severityRank[previous.severity]) previous.severity = severity;
    } else {
      periods.push({ start: day, end: day, severity, days: [dip], lowest });
    }
  }
  return periods;
}

/** Shift a calendar date, clamping Feb 29 to Feb 28 in non-leap years. */
export function anniversaryDay(day: number, years: number): number {
  const original = new Date(day * DAY_MS);
  const year = original.getUTCFullYear() + years;
  const month = original.getUTCMonth();
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(original.getUTCDate(), last)) / DAY_MS;
}

/** Active beginning one calendar day before the anniversary, through its final day. */
export function activeAnniversaries(periods: DipPeriod[], today: number): Anniversary[] {
  const alerts: Anniversary[] = [];
  for (const period of periods) {
    for (const years of [1, 2, 3] as const) {
      if (years > severityRank[period.severity]) continue;
      const anniversaryStart = anniversaryDay(period.start, years);
      const anniversaryEnd = anniversaryDay(period.end, years);
      if (today < anniversaryStart - 1 || today > anniversaryEnd) continue;
      alerts.push({ ...period, key: `${period.start}:${period.end}:${years}`, years, anniversaryStart, anniversaryEnd });
    }
  }
  return alerts.sort((a, b) => severityRank[b.severity] - severityRank[a.severity] || a.anniversaryStart - b.anniversaryStart || a.years - b.years);
}
