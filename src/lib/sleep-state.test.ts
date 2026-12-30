import { afterEach, describe, expect, it, vi } from "vitest";
import type { EntryFieldsValue } from "@/components/entry-fields";
import { loadEntryDraft, saveEntryDraft } from "@/lib/entry-draft";
import { entriesToCsv, entriesToJson, recordsToCsv, toRecord } from "@/lib/export";
import { changeSleepQuality } from "@/lib/sleep-state";
import { entry } from "@/test/fixtures";

const baseline: EntryFieldsValue = {
  mood: 6, energy: 6, flow: 6, success: 0, sleep: null, nightmares: false,
  important: false, activities: [], people: [], markers: [], note: "",
};

const names = { activity: (key: string) => key, person: String, marker: String };
afterEach(() => vi.unstubAllGlobals());

describe("nightmare sleep detail", () => {
  it("only keeps an explicitly selected nightmare when sleep is poor", () => {
    expect(changeSleepQuality(1, true)).toEqual({ sleep: 1, nightmares: true });
    expect(changeSleepQuality(1, false)).toEqual({ sleep: 1, nightmares: false });
    expect(changeSleepQuality(1, undefined)).toEqual({ sleep: 1, nightmares: false });
    for (const sleep of [null, 2, 3] as const) {
      expect(changeSleepQuality(sleep, true)).toEqual({ sleep, nightmares: false });
    }
  });

  it("restores unsaved nightmares and defaults legacy drafts to unflagged", () => {
    const data = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    } });
    saveEntryDraft({ ...baseline, sleep: 1, nightmares: true });
    expect(loadEntryDraft()?.fields).toMatchObject({ sleep: 1, nightmares: true });

    const old = JSON.parse(data.get("np.entry-draft")!);
    delete old.fields.nightmares;
    data.set("np.entry-draft", JSON.stringify(old));
    expect(loadEntryDraft()?.fields).toMatchObject({ sleep: 1, nightmares: false });

    old.fields.nightmares = true;
    old.fields.sleep = 3;
    data.set("np.entry-draft", JSON.stringify(old));
    expect(loadEntryDraft()?.fields).toMatchObject({ sleep: 3, nightmares: false });
  });

  it("preserves the flag in backups, JSON, CSV and legacy backup-to-CSV conversion", () => {
    const marked = entry({ sleep_quality: 1, has_nightmares: true });
    expect(toRecord(marked, names)).toMatchObject({ sleep: "poor", nightmares: true });
    expect(toRecord(entry({ sleep_quality: 1 }), names).nightmares).toBe(false);
    expect(JSON.parse(entriesToJson([marked], names))[0]).toMatchObject({ sleep: "poor", nightmares: true });
    expect(entriesToCsv([marked], names)).toContain(",neutral,poor,true,false,");
    const legacy = { ...toRecord(marked, names), nightmares: undefined };
    expect(recordsToCsv([legacy])).toContain(",neutral,poor,false,false,");
  });
});
