@AGENTS.md

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **Production status (2027-01-01):** Next.js single-owner diary. All sensitive NP data is stored in
> one authenticated, server-encrypted snapshot. The 15 legacy SQL tables have been permanently retired.
> See [SUPABASE.md](SUPABASE.md) for the current backend contract. Do not recreate the old tables or
> use the retired endpoints. Seven screens (New Entry, History, Dashboard, People, Remoof, Challenges,
> Settings) + login.

## What NP means

**NP stands for Neural Performance** — the user's overall indicator of their state, not a single slider or a clinical measure. It is the combination of the numerical values that describe how the person is doing. High NP typically means high overall life energy: good mood, high energy (the opposite of tiredness), high flow (how smoothly situations connect during a given day), and a greater chance of success. These are subjective observations in the diary, not a guarantee of success or an objective measurement of someone else. The app does not define a universal mathematical NP formula; feature-specific estimates must be labeled as such.

## NP rewind / anniversary reminders

The Rewind button beside Settings always opens a read-only three-day lookback centered on today's month/day one calendar year earlier. Every log in that window is shown, including notes, X notes, ratings and links to the original History entries; empty days are labeled. One-, two- and three-year lookbacks are always available as selectable tabs, including when no warning thresholds are met. Warnings only affect the number badges and highlighting, not access to historical logs. The header icon highlights and displays the actual year number(s), not the count of warnings (e.g. 1 and 3 simultaneously). Opening the dialog always starts on the one-year window.

`src/lib/anniversaries.ts` computes three calendar-day windows (the exact day in each earlier year, one day before and one day after; Feb 29 clamps to Feb 28). Warning 1 triggers if ANY log in the one-year window has an individual Mood, Energy or Flow rating ≤3. Warning 2 triggers if any log in the two-year window has one of those ratings ≤2. Warning 3 triggers if any log in the three-year window has one of those ratings =1. Missing or invalid ratings (including 0) are ignored; legacy numeric strings are accepted. Success, sleep, activities and people are not included in the warning thresholds. Individual low ratings are not averaged away by other ratings or logs, and the particular ratings that trigger each warning are highlighted in the log cards. The adjacent days give one day's advance notice and context afterward. The local calendar day refreshes on focus, visibility and periodically while open. `src/lib/anniversaries.test.ts` covers these rules and date boundaries.

`src/components/anniversary-alerts.tsx` subscribes to the existing cached, decrypted `useEntries` history inside the protected header; it adds no DB schema, network service, plaintext storage or push notifications. The indicator works when the authenticated app is open. Do not send note content outside the existing private diary path. Reminders are for reflection rather than a prediction of recurrence.

## Skills

- **senior-fullstack** ([.claude/skills/senior-fullstack/](.claude/skills/senior-fullstack/)) — use for web-app
  development work (scaffolding features, architecture/design patterns, dev workflows, code-quality analysis).
  Invoke it (`/senior-fullstack`) before starting any non-trivial fullstack build.

## Commands

- `npm run dev` — start the Next.js dev server (Turbopack).
- `npm run build` — production build (runs TypeScript checks; fails on type errors).
- `npm start` — serve the production build.
- `npm run lint` — run ESLint (`eslint-config-next`).

- `npm test` — run the Vitest suite once (`npm run test:watch` to keep it running).

Tests cover pure logic, encryption, synchronization and backup recovery: `src/lib/{stats,detective,search,people,entry-important,challenges,x-notes,remoof-view}.test.ts` and
`scripts/{restore-plan,diary,snapshot}.test.mjs` and `src/lib/diary-sync.test.ts`, with a `DecryptedEntry` factory in [src/test/fixtures.ts](src/test/fixtures.ts)
(config: [vitest.config.mts](vitest.config.mts), which maps the `@/` alias). Add a test when changing
those files — especially the dip / baseline / scoring / lag-effect thresholds and the People web
layout / group tree.

**Seeing a UI change:** every app page is behind login. For a visual check, add a *temporary* route
outside `(protected)` that renders the page inside its own `QueryClientProvider` with the query keys
(`PEOPLE_KEY`, `ENTRIES_KEY`, …) pre-seeded with fake data (seed in a `useEffect` to avoid a hydration
mismatch), screenshot it at 360 / 390 px and desktop, then delete the route — never commit it.

**Stale CSS in dev:** after editing theme tokens in `globals.css`, Turbopack's persistent cache
(`.next/dev/cache`) can keep serving the old CSS even across restarts (new `--*` tokens and
their utilities missing; `npm run build` is fine). Stop the dev server, `rm -rf .next/dev/cache`,
then start it again.

## Stack

Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + Supabase + TanStack Query.

- **Next.js 16 has breaking changes** vs. older versions — see the imported `@AGENTS.md` note and consult
  `node_modules/next/dist/docs/` before writing framework code.
- **Tailwind v4** is CSS-first: theme tokens live in [src/app/globals.css](src/app/globals.css) via
  `@import "tailwindcss"` + `@theme`, not a `tailwind.config.ts`.

## Project structure

Everything below is standard Next.js infrastructure — there are no leftovers from the old Vite app.

```
src/
  app/
    layout.tsx · providers.tsx · globals.css   root shell (light theme, QueryClient + AuthProvider, Toaster, theme)
    icon.png · apple-icon.png                  tab favicon (192px) + iOS home-screen icon (180px), resized
                                               from media/np_logo.png (file-convention icons, no <link> code)
    login/page.tsx                             bare login screen (signInWithPassword)
    privacy/page.tsx                           public privacy policy (needed by the Google OAuth consent screen)
    (protected)/                               route group behind <AuthGate> + <AppHeader>
      layout.tsx · page.tsx (New Entry, "/") · history/page.tsx · dashboard/page.tsx ·
      people/page.tsx · detective/page.tsx · challenges/page.tsx · settings/page.tsx
  components/
    ui/             shadcn-style primitives (button, card, input, textarea, slider, dialog,
                    alert-dialog, popover, sonner)
    *.tsx           features: app-header, np-logo, auth-gate, entry-form, entry-fields,
                    metric-slider, success-buttons, level-tiles, sleep-picker,
                    activity-picker, people-picker, marker-picker, entry-card,
                    edit-entry-dialog, delete-entry-button, date-picker
    dashboard/      trend-card (chart controls) · trend-chart (hand-built SVG chart) ·
                    stat-tiles (Mood/Energy/Flow tiles) · year-heatmap (daily calendar) ·
                    insights (weekday / success / tag / sleep / ripple-effect cards)
    people/         people-web (SVG "web" of people, connections, group halos) · use-pan-zoom (map pan/zoom) · groups-section (nested
                    group cards + group editor) · people-list ("Everyone", search, Arrange) · person-sheet
                    (profile dialog: stats, note, groups, connections, hide/delete) · add-person-dialog ·
                    group-chip · person-avatar · heart (romantic toggle / mark) · tone (connection tone pill / tiles / legend)
    detective/      now-card (dip status + look-back start) · feeling-card (own words + signal lists) ·
                    mood-strip (weekly bars) · sources-card (ranked logs / one week) · people-card ·
                    dips-card · year-ago-card
    settings/       list-manager (add/rename/icon/hide/delete for activities / markers) · data-card (CSV/JSON
                    export) · account-card (email, change password, sign out)
  contexts/         auth-context.tsx (useAuth)
  hooks/            use-stored-state.ts (localStorage-backed useState for per-browser UI prefs)
                    use-entries.ts (list/create/update/delete incl. activities, people, markers,
                    latest metrics, sleep-logged-on; usePeople/useMarkers lists + create)
                    use-lists.ts (useActivities/useActivityLookup/useCreateActivity; generic
                    useUpdateListItem/useDeleteListItem/useReorderList for activities/people/markers,
                    reorder also for person groups)
                    use-people.ts (People page: groups, connections, notes, create person;
                    usePeopleModel = everything the page shows, with lookups)
  lib/              supabase.ts (browser client), vault-transport.ts (diary transport), utils.ts (cn),
                    activities.ts (activity icon registry, key slugs, lookup), search.ts (History
                    note search + highlight, word-start signal terms), stats.ts (pure Dashboard
                    computations), detective.ts (pure Detective computations), people.ts (pure People
                    page logic: group colours + tree, connection tones, person stats, web layout),
                    export.ts (CSV/JSON backup), entry-draft.ts (unsaved New Entry draft in localStorage)
  types/            db.ts (shared domain types / DB contract)
  app/manifest.ts   web app manifest (home-screen install); icons in public/icon-192.png · icon-512.png
media/np_logo.png   app logo (imported via next/image static import in np-logo.tsx; source for the icons)
.env              Supabase connection (gitignored)        .env.example  template
CLAUDE.md         this file       AGENTS.md  Next.js 16 agent rules (imported above)
SUPABASE.md       current encrypted backend contract              README.md     project readme
supabase/migrations/   SQL for schema changes made after the rebuild (record; applied via Supabase)
next.config.ts · tsconfig.json · next-env.d.ts · eslint.config.mjs · postcss.config.mjs   tooling config
package.json · package-lock.json   dependencies          node_modules/  installed deps (gitignored)
.gitignore · .git/   version control                     .claude/       senior-fullstack skill
```

`.next/` (build cache, gitignored) regenerates on `npm run dev`/`build` and is safe to delete.
`public/` holds only the manifest icons (resized from `media/np_logo.png`, whose letters already sit
inside the maskable safe zone, so icon-512 doubles as the maskable icon). Manifest URLs don't get the
basePath automatically — `manifest.ts` prefixes `/np-app` itself for the Pages build.
`import-comments.mjs` / `probe-decrypt.mjs` are local one-off Supabase scripts, gitignored on purpose
(they hardcode the login email) — keep them out of the repo.

## Person-specific X notes

Marker X (trimmed, case-insensitive exact match) opens a separate dialog in New Entry and on adding it in History Edit. Choose a person, explicitly rate their NP and write an observation; the selected person is also tagged on the log. A log can contain several X notes, one per person. New X-tagged logs require a nonempty note; historical marker-only logs remain editable and no old X marker is automatically attributed to a person. Removing a tag with an attached note requires removing that note first. The New Entry draft retains unsaved observations in encrypted, owner-scoped localStorage like the ordinary note.

`src/lib/x-notes.ts` encodes structured X observations in the entry note (versioned `NP_ENTRY_X_V1` envelope) inside the encrypted diary snapshot; no separate DB column is used. `useEntries` decodes it into plain `comment` plus `xNotes`; shared log cards show the two separately, and History/Detective search both. People profiles show chronological X history, log date/time (when known), and links to `/history?entry=<id>`; Everyone shows counts, last date and an X-only filter. Person IDs are authoritative; archived observations retain their original name. Notes in nightly backups use a portable name-based versioned envelope inside the existing encrypted `note_encrypted` field, not plaintext metadata; restore remaps IDs by name, and CSV/JSON exports show X notes separately. Keep the pure codec free of runtime path aliases so Node backup scripts can import it.

## Important entries (`!`)

Added 2026-12-13. The `is_important` boolean is stored in the encrypted entry object and missing historical values default to false. The former physical SQL column has been retired.

- New Entry and Edit share a 24 × 24 px black `!` toggle in the Note header, right-aligned above the textarea. The original Sleep / Activities / People / Markers row remains four columns. Keep the mobile layout compact.
- History has an independent `!` pill after the Markers / People filter toggles. When active, it matches the persisted boolean only, not note punctuation. It combines with date, search and selected marker/person filters, updates chip counts and result count/empty message, and resets the chunked list on toggle. It defaults to off and stays visible even when the marker/person lists are empty.
- Legacy drafts without `important` restore as false. JSON/CSV and nightly backup records carry `important`; restore writes `is_important` and treats missing fields in older backups as false. The restore content comparison includes the flag, but the log identity fingerprint does not.
- **Backfill completed and verified on 2026-12-13:** [scripts/backfill-important.mjs](scripts/backfill-important.mjs) used the authenticated decrypted-history loader to match literal `(!)` in regular notes or X-note text. Scanned 4,985 logs, found 35 matches, flagged 34 new logs (1 was already flagged), verified all 35. Original note text was unchanged. No note plaintext or credentials were printed. The one-time push-triggered workflow [backfill-important.yml](.github/workflows/backfill-important.yml) also supports manual dispatch; do not rerun routinely, since it would re-flag matching legacy notes that the user later deliberately unflags. The script defaults to dry run without `--apply`. See [successful backfill run](https://github.com/Petrrsim/np-app/actions/runs/49164932094).
- Tests for flag-only drafts, export preservation and restore comparison live in `src/lib/entry-important.test.ts` and `scripts/restore-plan.test.mjs`.

## Nightmares

Poor sleep now reveals a compact, optional purple Nightmares pill in the shared Sleep picker. Fine, Good and Clear dismiss the New Entry dialog immediately as before; Poor keeps it open until Done, so the detail can be set. Changing/clearing sleep to anything other than Poor clears nightmares. The New Entry Sleep shortcut uses a purple dot when nightmares are flagged; the main layout stays fixed. History Edit uses the same contextual picker, and the previous-sleep hint shows nightmares when recorded earlier that day without copying them.

The separate rectangular Nightmare badge appears next to the existing sleep badge in shared entry cards (also in Rewind cards, without changing warning logic). History's independent Nightmares filter combines with date, note search, important, markers and people, and their counts reflect that filter. The `has_nightmares` boolean is stored inside the encrypted entry object and constrained to Poor sleep. Old logs and drafts are unflagged. JSON/CSV, nightly backup, and restore preserve it; older backup records default false. No note encryption/Edge Function changes.

## Architecture

A personal "diary" tool recording mood/energy/flow (sliders, 1–12), success (No −1 / Neutral 0 /
Yes 1), an optional sleep quality (Poor 1 / Fine 2 / Good 3), optional activities each rated
by feeling (Rough 1 / OK 2 / Great 3), optional people each rated by their NP / life energy (Low 1 / OK 2 / Great 3),
optional markers (user-defined tags), an independent important flag (`!`) and an encrypted note. Several logs
per day are normal (e.g. morning + afternoon). **New Entry** (`/`) always logs for today; **History**
lists logs newest→oldest with per-log edit/delete and six combinable filters: a calendar date,
a word search over notes, an important-only `!` toggle, a Nightmare filter, a marker filter and a person filter (chips with counts; a log must carry every selected
marker and include every selected person). The marker / person filters are collapsed behind
"Markers" / "People" toggle badges under the search (picked count on the badge); tapping one
opens its panel (one at a time, with Clear). Markers use chips; People uses the shared search-first
`PersonSelect` with up to five suggestions, sorted by the number of logs in the current date / note /
marker / important scope (saved order breaks ties). Each result shows its log count; selected people
appear as removable chips with counts, and all selected people must still match. Hidden people and
zero-count candidates remain searchable so historical filters are not restricted to visible people.

History search: client-side over the already-decrypted `comment` (no server query — notes are
encrypted at rest). Matching is case- and diacritic-insensitive and substring-based ("uz" finds
"Už"); matches are highlighted with `<mark>` in [entry-card.tsx](src/components/entry-card.tsx)
via the `highlight` prop. Helpers (`foldText`, `splitMatches`) live in
[src/lib/search.ts](src/lib/search.ts). Marker / person chip counts reflect the date + word + important + nightmares filters and the other chip filter.

History performance (~5k logs): the page folds all notes once on first search (not per
keystroke) and renders cards in chunks of 40 as you scroll (`EntryList` in the history page) —
never mount the whole list at once. The full history is prefetched after login
(`usePrefetchEntries` in `AuthGate`) and cached for 5 min (`entriesQuery`).

Dashboard (`/dashboard`): everything is computed client-side from the cached `useEntries` history
by pure functions in [src/lib/stats.ts](src/lib/stats.ts) (no extra queries). A range picker
(7D / 30D / 90D / 1Y / All, default 7D) scopes all of it. Top to bottom: Mood / Energy / Flow
average tiles (delta vs. the previous period of the same length + sparkline) → the chart card
(toggles: Mood / Energy / Flow lines, Success markers, per-metric moving-average "Trend" lines with a
7/30/90d window, zoom) → the selected log → Insights (weekday rhythm, wins vs. misses,
activities / people / sleep / markers cards that only appear when the range has that data, and the full-width
"Ripple effects" card) → the year heatmap at the very bottom. Ripple effects (`lagFactors` / `laggedEffects` in stats.ts): for every sleep level,
win/miss, activity, person and marker seen on ≥ 3 days in the range, the daily mean of the picked metric on
those days, the next day and 2 days on, minus all other days; a Welch t (`compareDays`) below `RELIABLE_T`
(2) shows the number faded as "could be chance". Rows sort by the clearest next-day effect; top 8, then
"Show all". Range-scoped like the other cards, so short ranges mostly show "–". Data quirks the code relies on: metrics can be decimals or numeric strings
(`num()` coerces), ~640 old logs have no metrics at all (excluded from the chart via
`buildPoints`), and Flow only exists since mid-2025. The chart
([trend-chart.tsx](src/components/dashboard/trend-chart.tsx)) is a hand-built SVG, one column per
log (not per day), horizontally scrollable with zoom levels; it **only renders the visible window
± overscan** (the "All" range is ~4.3k columns), so keep it windowed. Lines break and show a gap
pill when logs are > 10 days apart. Moving averages are trailing *calendar-day* windows
(7/30/90d) computed over the full history, then sliced to the range. Success ±1 shows as a
tinted column wash plus ✓/✗ (zoomed-out: ▲/▼) glyphs in a lane under the plot. Below it, just above the date axis, a sleep lane shows one mark per
*day* (the day's first log with sleep, centred over that day's columns): the sleep picker's moon icon
when zoomed in (≥ 15 px per log), else a tiny level meter (3 / 6 / 9 px bar); "Sleep" toggle next to
Success; the lane collapses when off or the range has no sleep. Clicking a point
(or ←/→ on the focused chart) shows that log's `EntryCard` below the chart. The year heatmap
([year-heatmap.tsx](src/components/dashboard/year-heatmap.tsx)) ignores the range picker: its own
year stepper + All/Mood/Energy/Flow picker (persisted), 12 Mon-first month grids, one cell per day
(daily mean via `dailyValues`), coloured on a diverging red↔blue scale (`--heat-*` tokens, 7 bins
in SDs) around *that year's* own average; tapping a day lists its logs below. Series colours are
the `--chart-mood/energy/flow` tokens — a CVD-validated set; don't swap in other hues casually.
`METRICS` references them as `var(--chart-x, #hex)`: keep the hex fallbacks — with a stale dev
CSS cache a missing token makes SVG strokes vanish (dots still show, lines don't).

Remoof (`/detective`) is an authenticated reflection feature. Automatic suggestions come from
the private `np-suggest` Edge Function. Keep the implementation and its logic out of public code,
documentation, logs, examples, screenshots and responses. Sessions and events are stored inside the
encrypted diary snapshot and sync on both devices. The app displays and manages the suggestions
without needing another device to be running. Do not call the retired `remoof-session` endpoint.

Form fields ([entry-fields.tsx](src/components/entry-fields.tsx), shared by New Entry and the
History edit dialog) in order: Mood, Energy, Flow sliders → Success → Sleep / Activities / People /
Markers button row → Note header (label left, compact black `!` toggle right) → Note textarea (placeholder "What's up bro?").

Sleep, Activities, People and Markers use four shortcuts (ExtrasBar in entry-fields.tsx),
in one row on phones and as a Details list on larger displays. In New Entry, each opens a separate
bounded dialog with a fixed header and Done button; the main form never grows when a picker
opens. History Edit retains its inline pickers. Buttons show the picked count (amber while a
pick still needs a rating); Sleep shows the logged level's icon + a colour dot. Sleep closes on
choosing or clearing a rating. People and Activities in New Entry show one rating card at a
time: adding a person/activity focuses its rating, picking a level returns to the selection view,
and tapping an existing selected item reopens its rating/removal card. Long lists may scroll
inside the dialog only, never on the New Entry page. Mobile dialogs follow the visual viewport
above the keyboard. X observations keep their existing separate editor; its New Entry button
sits in the Note header next to the compact important toggle instead of adding a row.

New Entry (new-entry-screen in globals.css) fills the available dynamic viewport beneath the
header and locks document scrolling only while this route is mounted. On phones the card is a
full-height, borderless surface with a compact title/date row, three colored metric sliders
using the Dashboard series colors, segmented Success, four optional-field shortcuts, a bounded
Note textarea and Save Entry at the bottom. On larger displays (800px and above) the workspace
uses a two-column layout aligned to the navigation's width (up to 992px): colored sliders and
Success on the left; Details list, Note and Save Entry on the right. Sliders show their current
value beside the label, with clean tracks and no numbers below. Short landscape windows also
use two columns, with the compact four-button shortcuts. Responsive
spacing distributes available height across the controls and the note stays bounded (56–89px
on regular portrait screens and 64–112px on laptops, reduced on short screens). Long notes
scroll within the textarea. The Note header keeps its compact ! and X controls. History Edit
retains its original sliders, Success tiles and inline pickers. Other routes keep normal
document scrolling.
New Entry remounts EntryFields after a save (formKey), closing any picker. No extra DB fields or
changes to draft/rating validation are involved.

New Entry behaviour:
- **Important flag (`!`)** — independent of markers; defaults to off, toggles on/off in New Entry and History Edit, is retained by unsaved drafts, and resets after saving. Keep the compact black symbol in the Note header, right-aligned with the textarea, not in `ExtrasBar`. The selected state uses a dark outline/tinted background and `aria-pressed`.
- **Unsaved drafts survive a reload** ([src/lib/entry-draft.ts](src/lib/entry-draft.ts)): the form is
  sealed with an owner-scoped draft key before writing to localStorage. The draft key is derived in
  the authenticated diary function, separate from the server diary key. Clear the draft on save,
  discard or sign-out. Do not store new plaintext diary data in localStorage.
- **Sliders carry over** from the most recent log (any day) via `useLatestMetrics`; the form shows a
  spinner until that resolves so sliders don't jump from the defaults (6). After saving, sliders keep
  the saved values; success resets to 0, sleep to `null`, nightmares to `false`, activities to `[]`, important to `false`, note to `""`.
- **Sleep is optional per log** — starts `null`; tapping the selected tile again or "Clear" unsets it.
  If an earlier log today already has sleep, the picker shows a "Logged today · …" hint
  (`useSleepLoggedOn`) but doesn't copy the value.
- **Activities are optional per log, any number** — choose chips, then rate each selected activity
  using Rough/OK/Great tiles. Saving is blocked (toast) until every picked activity is rated.
  The list lives in the DB (`np_activities`, managed on Settings): logs store the activity's
  `key` (slugged from the label on creation, never changes), so renaming / re-iconing is safe.
  Icons are names from `ACTIVITY_ICONS` in [src/lib/activities.ts](src/lib/activities.ts); render
  labels/icons via `useActivityLookup()` (unknown keys fall back to the key + a generic icon).
- **People are optional per log, any number** — like activities (pick people, then rate each
  person's NP with Low/OK/Great tiles; saving is blocked until all are rated), but the list lives
  in the DB like markers (`np_people`, via `usePeople`; managed on the People page and quick-added from New Entry). Stored in
  `np_entry_people` (merged into `DecryptedEntry.people`); resets to `[]` after saving. Colours reuse the `--feel-*` tokens; battery icons.
  `PersonSelect` (shared with the X dialog, History Edit and History People filter) is a compact search-first combobox, not a native dropdown.
  It shows up to five suggestions (or matching names) with no long scrolling list. Empty queries retain usage-based order
  (`rankByUse` in people.ts: most logged in the last 90 days, then overall, then saved order); search matches all available
  names case- and accent-insensitively, with partial words in any order and stronger matches first (`searchPeople` in search.ts).
  Enter / arrow keys / Escape work on desktop; tapping a result closes the suggestions and clears the query. Only eligible
  people are offered. In New Entry, the chooser opens already focused with visible suggestions; after rating, the
  suggestions are visible again. Typing a new name (1–40 characters, no case-insensitive exact duplicate
  including hidden or selected people) offers an explicit Add as a new person option. It uses the existing
  `useCreatePerson` mutation, immediately selects the saved person and opens their required NP rating
  card. Only the name is required; optional profile details can be edited on People. The new profile persists
  independently of saving or discarding the entry. Selected people appear as compact rating chips and one
  focused rating card; History Edit retains the separate NP rating cards below and its original search behavior.
  History filters and X observation selection retain their original behavior.
- **Markers are optional per log, any number** — toggle chips ([marker-picker.tsx](src/components/marker-picker.tsx)).
  The list lives in the DB (`np_markers`, via `useMarkers`; added in Settings). Entries reference
  markers by id (`DecryptedEntry.markers: number[]`, from `np_entry_markers`). Markers reset to `[]` after saving.

Settings (`/settings`, gear icon in the header — sign out lives here now): one card each for
Activities and Markers (add, ↑/↓ reorder, rename, change icon for activities, hide/show,
delete), a link card to the People page (people are managed there), plus Data (CSV/JSON export of
the full decrypted history) and Account (change password, sign out).
**Hidden** (`hidden` column on all three tables) = stays on past logs, History filters and the
Dashboard, but isn't offered in the New Entry / Edit pickers — unless already on the log being
edited. **Delete** is permanent and removes the item from every log (people/markers cascade;
activities have no FK, so `useDeleteListItem` deletes their `np_entry_activities` rows first);
the confirm dialog shows the usage count and offers "Hide instead". Usage counts come from the
cached `useEntries` history.
**Order**: all three lists sort by `position` (nulls last), then `id` — the pickers, History
filters, Settings and the People page all follow it. `useReorderList` writes only the rows whose position changed
and reorders the cache optimistically; new items start with `position` null (= end of the list).
In Settings (and the People page's "Arrange"), hidden items sit below the visible ones and only
move within their group.

People (`/people`, between Dashboard and Detective; icon on phones): where people are added and
managed (no longer in Settings). Top to bottom: **Your web** — an SVG constellation
([people-web.tsx](src/components/people/people-web.tsx)): one disc per person (initials, tinted with
their first direct group's colour), connections as lines in their tone's colour (`--tie-positive /
--tie-neutral / --tie-negative`, dashed = neutral), groups as soft translucent halos (a hull path
stroked as wide as the halo). The layout is `layoutWeb` in [src/lib/people.ts](src/lib/people.ts): a
deterministic force-directed layout (same data → same picture, no randomness) where positive ties
pull closer than negative ones (`TONE_PULL`) and group members cluster, then fitted to the card
and tidied (everyone ≥ `gap` apart; connected people between `LINK_ROOM` = 1.3 and `LINK_REACH` = 2
gaps — a connection should look like closeness, yet its line must show and be tappable between the
two discs; nobody within `clearance` = disc + `LINE_CLEAR` of a line that isn't theirs; a final pass
only separates, so nobody is ever crowded); data changes glide people to their new spots (`useTween`). The web is a **map**: a window of
modest height (`webViewHeight`) over a bigger canvas (`webCanvas`: sized for everyone at the `gap`
spacing and shaped like the window, so it never gets denser, only bigger). Panning is native scrolling
(one finger / trackpad) plus mouse drag; zoom is pinch, trackpad pinch / Ctrl + wheel and the − / + /
"Show everyone" bar, anchored under the fingers / cursor (`usePanZoom` in
[use-pan-zoom.ts](src/components/people/use-pan-zoom.ts); `webZoom` gives the limits — it opens fitted
when that's ≥ 0.8×, else at 1×, centred). A mouse drag never counts as a click. The zoom bar only
shows when the web doesn't fit at 1× (`isMap`) or is zoomed in; then the web is fitted above a
`CONTROLS_STRIP` so the bar never covers anyone. Two size sets in
people-web.tsx: `WIDE` and `COMPACT` (< 560 px: smaller discs, halos, names). In a tall box
`layoutWeb`'s gravity is elliptical so the layout fills it. Group names avoid unrelated groups'
halos (`groupLabelSpot`'s `avoid`).
A filter row above the web ("Everyone" + top-level groups; a picked group's subgroups appear after it,
persisted as `np.people.web-group`) shows one group with its subgroups on its own. Tapping a person
focuses them (others fade; one ink ring marks them), tapping again or "Open" opens their profile;
tapping a line shows that connection. Connection names are **never drawn on the web** (by the user's
choice) — the focus bar under it shows them: for a person, their connections as chips (tone icon, name,
label) that jump to that person (`jump`: focus + `reveal` pans them into view + keyboard focus moves to
their node); for a line, both names (tappable) and its tone pill. Esc / ✕ clears the focus. **Groups** — cards per top-level
group with subgroups nested inside (any depth), direct members as chips, "+ subgroup" and edit on
each card, plus a "Not in a group" bucket; the group editor sets name, colour, "Inside" (parent),
members, sibling order and delete. Colours: `GROUP_COLORS` — 32, shown as a 4×8 grid, all ≥ 3.4:1 on
white and picked to be maximally distinct; no green / emerald / red / rose (those mean connection
tones). Keys are stored in the DB, so never rename or remove one; new groups get the next unused key
in `AUTO_ORDER` (consecutive colours far apart).
**Everyone** — the full list (note preview, groups, logs, latest NP) with search over names, notes
and groups and an "Arrange" mode (↑/↓ = the New Entry picker order). The **profile** dialog
([person-sheet.tsx](src/components/people/person-sheet.tsx), opened from anywhere; tapping a
connected person opens them with a back link) has rename, log stats from the cached history (logs,
last seen, average NP, NP on recent logs), the **note** (autosaves ~1 s after typing stops, on blur
and on close; serialized via mutation `scope`, optimistic cache update), **your own energy** with them
(`np_people.vibe`: Energizing / Neutral / Draining, `VIBE_LABELS`, same colours as connection tones;
tap the picked tile again to clear; no free text — by the user's choice), the **heart**
(`np_people.romantic`: there was some kind of romantic relationship; `HeartToggle` next to the name, also in
the Add dialog; shown as a small pink badge on the disc's upper-right edge on the web and a `HeartMark` after
the name in the list and focus bar; `--heart` token, [heart.tsx](src/components/people/heart.tsx)), group chips (with parent
path; dashed = in it through a subgroup; tapping adds them directly), connections (pick a person,
Negative / Neutral / Positive, optional name ≤ 80 chars; one connection per pair), and hide / delete
(delete also removes their note, memberships and connections).
Keep the profile name and 44 × 44 px Close button outside the scrolling body. The card follows
the visual viewport when the iPhone keyboard opens, pans or closes. Touch inputs use 16 px text
to avoid focus zoom. When testing, edit a long description, swipe both ways and close the card
with the keyboard still open. Reopen to check the saved text and the initial scroll position.
**Groups nest**: `np_person_groups.parent_id`; a group's people = its direct members + everyone in
its subgroups (`buildGroupTree().allMembers`, which also breaks bad loops/missing parents
defensively — the DB already rejects loops with a trigger). Deleting a group moves its subgroups up
into its parent (`useDeleteGroup`) and keeps its people. On the web an outer group's halo is
`NEST` px wider per level of subgroups, so nested groups read as rings within rings; group names are
placed by `groupLabelSpot` (above / below / beside a member, wherever they don't cover a person, a
name or another group's name) and sized by depth (top-level 11px, then 9.5px, then 8.5px);
top-level names sit `TOP_LABEL_GAP` px further out, just clear of their halo.
**Your energy on the web** is only a ring around each rated person in the vibe colour (energizing
glows; the same ring is on `PersonAvatar` via its `vibe` prop, in the list and profile). There's
deliberately no "You" node or you→person lines — the user is connected to everyone, so that adds noise.
The app header has five tabs: on phones (< `sm`) Dashboard, People and Detective show as icons —
check the nav still ends before the settings button at 360 px when adding anything there.

UI style: success, sleep and activity feeling are 3-tile pickers sharing one look — lucide icon,
tinted gradient + glow when selected, and a 3-segment bar (sleep/feeling = level meter, success =
position marker). No emojis. Once an activity is rated, its chip gets the same gradient + glow and
its card a tinted border/wash in the feeling colour; unrated picks stay neutral.
Light "paper & ink" theme (warm off-white page, white cards with `shadow-card`, near-black
primary matching the logo); scale colours use 600–700 shades so they read as text on white.
Colours are theme tokens in `globals.css` (`--success`, `--destructive`, `--sleep-poor/fine/good`,
`--feel-rough/ok/great`, `--tie-positive/neutral/negative` for People connections and your energy, `--heart` for the People heart;
SVG uses them as `var(--tie-x, #hex)` with fallbacks, like the chart colours). Sleep and activity feeling both render through `LevelTiles` /
`LevelBars` in `level-tiles.tsx`. `SuccessBadge` / `SleepBadge` / `ActivityBadge` / `PersonBadge` / `MarkerBadge` (exported from
the picker files) render shared log-card badges. Success is shown only for −1 / +1 (solid red / green);
neutral and missing success are omitted. Activities use tinted rounded rectangles, people use a
neutral avatar pill with a colour-coded NP label, and markers use a dashed outline. Sleep uses a sharp-cornered rectangle with a thicker left border, retaining its sleep-quality colours and moon icon.
Important entries show a black `!` badge next to the existing badges (`entry.is_important`). The badge row disappears when empty. These styles apply wherever `EntryCard` is rendered.

### Data flow (Supabase)

The current backend contract is [SUPABASE.md](SUPABASE.md). The only public application relation is
`np_diary_encrypted(owner, revision, iv, body)`. `owner` is the Auth UUID and `revision` is concurrency
metadata; the body is AES-256-GCM ciphertext of the complete snapshot, using the existing server secret
`ENCRYPTION_KEY` and per-owner key derivation. RLS is on and direct client table privileges are revoked.
The `diary` function verifies the user and configured owner, reads/saves the full logical snapshot,
and rejects stale writes and authentication/tag failures. All sensitive values, including numbers,
names, profile, challenges and Remoof sessions, are encrypted. This is server-side encryption, not E2EE.

Use `src/lib/vault-sync.ts`, `vault-transport.ts`, `vault-db.ts` and `vault-entries.ts`.
Existing `np_*` names in the client adapter are virtual snapshot collections, not SQL relations.
AuthGate loads the authenticated vault; reads use the in-memory snapshot, writes are serialized and
committed as a new revision. Focus, reconnect and periodic polling synchronize devices.
Protocol 2 reduces latency without changing the encrypted on-disk format: `read` optionally returns
gzip/Base64 snapshot data over HTTPS, and `patch` sends collection splices and counters instead of
the full history for a normal save. The server decrypts only the exact predecessor revision,
applies and validates the change, then encrypts and atomically commits the new snapshot. The older
JSON read/full-save protocol remains supported for backups and older clients; clients negotiate
patch support on read. Draft-key retrieval runs in parallel with the initial diary read. Background
network reads do not occupy the write queue; their responses are applied serially only when still
newer than the locally confirmed revision. Never acknowledge a save until the server confirms the
revision, and never retry an uncertain/stale save automatically. No persistent diary cache is added.
Never use Supabase `.from("np_entries")` or any other old SQL table. Never reintroduce plaintext
diary persistence or send diary details to third-party services. Never expose the server key,
service-role key, backup passphrase or private suggestion source. Use synthetic data for tests.
The 15 old SQL tables, the signup profile trigger, old n8n entry trigger and obsolete diary
database functions were removed in the applied Supabase migration `20270101202409_retire_legacy_diary_tables` on 2027-01-01, after verifying the encrypted backup. `save-entry`, `update-entry`, `decrypt-entries` and `remoof-session` return
HTTP 410 without accessing the database. Keep `diary` and `np-suggest` operational.

### State

- **TanStack Query** exposes cached reads of the authenticated in-memory vault. The client is configured in
  [src/app/providers.tsx](src/app/providers.tsx) (`staleTime: 30s`, `retry: 1`,
  `refetchOnWindowFocus: false`). Entry hooks live in [src/hooks/use-entries.ts](src/hooks/use-entries.ts)
  (`ENTRIES_KEY`); all mutations invalidate it.
- **Auth** — single user, email/password. [src/contexts/auth-context.tsx](src/contexts/auth-context.tsx)
  (`useAuth`) is mounted in `providers.tsx`; session persists + auto-refreshes (configured in
  [src/lib/supabase.ts](src/lib/supabase.ts)), so login is effectively one-time.
  [src/components/auth-gate.tsx](src/components/auth-gate.tsx) guards the `(protected)` group and
  redirects to `/login` when there's no session. No signup/multi-user.

### Conventions

- Path alias `@/*` → `src/*` ([tsconfig.json](tsconfig.json)). Prefer `@/...` over relative `../../` imports.
- Toast errors with `errorMessage(err, fallback)` from `@/lib/utils` — Supabase query errors are plain
  objects, not `Error`s, so `err instanceof Error ? … : fallback` hides the real reason.
- Shared domain types live in [src/types/db.ts](src/types/db.ts). Invariants: `SuccessStep` is the literal
  union `-1 | 0 | 1`; `SleepQuality` is `1 | 2 | 3` and always nullable (`sleep_quality` column,
  `smallint` with a 1–3 check; `null` = not logged); `ActivityFeeling` is `1 | 2 | 3` and never null
  on a saved row (unrated picks exist only as form-side `ActivityDraft`s); `DecryptedEntry` narrows
  `comment` to `string` and always has `activities` (`[]` when none); `SaveEntryPayload` requires
  `entry_date` (`yyyy-MM-dd`), `UpdateEntryPayload` targets by `id`. Both payloads and `EntryFieldsValue`
  use `important: boolean` and `nightmares: boolean`; persisted/decrypted entries use `is_important: boolean` and `has_nightmares: boolean`.

## Environment

[.env](.env) must define `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` —
[src/lib/supabase.ts](src/lib/supabase.ts) throws at import time if either is missing.

## Deployment

- **GitHub:** private repo `Petrrsim/np-app`, branch `main`.
- **Vercel:** Git-connected project; **every push to `main` deploys to production** (no manual step).
  The two `NEXT_PUBLIC_SUPABASE_*` vars are set in Vercel → Settings → Environment Variables; they're
  inlined at build time, so changing them requires a redeploy.
- **Domain:** https://np.pt-solutions.tech — DNS `CNAME np → cname.vercel-dns.com`. The app runs at the
  domain root (no `basePath`); Supabase Auth's Site URL points there.
- Run `npm run build` before pushing — a failed Vercel build leaves the previous deployment live.
- **GitHub Pages (second copy):** [.github/workflows/pages.yml](.github/workflows/pages.yml) also deploys
  every push to `main` to https://petrrsim.github.io/np-app/ (the repo is public for this). It builds with
  `GITHUB_PAGES=true`, which makes [next.config.ts](next.config.ts) do a static export (`out/`) with
  `basePath: "/np-app"`, `trailingSlash` and unoptimized images; Vercel builds without the flag. So keep the
  app static-exportable — no route handlers, proxy/middleware, server actions, `cookies()`, rewrites or
  dynamic routes without `generateStaticParams` — and use `next/link` / `useRouter` (never hardcoded
  `/...` URLs in `<a>` or `window.location`) so links get the base path. Check with
  `GITHUB_PAGES=true npm run build`. Supabase env comes from the `SUPABASE_URL` / `SUPABASE_ANON_KEY` repo secrets.

## Scheduled backup (Google Drive)

[.github/workflows/backup.yml](.github/workflows/backup.yml) runs nightly and on demand.
[scripts/backup-to-drive.mjs](scripts/backup-to-drive.mjs) signs in, obtains the complete current
snapshot from `diary` via [scripts/diary-store.mjs](scripts/diary-store.mjs), and writes:
- `NP Diary backups/np-diary-backup.json`, the cumulative log archive, encrypted in full
  (`np-archive-v2`). Merge by log ID; deleted entries remain marked `removed_from_app`.
- A timestamped `np-v2-*.json` full encrypted snapshot covering every active logical collection
  and Remoof session, including challenges, not just entries.

Both use AES-256-GCM with a key derived from the existing independent `BACKUP_PASSPHRASE` using
scrypt. The workflow downloads each uploaded file, verifies byte equality, decrypts in memory, and
compares its contents against the source. It fails on incomplete data or recovery mismatch. The [pre-cleanup](https://github.com/Petrrsim/np-app/actions/runs/53193986927) and [post-cleanup](https://github.com/Petrrsim/np-app/actions/runs/53194796206) runs verified live recovery and Remoof without printing content.
Never log decrypted data, suggestion output or credentials. Existing Drive revision history
may include pre-migration plaintext metadata; Supabase retention may also preserve older copies.
Do not delete those copies or unrelated storage without explicit approval.

Repo secrets remain `NP_EMAIL`, `NP_PASSWORD`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`BACKUP_PASSPHRASE`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`.
The OAuth scope is `drive.file`; the consent screen must remain In production.
Changing the app password requires updating `NP_PASSWORD`. Google OAuth setup:
[scripts/google-auth.mjs](scripts/google-auth.mjs).

**Recovery:** With the existing passphrase, `node --env-file=/private/backup.env scripts/recover-snapshot.mjs <full-snapshot.json>`
checks the full file offline with no plaintext output by default. An optional output path produces
readable JSON; protect it. The cumulative archive can be read by `scripts/decrypt-backup.mjs`
and restored through `scripts/restore-from-backup.mjs` (dry run unless `--apply`). Restore writes
through the authenticated encrypted diary path, not old tables. Full snapshot recovery is not a
destructive production restore; plan that separately and protect newer revisions.

## Daily Challenges

The protected `/challenges` page (trophy icon in the header) supports multiple parallel daily commitments, each with a start date, duration in days/weeks (1–365 days), minutes/day, 0–6 cheat days per seven-day block and optional reward. Check-ins are per local calendar date, with future dates disabled; past check-ins can be corrected until the final scheduled day. A cancellation archives the challenge and retains all check-ins. A partial final block allows floor(block length × weekly allowance / 7) skips. Each block must satisfy its own quota; no rollover between weeks. The achievement is derived from current challenge settings and stored dates, not a second mutable record. Open challenges can be edited with the shared creation form (title, minutes, duration, cheat allowance, reward; start date only before any check-in). The new schedule must include all check-ins and not end before today. Minutes shown are calculated at the current daily goal, not independently recorded actual minutes. It appears on completing the last day when every quota is met, or after the last day if it is an allowed skip. Corrections are allowed on that last day; completed/failed challenges are read-only thereafter. The page refreshes its calendar day on focus/visibility and its Supabase queries on reconnect/focus. `src/lib/challenges.ts` contains pure scoring rules tested by Vitest; `src/hooks/use-challenges.ts` uses user-scoped TanStack Query keys and logical collections in the encrypted vault. The Challenges JSON export is separate, but the complete encrypted V2 backup includes challenges and check-ins.

## Production security maintenance

See [SUPABASE.md](SUPABASE.md) and [SECURITY-STAGING.md](SECURITY-STAGING.md). The migration is complete;
the earlier staging scripts are historical and must not be rerun against production. The old
`webhook-proxy` and `collective-stats` endpoints were not part of the current NP app; keep them
unchanged pending confirmation of external dependencies. Leave the unrelated storage bucket alone.
The private suggestion function and its source never belong in the public repository.
