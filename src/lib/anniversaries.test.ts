import { describe, expect, it } from "vitest";
import { entry } from "@/test/fixtures";
import { anniversaryDay, hasLookbackWarning, lookbackWindows, validRating } from "./anniversaries";
import { toDay } from "./stats";

const log = (date: string, value = 6) => entry({ entry_date: date, mood: value, energy: value, flow: value });
const windows = (entries: ReturnType<typeof entry>[], date: string) => lookbackWindows(entries, toDay(date));
const warnings = (entries: ReturnType<typeof entry>[], date: string) => windows(entries, date).filter((w) => w.warning).map((w) => w.years);

describe("NP rewind lookbacks", () => {
  it("includes all logs on the three adjacent calendar days even without a warning", () => {
    const note = entry({ entry_date: "2025-03-25", mood: null, energy: null, flow: null, comment: "context" });
    const logs = [log("2025-03-23"), log("2025-03-26"), log("2025-03-24"), note, log("2025-03-25"), log("2025-03-27")];
    const [window] = windows(logs, "2026-03-25");
    expect(window.days.map((d) => d.day)).toEqual([24, 25, 26].map((d) => toDay(`2025-03-${d}`)));
    expect(window.days.map((d) => d.entries.length)).toEqual([1, 2, 1]);
    expect(window.days[1].entries).toContain(note);
    expect(window.warning).toBe(false);
  });
  it("warns for years 1 and 2 at individual rating thresholds 3 and 2 respectively", () => {
    for (const metric of ["mood", "energy", "flow"] as const) {
      const logs = [entry({ entry_date: "2025-03-25", mood: 10, energy: 10, flow: 10, [metric]: 3 }), entry({ entry_date: "2024-03-25", mood: 10, energy: 10, flow: 10, [metric]: 2 })];
      expect(warnings(logs, "2026-03-25")).toEqual([1, 2]);
    }
    expect(warnings([log("2025-03-25", 3.1), log("2024-03-25", 2.1)], "2026-03-25")).toEqual([]);
    expect(warnings([log("2024-03-25", 3)], "2026-03-25")).toEqual([]);
    expect(hasLookbackWarning(entry({ mood: 3, energy: 12, flow: 12, success_step: 1 }), 1)).toBe(true);
    expect(hasLookbackWarning(entry({ mood: 3.1, energy: 3.1, flow: 3.1, success_step: -1 }), 1)).toBe(false);
  });
  it("gives advance notice and keeps a warning visible for the adjacent day after the anniversary", () => {
    const logs = [log("2025-03-25", 3)];
    expect(warnings(logs, "2026-03-23")).toEqual([]);
    for (const day of [24, 25, 26]) expect(warnings(logs, `2026-03-${day}`)).toEqual([1]);
    expect(warnings(logs, "2026-03-27")).toEqual([]);
  });
  it("uses a real mood, energy or flow rating of 1 in the 3-year window even with otherwise high scores", () => {
    for (const minimum of [{ mood: 1 }, { energy: 1 }, { flow: 1 }]) {
      const low = entry({ entry_date: "2023-03-25", mood: 12, energy: 12, flow: 12, ...minimum });
      expect(warnings([low], "2026-03-24")).toEqual([3]);
    }
    expect(warnings([log("2023-03-25", 2)], "2026-03-25")).toEqual([]);
  });
  it("reports simultaneous warnings by year number, and low and normal logs coexist", () => {
    const logs = [log("2025-03-25", 3), log("2025-03-25", 10), log("2024-03-25", 2), log("2023-03-25", 1)];
    expect(warnings(logs, "2026-03-25")).toEqual([1, 2, 3]);
    expect(windows(logs, "2026-03-25")[0].days[1].entries).toHaveLength(2);
  });
  it("ignores missing and invalid ratings and accepts numeric strings", () => {
    const empty = entry({ mood: null, energy: null, flow: null, success_step: -1 });
    expect(hasLookbackWarning(empty, 1)).toBe(false);
    const invalid = entry({ mood: 0, energy: 12, flow: 0 });
    expect(hasLookbackWarning(invalid, 1)).toBe(false);
    expect(hasLookbackWarning(invalid, 3)).toBe(false);
    for (const number of [null, undefined, "", "  ", 0, -1, 13, "NaN"]) expect(validRating(number)).toBeNull();
    expect(validRating("4")).toBe(4);
    expect(hasLookbackWarning(entry({ mood: "1" as unknown as number, energy: 12, flow: null }), 3)).toBe(true);
  });
  it("clamps leap days and includes adjacent dates across year boundaries", () => {
    expect(anniversaryDay(toDay("2024-02-29"), -1)).toBe(toDay("2023-02-28"));
    expect(windows([], "2024-02-29")[0].center).toBe(toDay("2023-02-28"));
    const logs = [log("2024-12-31", 3), log("2025-01-01"), log("2025-01-02")];
    expect(windows(logs, "2026-01-01")[0].days.map((d) => d.entries.length)).toEqual([1, 1, 1]);
    expect(warnings(logs, "2026-01-01")).toEqual([1]);
    expect(warnings(logs, "2026-01-02")).toEqual([]);
    expect(windows([], "2026-03-25").every((w) => w.days.length === 3 && !w.warning)).toBe(true);
  });
});
