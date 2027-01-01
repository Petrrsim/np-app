# Diary encryption — production status

The security staging plan was completed on 2027-01-01. The production backend now uses the
server-encrypted `np_diary_encrypted` table and private authenticated suggestion function,
with the existing `ENCRYPTION_KEY` and separate backup passphrase. The original 15 SQL
tables and obsolete database triggers/functions were removed only after encrypted recovery
verification. The four obsolete diary Edge Functions are retired (HTTP 410).

See [SUPABASE.md](SUPABASE.md) for the active contract and [CLAUDE.md](CLAUDE.md) for
maintenance, synchronization and backup instructions. The older staging/migration scripts and
SQL files are historical, not instructions to rerun against production.

Do not re-create the legacy tables, restore old endpoints, publish the private suggestions
source, or expose secrets. A production recovery needs a separately reviewed plan that protects
the latest encrypted revision. Historical provider backups and old Drive revisions may still
exist until their own retention expires; never delete unrelated data without explicit approval.
