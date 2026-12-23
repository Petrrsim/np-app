import { describe, expect, it } from "vitest";
import { entry } from "@/test/fixtures";
import { activeAnniversaries, anniversaryDay, dipPeriods, reminderScore } from "./anniversaries";
import { toDay } from "./stats";

const low = (date: string, value = 4) => entry({ entry_date: date, mood: value, energy: value, flow: value });
const alerts = (entries: ReturnType<typeof entry>[], date: string) => activeAnniversaries(dipPeriods(entries), toDay(date));

describe("NP anniversary reminders", () => {
  it("groups adjacent days and shows the March 25–28 anniversary from March 24 through March 28", () => {
    const logs = [low("2025-03-28"), low("2025-03-25"), low("2025-03-26"), low("2025-03-27")];
    expect(alerts(logs, "2026-03-23")).toHaveLength(0);
    const [alert] = alerts(logs, "2026-03-24");
    expect(alert.days.map((d) => d.day)).toEqual([25, 26, 27, 28].map((d) => toDay(`2025-03-${d}`)));
    expect(alert.years).toBe(1);
    expect(alerts(logs, "2026-03-28")).toHaveLength(1);
    expect(alerts(logs, "2026-03-29")).toHaveLength(0);
    expect(alerts(logs, "2027-03-24")).toHaveLength(0);
  });
  it("detects a single low event, includes better and note-only logs that day, and does not bridge gaps", () => {
    const note = entry({ entry_date: "2025-03-25", mood: null, energy: null, flow: null, comment: "context" });
    const logs = [low("2025-03-25"), low("2025-03-25", 10), note, low("2025-03-27"), low("2025-03-28", 10), low("2025-03-29")];
    const periods = dipPeriods(logs);
    expect(periods).toHaveLength(3);
    expect(periods[0].days[0].entries).toContain(note);
    expect(periods[0].days[0].entries).toHaveLength(3);
  });
  it("extends deep dips to the second year and minimum mood or flow to the third, even with other high ratings", () => {
    const deep = [low("2024-03-25", 3)];
    expect(alerts(deep, "2026-03-24")[0].severity).toBe("deep");
    expect(alerts(deep, "2027-03-24")).toHaveLength(0);
    for (const minimum of [{ mood: 1 }, { flow: 1 }]) {
      const logs = [entry({ entry_date: "2023-03-25", mood: 12, energy: 12, flow: 12, ...minimum })];
      for (const year of [2024, 2025, 2026]) expect(alerts(logs, `${year}-03-24`)[0].severity).toBe("critical");
      expect(alerts(logs, "2027-03-24")).toHaveLength(0);
    }
  });
  it("uses the strongest severity across a consecutive period", () => {
    const logs = [low("2024-03-25"), low("2024-03-26", 3)];
    expect(alerts(logs, "2026-03-24")[0].days).toHaveLength(2);
  });
  it("ignores missing metrics, accepts numeric strings and adjusts for success", () => {
    const empty = entry({ mood: null, energy: null, flow: null, success_step: -1 });
    expect(reminderScore(empty)).toBeNull();
    expect(dipPeriods([empty])).toEqual([]);
    expect(dipPeriods([entry({ mood: 0, energy: 12, flow: 0 })])).toEqual([]);
    expect(reminderScore(entry({ mood: 0, energy: null, flow: 0 }))).toBeNull();
    expect(reminderScore(entry({ mood: "4" as unknown as number, energy: 6, flow: null, success_step: -1 }))).toBe(4.5);
    expect(reminderScore(entry({ mood: 5, energy: 5, flow: 5, success_step: 1 }))).toBe(5.5);
    expect(dipPeriods([entry({ mood: null, energy: 10, flow: null })])).toEqual([]);
    expect(dipPeriods([entry({ mood: "1" as unknown as number, energy: 12, flow: null })])[0].severity).toBe("critical");
  });
  it("uses calendar years (not 365 days), handles leap day and a period crossing New Year", () => {
    expect(anniversaryDay(toDay("2024-02-29"), 1)).toBe(toDay("2025-02-28"));
    expect(alerts([low("2024-02-29")], "2025-02-27")).toHaveLength(1);
    expect(alerts([low("2024-12-31"), low("2025-01-01")], "2026-01-01")).toHaveLength(1);
    expect(alerts([low("2024-12-31"), low("2025-01-01")], "2026-01-02")).toHaveLength(0);
  });
  it("returns simultaneous reminders, strongest first", () => {
    const logs = [low("2025-03-25"), low("2024-03-25", 3), low("2023-03-25", 1)];
    expect(alerts(logs, "2026-03-24").map((a) => a.years)).toEqual([3, 2, 1]);
  });
});
