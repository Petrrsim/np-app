// Puts logs from the Drive backup (np-diary-backup.json) back into the app — for when logs went
// missing from Supabase. Dry run by default: compares the backup with the app and prints what it
// would do. Nothing is written without --apply.
//
//   node --env-file=.env.backup scripts/restore-from-backup.mjs path/to/np-diary-backup.json
//   node --env-file=.env.backup scripts/restore-from-backup.mjs path/to/np-diary-backup.json --apply
//
// Options:
//   --apply              write the missing logs (otherwise only report)
//   --limit N            restore at most N logs (oldest first) — try a few before a big run
//   --include-removed    also restore logs the backup marks `removed_from_app` (deleted in the app
//                        on purpose; skipped by default)
// Env: NP_EMAIL, NP_PASSWORD, SUPABASE_URL, SUPABASE_ANON_KEY; BACKUP_PASSPHRASE (asked if unset).
//
// Restores missing entries together in one revision, preserving existing records.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { toRecord } from "../src/lib/export.ts";
import { readArchive,decrypt, deriveKey, verifyKey } from "./backup-crypto.mjs";
import {current,history,exchange} from "./diary-store.mjs";
import { connect } from "./np-history.mjs";
import { activityKeyFor, content, planRestore, resolveLists, restoreRows } from "./restore-plan.mjs";

// ---------- args ----------

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const input = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--limit");
const APPLY = flag("--apply");
const INCLUDE_REMOVED = flag("--include-removed");
const LIMIT = option("--limit") === undefined ? Infinity : Number(option("--limit"));
if (!input || !(LIMIT > 0)) {
  console.error("Usage: node --env-file=.env.backup scripts/restore-from-backup.mjs <backup.json> [--apply] [--limit N] [--include-removed]");
  process.exit(1);
}

// ---------- backup ----------

const file = JSON.parse(readFileSync(input, "utf8"));
let passphrase = process.env.BACKUP_PASSPHRASE;
if (!passphrase) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  passphrase = await rl.question("Backup passphrase: ");
  rl.close();
}
const backup=readArchive(file,passphrase);
const key = deriveKey(passphrase, backup.kdf);
if (!verifyKey(key, backup.check)) {
  console.error("Wrong passphrase.");
  process.exit(1);
}
const backupLogs = backup.logs.map(({ note_encrypted, ...r }) => ({
  ...r,
  note: note_encrypted ? decrypt(key, note_encrypted) : "",
}));

// ---------- compare ----------

const supabase = await connect();
let row;
const load = async () => {
  row=await current(supabase);
  const { entries, names, lists } = history(row.data);
  return { records: entries.map((e) => toRecord(e, names)), lists };
};
const before = await load();
const plan = planRestore(backupLogs, before.records, { includeRemoved: INCLUDE_REMOVED });
const todo = plan.missing.slice(0, LIMIT);
const maps = resolveLists(todo, before.lists);

const label = (l) => `#${l.id} ${l.date} ${l.created_at.slice(11, 16)}`;
console.log(`Backup ${input}: ${backupLogs.length} logs (updated ${backup.updated_at}). App: ${before.records.length} logs.`);
console.log(`  in the app with the same id     ${plan.present.length}${plan.differs.length ? ` (${plan.differs.length} edited since the backup — app version kept)` : ""}`);
console.log(`  already restored earlier        ${plan.alreadyRestored.length}`);
console.log(`  deleted in the app on purpose   ${plan.skippedRemoved}${plan.skippedRemoved && !INCLUDE_REMOVED ? " (skipped; --include-removed to restore)" : ""}`);
console.log(`  only in the app (newer)         ${plan.onlyInApp}`);
console.log(`  MISSING from the app            ${plan.missing.length}${todo.length < plan.missing.length ? ` (restoring the oldest ${todo.length}: --limit)` : ""}`);
for (const { backup: b } of plan.differs.slice(0, 10)) console.log(`    edited: ${label(b)}`);
for (const l of todo.slice(0, 20)) console.log(`    missing: ${label(l)}`);
if (todo.length > 20) console.log(`    … and ${todo.length - 20} more`);
const { toCreate } = maps;
for (const [kind, list] of Object.entries(toCreate)) {
  if (list.length) console.log(`  ${kind} to create (hidden): ${list.join(", ")}`);
}

if (todo.length === 0) {
  console.log("Nothing to restore.");
  process.exit(0);
}
if (!APPLY) {
  console.log(`\nDry run — nothing was written. Re-run with --apply to restore ${todo.length} logs.`);
  process.exit(0);
}

// ---------- apply ----------

const d=row.data,t=d.tables;
function add(table,fields){
 const counters=d.counters??={};
 const id=counters[table]=(counters[table]??t[table].reduce((n,r)=>Math.max(n,r.id),0))+1;
 t[table].push({...fields,id,user_id:d.owner});
 return id;
}
const keys=t.np_activities.map(a=>a.key);
for(const label of toCreate.activities){
 const key=activityKeyFor(label,keys);
 keys.push(key);
 add("np_activities",{key,label,icon:"activity",hidden:true,position:null});
 maps.activity.set(label.toLowerCase(),key);
}
for(const [table,list,map] of [["np_people",toCreate.people,maps.person],["np_markers",toCreate.markers,maps.marker]]){
 for(const name of list)map.set(name.toLowerCase(),add(table,{name,hidden:true,position:null,note:"",romantic:false,vibe:null,note_updated_at:null}));
}
for(const log of todo){
 const r=restoreRows(log,maps);
 const entry_id=add("np_entries",{entry_date:r.save.entry_date,note:r.save.note,...r.update});
 for(const a of r.activities)add("np_entry_activities",{entry_id,...a});
 for(const p of r.people)t.np_entry_people.push({entry_id,user_id:d.owner,...p});
 for(const marker_id of r.markers)t.np_entry_markers.push({entry_id,user_id:d.owner,marker_id});
}
await exchange(supabase,"save",row.revision+1,d);
const done=todo.length;
// ---------- verify ----------

const after = await load();
const check = planRestore(todo, after.records, { includeRemoved: true });
const wrong = check.alreadyRestored.filter(({ backup: b, live }) => content(b) !== content({ ...live, id: b.id }));
const notFound = check.missing.length;
if (notFound || wrong.length) {
  console.error(`Check FAILED: ${notFound} restored logs not found, ${wrong.length} differ from the backup.`);
  for (const { backup: b } of wrong.slice(0, 10)) console.error(`    differs: ${label(b)}`);
  process.exit(1);
}
console.log(`Restored ${done} logs; all match the backup (note, metrics, time, sleep and tags).`);
console.log("The next nightly backup will add them under their new ids; the old ids stay in the file.");
