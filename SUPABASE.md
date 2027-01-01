# NP App — production Supabase contract

Updated 2027-01-01. The old relational diary schema is retired. The migration was verified against
the full original data before switching clients. After verified encrypted recovery, the old 15 SQL
relations and their obsolete functions/triggers were removed. The active account and ciphertext were
preserved. Historical SQL files and the one-time migration scripts are records only; do not rerun
them on production.

## Active data model

One public application table, `public.np_diary_encrypted`, one row per owner:

| Column | Type | Meaning |
| --- | --- | --- |
| owner | uuid, primary key referencing auth.users | Account identifier |
| revision | bigint | Monotonically increasing version; stale writes fail |
| iv | text | Base64 random 96-bit AES-GCM nonce |
| body | text | Base64 authenticated ciphertext of the full snapshot |

RLS enabled. No anon/authenticated direct table privileges. Only the server uses the service role
to read/write the row. Auth and storage infrastructure are separate and must not be removed.
The encrypted JSON has format `np-full-v2`, owner, logical tables (entries, profile, activities,
markers, people, links, groups, challenges and join collections), sessions/events and optional ID
counters. Legacy `np_*` collection names are internal to that format, not physical SQL tables.
Sensitive text, numbers, dates and links are all encrypted. Account IDs, revision, nonce, size and
access metadata are not confidential diary payload. Never log the payload or key.

## API

- `diary`: verifies the signed-in non-anonymous user against the configured owner, derives
  per-owner AES-256-GCM key from existing `ENCRYPTION_KEY` using HKDF-SHA-256, binds owner and
  revision as authenticated data. `read` with revision 0 loads the entire snapshot; later revisions
  fetch only if newer. Protocol 2 clients may request `encoding: "gzip-base64"` for a smaller
  HTTPS response; the server's `patches: true` flag advertises support for `patch`. A patch
  includes the next revision, collection splices (start, remove count, added rows) and ID counters.
  The server must read/authenticate the exact previous revision, validate the resulting full
  snapshot and use the same atomic compare-and-set as `save`. The original JSON read and full
  `save` remain supported for backups and old clients. The AES-GCM format and key are unchanged.
  `draft` returns a distinct owner-scoped draft key. The server sees plaintext
  during processing; this is server-side encryption, not end-to-end encryption.
- `np-suggest`: private authenticated Remoof suggestions, no dependency on legacy tables.
  Do not publish or describe internal implementation.
- `save-entry`, `update-entry`, `decrypt-entries`, `remoof-session`: retired HTTP 410 endpoints,
  with JWT verification and no database access or secret use. Do not restore their old code.
- `webhook-proxy`, `collective-stats`: not used by current NP client; left untouched until
  external integrations can be confirmed. Unrelated projects/storage and Auth are not altered.

Clients use the vault adapters documented in CLAUDE.md. The server rejects stale writes; refresh
before retrying a failed or uncertain save, never overwrite a newer revision. Sync on focus,
reconnect and polling. Background downloads never block writes; stale responses are discarded
before applying. Initial diary read and draft-key retrieval run in parallel. No need for a Mac
helper. Drafts are separately encrypted locally; the diary remains memory-only in the browser.

## Backups and recovery

The scheduled workflow uses the authenticated diary API and independent backup passphrase.
Full encrypted V2 snapshots and encrypted cumulative archive are written to the existing Drive
folder and verified by reading back and decrypting in memory. See CLAUDE.md and the backup scripts.
The final pre-cleanup backup and recovery verification succeeded on 2027-01-01.
No historical table data remains in the live NP application relations; provider snapshots/WAL,
old Drive revisions, exported files, other services or provider logs may retain historical
material, subject to their own retention/access. Do not promise physical erasure.

Never put secrets, private suggestions code, plaintext diary content or backup contents into
public source, GitHub logs, test fixtures or artifacts. Preserve existing authentication and
backup credentials unless explicitly authorized to rotate.
