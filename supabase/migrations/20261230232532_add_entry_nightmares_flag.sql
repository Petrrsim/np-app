-- Optional sleep detail. Existing logs remain unflagged; no notes or legacy functions are touched.
alter table public.np_entries
  add column has_nightmares boolean not null default false,
  add constraint np_entries_nightmares_require_poor_sleep
    check (not has_nightmares or sleep_quality is not distinct from 1);
