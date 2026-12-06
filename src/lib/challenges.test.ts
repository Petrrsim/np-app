import { describe, expect, it } from "vitest";
import { allowedSkips, challengeProgress, dateKey, requiredDays, validateChallenge, validateChallengeEdit, canEditChallenge, type Challenge } from "@/lib/challenges";
import { toDay } from "@/lib/stats";

const start = toDay("2026-12-07");
const challenge: Challenge = {
  id: "fixture", title: "Learn German", minutes_per_day: 10, start_date: dateKey(start),
  duration_days: 14, cheat_days_per_week: 1, reward: "Dinner", created_at: "2026-12-06T12:00:00Z",
  cancelled_at: null,
};
const dates = (...offsets: number[]) => offsets.map((i) => dateKey(start + i));
const all = Array.from({ length: 14 }, (_, i) => i);

describe("daily challenge rules", () => {
  it("calculates a separate allowance for each week and prorates partial weeks", () => {
    expect(requiredDays(14, 1)).toBe(12);
    expect(requiredDays(10, 1)).toBe(9);
    expect(requiredDays(10, 3)).toBe(6);
    expect(requiredDays(1, 6)).toBe(1);
    expect(allowedSkips(6, 1)).toBe(0);
  });

  it("allows one skipped day per week and unlocks on completion of the last day", () => {
    const checked = dates(...all.filter((i) => i !== 2 && i !== 9));
    const p = challengeProgress(challenge, checked, start + 13);
    expect(p.status).toBe("achieved");
    expect(p.percent).toBe(100);
    expect(p.completed).toBe(12);
    expect(p.usedCheats).toBe(2);
    expect(p.minutes).toBe(120);
    expect(p.editable).toBe(true);
    expect(challengeProgress(challenge, checked, start + 14).editable).toBe(false);
  });

  it("does not permit extra completions in another week to compensate", () => {
    const p = challengeProgress(challenge, dates(...all.filter((i) => i !== 1 && i !== 2)), start + 14);
    expect(p.completed).toBe(12);
    expect(p.credited).toBe(11);
    expect(p.missed).toBe(1);
    expect(p.status).toBe("missed");
    expect(p.percent).toBeLessThan(100);
  });

  it("does not count today as a missed day until it ends", () => {
    const p = challengeProgress(challenge, dates(0, 1), start + 2);
    expect(p.currentWeek?.used).toBe(0);
    expect(p.currentWeek?.cells[2].status).toBe("today");
    expect(challengeProgress(challenge, dates(0, 1), start + 3).currentWeek?.used).toBe(1);
  });

  it("awards a permitted unchecked last day after the end date", () => {
    const checked = dates(...all.filter((i) => i !== 2 && i !== 13));
    expect(challengeProgress(challenge, checked, start + 13).status).toBe("active");
    expect(challengeProgress(challenge, checked, start + 14).status).toBe("achieved");
  });

  it("remains active before the scheduled end, even if a weekly target is already reached", () => {
    expect(challengeProgress(challenge, dates(...all.slice(0, 13)), start + 12).status).toBe("active");
  });

  it("ignores duplicate, future and out-of-range check-ins", () => {
    const p = challengeProgress(challenge, dates(-1, 0, 0, 1, 13, 14), start + 1);
    expect(p.completed).toBe(2);
    expect(p.doneToday).toBe(true);
    expect(p.status).toBe("active");
  });

  it("supports cancellation and upcoming challenges", () => {
    expect(challengeProgress(challenge, [], start - 1).status).toBe("upcoming");
    const cancelled = { ...challenge, cancelled_at: "2026-12-10T12:00:00Z" };
    const p = challengeProgress(cancelled, dates(0, 1), start + 20);
    expect(p.status).toBe("cancelled");
    expect(p.completed).toBe(2);
    expect(p.editable).toBe(false);
  });

  it("handles single-day strict challenges and undoing the final check", () => {
    const one = { ...challenge, duration_days: 1, cheat_days_per_week: 6 };
    expect(challengeProgress(one, dates(0), start).status).toBe("achieved");
    expect(challengeProgress(one, [], start).status).toBe("active");
    expect(challengeProgress(one, [], start + 1).status).toBe("missed");
  });

  it("validates settings before inserting", () => {
    expect(validateChallenge(challenge, start)).toBeNull();
    expect(validateChallenge({ ...challenge, duration_days: 0 }, start)).not.toBeNull();
    expect(validateChallenge({ ...challenge, start_date: "2026-02-31" }, start)).not.toBeNull();
    expect(validateChallenge({ ...challenge, start_date: dateKey(start - 1) }, start)).not.toBeNull();
    expect(validateChallenge({ ...challenge, minutes_per_day: 1.5 }, start)).not.toBeNull();
    expect(validateChallenge({ ...challenge, cheat_days_per_week: 7 }, start)).not.toBeNull();
  });
});

describe("editing a challenge", () => {
  it("allows updating active goals and preserves recorded dates", () => {
    const checked = dates(0, 1, 3);
    const input = { ...challenge, title: "Learn German daily", minutes_per_day: 20, duration_days: 21, cheat_days_per_week: 2, reward: "Dinner out" };
    expect(validateChallengeEdit(input, challenge, checked, start + 3)).toBeNull();
    const progress = challengeProgress(input, checked, start + 3);
    expect(progress.completed).toBe(3);
    expect(progress.doneToday).toBe(true);
    expect(progress.required).toBe(15);
    expect(progress.minutes).toBe(60);
  });

  it("allows rescheduling before any check-in, but not afterwards", () => {
    const input = { ...challenge, start_date: dateKey(start + 5) };
    expect(validateChallengeEdit(input, challenge, [], start + 2)).toBeNull();
    expect(validateChallengeEdit(input, challenge, dates(0), start + 2)).not.toBeNull();
    expect(validateChallengeEdit({ ...input, start_date: dateKey(start + 1) }, challenge, [], start + 2)).not.toBeNull();
  });

  it("prevents shortening away completed days or ending in the past", () => {
    expect(validateChallengeEdit({ ...challenge, duration_days: 2 }, challenge, dates(0, 3), start + 3)).not.toBeNull();
    expect(validateChallengeEdit({ ...challenge, duration_days: 2 }, challenge, [], start + 3)).not.toBeNull();
    expect(validateChallengeEdit({ ...challenge, duration_days: 4 }, challenge, dates(0, 3), start + 3)).toBeNull();
  });

  it("locks cancelled and ended challenges, but allows last-day edits", () => {
    expect(canEditChallenge(challenge, start + 13)).toBe(true);
    expect(canEditChallenge(challenge, start + 14)).toBe(false);
    expect(validateChallengeEdit(challenge, challenge, [], start + 14)).not.toBeNull();
    const cancelled = { ...challenge, cancelled_at: "2026-12-07T10:00:00Z" };
    expect(canEditChallenge(cancelled, start)).toBe(false);
    expect(validateChallengeEdit(challenge, cancelled, [], start)).not.toBeNull();
  });

  it("recalculates achievement requirements when weekly allowance changes", () => {
    const checked = dates(...all.filter((i) => i !== 1 && i !== 2));
    const input = { ...challenge, cheat_days_per_week: 2 };
    expect(validateChallengeEdit(input, challenge, checked, start + 13)).toBeNull();
    expect(challengeProgress(challenge, checked, start + 13).status).toBe("active");
    expect(challengeProgress(input, checked, start + 13).status).toBe("achieved");
  });
});
