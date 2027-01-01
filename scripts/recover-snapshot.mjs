import { readFileSync, writeFileSync } from "node:fs";
import { unpack } from "./snapshot.mjs";
const [, , file, destination]=process.argv;
try {
  const snapshot=unpack(readFileSync(file,"utf8"),process.env.BACKUP_PASSPHRASE);
  console.log("Verified",snapshot.tables.np_entries.length,"entries from",snapshot.created);
  if(destination) writeFileSync(destination,JSON.stringify(snapshot),{flag:"wx",mode:0o600});
} catch {
  console.error("Recovery failed. Check file, passphrase and output path.");
  process.exitCode=1;
}
