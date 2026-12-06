import { toDay } from "@/lib/stats";

export interface Challenge {
  id: string;
  title: string;
  minutes_per_day: number;
  start_date: string;
  duration_days: number;
  cheat_days_per_week: number;
  reward: string;
  created_at: string;
  cancelled_at: string | null;
}

export type NewChallenge = Pick<Challenge, "title" | "minutes_per_day" | "start_date" | "duration_days" | "cheat_days_per_week" | "reward">;

export interface ChallengeDay {
  challenge_id: string;
  day: string;
  completed_at: string;
}

export type ChallengeStatus = "upcoming" | "active" | "achieved" | "missed" | "cancelled";
export type DayStatus = "done" | "cheat" | "missed" | "today" | "future" | "cancelled";

export function dateKey(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

export function localDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

/** Blocks of seven days from the start date; prorate the last partial block down. */
export function allowedSkips(length: number, cheatDays: number): number {
  return Math.floor(length * cheatDays / 7);
}

export function requiredDays(duration: number, cheatDays: number): number {
  return duration - Math.floor(duration / 7) * cheatDays - allowedSkips(duration % 7, cheatDays);
}

export function challengeProgress(challenge: Challenge, days: readonly string[], today: number) {
  const start = toDay(challenge.start_date);
  const end = start + challenge.duration_days - 1;
  const cancelDay = challenge.cancelled_at ? toDay(localDateKey(new Date(challenge.cancelled_at))) : null;
  const cutoff = Math.min(end, today, cancelDay ?? Infinity);
  const done = new Set(days.map(toDay).filter((d) => d >= start && d <= cutoff));
  const weeks = [];
  let credited = 0;
  let missed = 0;
  let usedCheats = 0;
  let required = 0;

  for (let offset = 0; offset < challenge.duration_days; offset += 7) {
    const length = Math.min(7, challenge.duration_days - offset);
    const allowance = allowedSkips(length, challenge.cheat_days_per_week);
    const target = length - allowance;
    const weekStart = start + offset;
    let completed = 0;
    let skipped = 0;
    const cells = Array.from({ length }, (_, i) => {
      const day = weekStart + i;
      let status: DayStatus;
      if (done.has(day)) {
        completed++;
        status = "done";
      } else if (cancelDay !== null && day >= cancelDay) {
        status = "cancelled";
      } else if (day > today) {
        status = "future";
      } else if (day === today) {
        status = "today";
      } else {
        skipped++;
        status = skipped <= allowance ? "cheat" : "missed";
      }
      return { day, key: dateKey(day), number: offset + i + 1, status };
    });
    const used = Math.min(skipped, allowance);
    required += target;
    credited += Math.min(completed, target);
    missed += Math.max(0, skipped - allowance);
    usedCheats += used;
    weeks.push({ number: weeks.length + 1, cells, target, completed, allowance, used, missed: Math.max(0, skipped - allowance) });
  }

  // A last-day check can unlock immediately; a permitted unchecked last day counts after midnight.
  const achieved = credited === required && (today > end || (today === end && done.has(end)));
  const status: ChallengeStatus = cancelDay !== null ? "cancelled"
    : today < start ? "upcoming"
    : achieved ? "achieved"
    : today > end ? "missed"
    : "active";
  const currentWeek = today >= start && today <= end ? weeks[Math.floor((today - start) / 7)] : null;
  return {
    status, start, end, weeks, required, credited, completed: done.size, usedCheats, missed, currentWeek,
    percent: required ? Math.round(credited / required * 100) : 0,
    dayNumber: Math.max(0, Math.min(challenge.duration_days, today - start + 1)),
    doneToday: done.has(today),
    // Only the open challenge window is editable, including a final-day achievement.
    editable: cancelDay === null && today >= start && today <= end,
    minutes: done.size * challenge.minutes_per_day,
  };
}

export type ChallengeProgress = ReturnType<typeof challengeProgress>;

function validateChallengeSettings(input: NewChallenge): string | null {
  if (!input.title.trim() || input.title.trim().length > 120) return "Enter a name (1–120 characters).";
  if (!Number.isInteger(input.minutes_per_day) || input.minutes_per_day < 1 || input.minutes_per_day > 1440)
    return "Daily time must be between 1 and 1440 minutes.";
  if (!Number.isInteger(input.duration_days) || input.duration_days < 1 || input.duration_days > 365)
    return "Choose a duration between 1 and 365 days.";
  if (!Number.isInteger(input.cheat_days_per_week) || input.cheat_days_per_week < 0 || input.cheat_days_per_week > 6)
    return "Choose 0–6 cheat days per week.";
  const start = toDay(input.start_date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.start_date) || !Number.isFinite(start) || dateKey(start) !== input.start_date)
    return "Choose a valid start date.";
  if (input.reward.length > 500) return "Keep your reward under 500 characters.";
  return null;
}

/** A challenge can be edited until its last scheduled day; archived results stay fixed. */
export function canEditChallenge(challenge: Challenge, today: number): boolean {
  return challenge.cancelled_at === null && toDay(challenge.start_date) + challenge.duration_days - 1 >= today;
}

export function validateChallenge(input: NewChallenge, today: number): string | null {
  const issue = validateChallengeSettings(input);
  if (issue) return issue;
  return toDay(input.start_date) < today ? "Choose a start date today or later." : null;
}

export function validateChallengeEdit(input: NewChallenge, original: Challenge, days: readonly string[], today: number): string | null {
  if (!canEditChallenge(original, today)) return "This challenge has already ended or been cancelled.";
  const issue = validateChallengeSettings(input);
  if (issue) return issue;
  const start = toDay(input.start_date);
  const end = start + input.duration_days - 1;
  if (input.start_date !== original.start_date) {
    if (days.length) return "The start date is fixed once you have recorded a check-in.";
    if (start < today) return "Choose a new start date today or later.";
  }
  if (days.some((day) => toDay(day) < start || toDay(day) > end))
    return "The new dates must include all your completed days.";
  if (end < today) return "The challenge cannot end before today.";
  return null;
}
