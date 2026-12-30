import { describe, expect, it } from "vitest";
import type { EntryFieldsValue } from "@/components/entry-fields";
import { isDraftWorthKeeping } from "@/lib/entry-draft";
import { entriesToCsv, entriesToJson, toRecord } from "@/lib/export";
import { entry } from "@/test/fixtures";

const baseline: EntryFieldsValue = {
  mood: 6, energy: 6, flow: 6, success: 0, sleep: null, nightmares: false,
  important: false, activities: [], people: [], markers: [], note: "",
};

const names = { activity: (key: string) => key, person: String, marker: String };

describe("important entry flag", () => {
  it("keeps a draft changed only by the important toggle", () => {
    expect(isDraftWorthKeeping(baseline, baseline)).toBe(false);
    expect(isDraftWorthKeeping({ ...baseline, important: true }, baseline)).toBe(true);
  });

  it("preserves the flag in JSON and CSV exports", () => {
    const marked = entry({ is_important: true });
    expect(toRecord(marked, names).important).toBe(true);
    expect(toRecord(entry(), names).important).toBe(false);
    expect(JSON.parse(entriesToJson([marked], names))[0].important).toBe(true);
    expect(entriesToCsv([marked], names)).toContain("success,sleep,nightmares,important,activities");
    expect(entriesToCsv([marked], names)).toContain(",neutral,,false,true,");
  });
});
