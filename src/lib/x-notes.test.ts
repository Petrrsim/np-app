import { describe, expect, it } from "vitest";
import { entry } from "@/test/fixtures";
import type { XNote } from "@/types/db";
import {
  comparableBackupNote, decodeBackupNote, decodeEntryNote, encodeEntryNote,
  entrySearchText, hasXMarker, portableNote, restoreEntryNote, savedXNotes,
  validateXNotes, xHistoryByPerson,
} from "@/lib/x-notes";
import { entriesToJson, toRecord } from "@/lib/export";

const a: XNote = { personId: 7, name: "Person A", text: "First observation" };
const b: XNote = { personId: 9, name: "Person B", text: "Second observation\nwith diacritics: příklad" };

describe("person-specific X observations", () => {
  it("preserves ordinary and malformed legacy notes", () => {
    for (const note of ["", "Normal diary", "NP_ENTRY_X_V1\nnot JSON"]) {
      expect(decodeEntryNote(encodeEntryNote(note, []))).toEqual({ note, xNotes: [] });
    }
  });

  it("keeps observations separate from the ordinary note and from each other", () => {
    const raw = encodeEntryNote("Main note", [a, b]);
    expect(decodeEntryNote(raw)).toEqual({ note: "Main note", xNotes: [a, b] });
    expect(entrySearchText(entry({ comment: "Main note", xNotes: [a, b] }))).toContain(b.text);
  });

  it("indexes only explicitly attributed notes, newest first", () => {
    const first = entry({ id: 11, entry_date: "2026-01-01", created_at: "2026-01-01T10:00:00Z", xNotes: [a] });
    const recent = entry({ id: 12, entry_date: "2026-01-02", created_at: "2026-01-02T10:00:00Z", xNotes: [a, b] });
    const old = entry({ id: 13, entry_date: "2026-01-03", people: [{ person_id: 7, np: 1 }], markers: [1] });
    const index = xHistoryByPerson([first, old, recent]);
    expect(index.get(7)?.map((x) => x.entry.id)).toEqual([12, 11]);
    expect(index.get(9)?.map((x) => x.entry.id)).toEqual([12]);
    expect(index.has(1)).toBe(false);
  });

  it("validates a newly selected X marker without attributing blanks", () => {
    const blank = { ...a, text: "   " };
    expect(savedXNotes([blank, b])).toEqual([b]);
    expect(validateXNotes([blank], [{ person_id: 7 }], true)).not.toBeNull();
    expect(validateXNotes([a], [{ person_id: 9 }], true)).not.toBeNull();
    expect(validateXNotes([a], [{ person_id: 7 }], true)).toBeNull();
    expect(validateXNotes([], [], false)).toBeNull();
    expect(hasXMarker([1], [{ id: 1, name: " X ", hidden: false, position: null }])).toBe(true);
  });

  it("round-trips the portable encrypted backup payload across changed person IDs", () => {
    const raw = encodeEntryNote("Main", [a, b]);
    const archived = { personId: null, name: "Deleted", text: "Archived observation" };
    const e = entry({ comment: raw });
    const nameOf = (id: number) => id === 7 ? "Renamed A" : "Person B";
    const portable = portableNote(e, nameOf);
    const decoded = decodeBackupNote(portable);
    expect(decoded.xNotes[0]).toEqual({ person: "Renamed A", attached: true, text: a.text });
    expect(decodeEntryNote(restoreEntryNote(portable, new Map([["renamed a", 107], ["person b", 109]]))).xNotes)
      .toEqual([{ personId: 107, name: "Renamed A", text: a.text }, { ...b, personId: 109 }]);
    const withArchive = portableNote(entry({ comment: "", xNotes: [archived] }), nameOf);
    expect(decodeEntryNote(restoreEntryNote(withArchive, new Map())).xNotes).toEqual([archived]);
    expect(comparableBackupNote(portable)).toContain("renamed a");
  });

  it("does not put X text into plaintext backup metadata and exports readable JSON", () => {
    const names = { person: () => a.name, activity: (v: string) => v, marker: (v: number) => String(v) };
    const e = entry({ comment: "Main", xNotes: [a] });
    const { note, ...metadata } = toRecord(e, names);
    expect(note).toContain(a.text);
    expect(JSON.stringify(metadata)).not.toContain(a.text);
    const exported = JSON.parse(entriesToJson([e], names))[0];
    expect(exported.note).toBe("Main");
    expect(exported.x_notes[0].text).toBe(a.text);
  });
});
