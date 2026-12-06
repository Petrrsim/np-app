import type { DecryptedEntry, EntryPerson, Marker, XNote } from "@/types/db";

const ENTRY_PREFIX = "NP_ENTRY_X_V1\n";
const BACKUP_PREFIX = "NP_BACKUP_X_V1\n";

export interface BackupXNote {
  person: string;
  attached: boolean;
  text: string;
}

export function isXNote(v: unknown): v is XNote {
  if (!v || typeof v !== "object") return false;
  const n = v as XNote;
  return (n.personId === null || (Number.isSafeInteger(n.personId) && n.personId > 0)) &&
    typeof n.name === "string" && typeof n.text === "string";
}

function isBackupXNote(v: unknown): v is BackupXNote {
  if (!v || typeof v !== "object") return false;
  const n = v as BackupXNote;
  return typeof n.person === "string" && typeof n.attached === "boolean" && typeof n.text === "string";
}

function decode<T>(raw: string, prefix: string, valid: (v: unknown) => v is T): { note: string; xNotes: T[] } {
  if (raw.startsWith(prefix)) {
    try {
      const parsed = JSON.parse(raw.slice(prefix.length));
      if (typeof parsed?.note === "string" && Array.isArray(parsed.xNotes) && parsed.xNotes.every(valid)) {
        return { note: parsed.note, xNotes: parsed.xNotes };
      }
    } catch { /* Old or malformed text is preserved verbatim. */ }
  }
  return { note: raw, xNotes: [] };
}

function encode<T>(note: string, xNotes: T[], prefix: string): string {
  return xNotes.length || note.startsWith(prefix) ? prefix + JSON.stringify({ note, xNotes }) : note;
}

// The existing encrypted note is an opaque string to the deployed edge functions. Store
// the private structured notes inside that string; do not introduce plaintext DB columns.
export const decodeEntryNote = (raw: string) => decode(raw, ENTRY_PREFIX, isXNote);
export const encodeEntryNote = (note: string, xNotes: XNote[]) => encode(note, xNotes, ENTRY_PREFIX);
export const decodeBackupNote = (raw: string) => decode(raw, BACKUP_PREFIX, isBackupXNote);

export function isXMarker(marker: Pick<Marker, "name">): boolean {
  return marker.name.trim().toLowerCase() === "x";
}

export function hasXMarker(ids: number[], markers: Marker[] | undefined): boolean {
  return !!markers?.some((m) => isXMarker(m) && ids.includes(m.id));
}

export function savedXNotes(notes: XNote[] = []): XNote[] {
  return notes.filter((n) => n.text.trim()).map((n) => ({ ...n, text: n.text.trim() }));
}

export function entrySearchText(entry: Pick<DecryptedEntry, "comment" | "xNotes">): string {
  return [entry.comment, ...(entry.xNotes ?? []).map((n) => n.text)].join("\n");
}

/** Canonical portable backup uses person names, because restored people may have new IDs. */
export function portableNote(
  entry: Pick<DecryptedEntry, "comment" | "xNotes">,
  nameOf: (id: number) => string,
): string {
  const { note, xNotes } = entry.xNotes === undefined
    ? decodeEntryNote(entry.comment ?? "")
    : { note: entry.comment ?? "", xNotes: entry.xNotes };
  const named = xNotes.map((n) => {
    const current = n.personId === null ? "" : nameOf(n.personId);
    const attached = n.personId !== null && !!current && current !== "#" + n.personId;
    return { person: attached ? current : n.name, attached, text: n.text };
  });
  return encode(note, named, BACKUP_PREFIX);
}

/** Restore only explicitly attributed notes, never infer from a marker or another person. */
export function restoreEntryNote(raw: string, people: Map<string, number>): string {
  const { note, xNotes } = decodeBackupNote(raw);
  return encodeEntryNote(note, xNotes.map((n) => {
    const personId = n.attached ? people.get(n.person.trim().toLowerCase()) : null;
    if (personId === undefined) throw new Error("Missing person for X note: " + n.person);
    return { personId, name: n.person, text: n.text };
  }));
}

export function comparableBackupNote(raw: string): string {
  const { note, xNotes } = decodeBackupNote(raw);
  return encode(note, xNotes.map((n) => ({ ...n, person: n.person.trim().toLowerCase() })), BACKUP_PREFIX);
}

export interface XHistoryItem {
  entry: DecryptedEntry;
  text: string;
}

export function xHistoryByPerson(entries: DecryptedEntry[]): Map<number, XHistoryItem[]> {
  const byPerson = new Map<number, XHistoryItem[]>();
  const newest = [...entries].sort((a, b) => b.entry_date.localeCompare(a.entry_date) ||
    b.created_at.localeCompare(a.created_at) || b.id - a.id);
  for (const entry of newest) {
    for (const n of entry.xNotes ?? []) {
      if (n.personId === null || !n.text.trim()) continue;
      const list = byPerson.get(n.personId) ?? [];
      list.push({ entry, text: n.text });
      byPerson.set(n.personId, list);
    }
  }
  return byPerson;
}

export function validateXNotes(notes: XNote[], people: Pick<EntryPerson, "person_id">[], required: boolean): string | null {
  const nonempty = savedXNotes(notes);
  if (required && !nonempty.some((n) => n.personId !== null && people.some((p) => p.person_id === n.personId))) {
    return "Add an X note for the person involved.";
  }
  return null;
}
