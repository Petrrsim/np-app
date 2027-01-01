import type { Row, Snapshot } from "./vault-sync";

export type CollectionEdit = {
  collection: string;
  start: number;
  remove: number;
  rows: Row[];
};
export type SnapshotPatch = {
  edits: CollectionEdit[];
  counters: Record<string, number> | null;
};

// A single splice per collection handles the common append in O(history length)
// locally, while transmitting only new rows. Unchanged rows are never uploaded.
function editCollection(collection: string, before: Row[], after: Row[]): CollectionEdit | undefined {
  let start = 0;
  let end = before.length;
  let nextEnd = after.length;
  const same = (a: Row, b: Row) => JSON.stringify(a) === JSON.stringify(b);
  while (start < end && start < nextEnd && same(before[start], after[start])) start++;
  while (end > start && nextEnd > start && same(before[end - 1], after[nextEnd - 1])) {
    end--;
    nextEnd--;
  }
  if (start === end && start === nextEnd) return;
  return { collection, start, remove: end - start, rows: after.slice(start, nextEnd) };
}

/** Return null for an unexpected snapshot shape so the original full-save path remains available. */
export function makePatch(before: Snapshot, after: Snapshot): SnapshotPatch | null {
  const keys = Object.keys(before.tables);
  if (keys.length !== Object.keys(after.tables).length ||
      keys.some(k => !Object.hasOwn(after.tables, k))) return null;

  // Preserve all unknown legacy metadata; only these three fields can be patched.
  const metadata = (snapshot: Snapshot) =>
    Object.fromEntries(Object.entries(snapshot).filter(([k]) => !["tables", "sessions", "counters"].includes(k)));
  if (JSON.stringify(metadata(before)) !== JSON.stringify(metadata(after))) return null;

  const edits: CollectionEdit[] = [];
  for (const key of keys) {
    const edit = editCollection(key, before.tables[key], after.tables[key]);
    if (edit) edits.push(edit);
  }
  const sessions = editCollection("sessions", before.sessions, after.sessions);
  if (sessions) edits.push(sessions);
  return { edits, counters: after.counters ?? null };
}
