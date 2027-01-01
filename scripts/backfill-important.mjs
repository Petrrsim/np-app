// One-time migration of the old literal (!) note convention to the important flag.
// Uses the same authenticated, RLS-scoped history loader as the nightly backup.
import {current,exchange,history} from "./diary-store.mjs";
import { connect } from "./np-history.mjs";
import { decodeEntryNote } from "../src/lib/x-notes.ts";

const apply = process.argv.includes("--apply");
const batchSize = 100;
let stage = "sign in";

async function main() {
  const supabase = await connect();
  stage = "load complete decrypted history";
  const row=await current(supabase);
  const { entries } = history(row.data);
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
  const ids=new Set(pending.map(e=>e.id));
  for(const entry of row.data.tables.np_entries)if(ids.has(entry.id))entry.is_important=true;
  if(ids.size)await exchange(supabase,"save",row.revision+1,row.data);
  const updated=await current(supabase);
  if(updated.data.tables.np_entries.some(e=>ids.has(e.id)&&!e.is_important))throw Error();
  console.log("Backfill verified.");

}

main().catch(() => {
  // Do not leak diary text or credentials in CI logs, even on failure.
  console.error(`Backfill failed during: ${stage}. Safe to rerun.`);
  process.exitCode = 1;
});
