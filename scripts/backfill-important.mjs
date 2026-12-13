// One-time migration of the old literal (!) note convention to the important flag.
// Uses the same authenticated, RLS-scoped history loader as the nightly backup.
import { connect, loadHistory } from "./np-history.mjs";
import { decodeEntryNote } from "../src/lib/x-notes.ts";

const apply = process.argv.includes("--apply");
const batchSize = 100;
let stage = "sign in";

async function main() {
  const supabase = await connect();
  stage = "load complete decrypted history";
  const { entries } = await loadHistory(supabase);
  const matching = entries.filter((entry) => {
    const { note, xNotes } = decodeEntryNote(entry.comment ?? "");
    return note.includes("(!)") || xNotes.some((x) => x.text.includes("(!)"));
  });
  const pending = matching.filter((entry) => !entry.is_important);
  console.log(`Scanned: ${entries.length}; matches: ${matching.length}; already flagged: ${matching.length - pending.length}; to flag: ${pending.length}.`);
  if (!apply) {
    console.log("Dry run only. Pass --apply to write flags.");
    return;
  }
  stage = "update flags";
  let changed = 0;
  for (let from = 0; from < pending.length; from += batchSize) {
    const ids = pending.slice(from, from + batchSize).map((entry) => entry.id);
    const { data, error } = await supabase.from("np_entries")
      .update({ is_important: true })
      .in("id", ids)
      .eq("is_important", false)
      .select("id");
    if (error) throw new Error("Update failed.");
    changed += data?.length ?? 0;
  }
  stage = "verify all matching flags";
  let verified = 0;
  for (let from = 0; from < matching.length; from += batchSize) {
    const ids = matching.slice(from, from + batchSize).map((entry) => entry.id);
    const { data, error } = await supabase.from("np_entries")
      .select("id, is_important")
      .in("id", ids);
    if (error || data?.length !== ids.length || data.some((row) => row.is_important !== true)) {
      throw new Error("Verification failed.");
    }
    verified += data.length;
  }
  console.log(`Newly flagged: ${changed}; verified: ${verified}/${matching.length}. Notes unchanged.`);
}

main().catch(() => {
  // Do not leak diary text or credentials in CI logs, even on failure.
  console.error(`Backfill failed during: ${stage}. Safe to rerun.`);
  process.exitCode = 1;
});
