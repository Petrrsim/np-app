-- Daily challenges, private to the signed-in owner. No diary tables are changed.
create table public.np_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  minutes_per_day smallint not null check (minutes_per_day between 1 and 1440),
  start_date date not null,
  duration_days smallint not null check (duration_days between 1 and 365),
  cheat_days_per_week smallint not null default 0 check (cheat_days_per_week between 0 and 6),
  reward text not null default '' check (char_length(reward) <= 500),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  unique (id, user_id)
);
create index np_challenges_owner_idx on public.np_challenges(user_id, start_date);

create table public.np_challenge_days (
  challenge_id uuid not null,
  user_id uuid not null default auth.uid(),
  day date not null,
  completed_at timestamptz not null default now(),
  primary key (challenge_id, day),
  foreign key (challenge_id, user_id) references public.np_challenges(id, user_id) on delete cascade
);
create index np_challenge_days_owner_idx on public.np_challenge_days(user_id, challenge_id);

alter table public.np_challenges enable row level security;
alter table public.np_challenge_days enable row level security;
revoke all on public.np_challenges, public.np_challenge_days from public, anon, authenticated;
grant select, insert on public.np_challenges to authenticated;
grant update (cancelled_at) on public.np_challenges to authenticated;
grant select, insert, delete on public.np_challenge_days to authenticated;
grant select, insert, update, delete on public.np_challenges, public.np_challenge_days to service_role;

create policy challenges_read on public.np_challenges for select to authenticated
  using ((select auth.uid()) = user_id);
create policy challenges_create on public.np_challenges for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy challenges_cancel on public.np_challenges for update to authenticated
  using ((select auth.uid()) = user_id and cancelled_at is null)
  with check ((select auth.uid()) = user_id and cancelled_at is not null);

create policy challenge_days_read on public.np_challenge_days for select to authenticated
  using ((select auth.uid()) = user_id);
create policy challenge_days_complete on public.np_challenge_days for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and day <= (now() at time zone 'UTC')::date + 1
    and exists (
      select 1 from public.np_challenges c
      where c.id = challenge_id and c.user_id = (select auth.uid())
        and c.cancelled_at is null
        and day >= c.start_date and day < c.start_date + c.duration_days
    )
  );
create policy challenge_days_undo on public.np_challenge_days for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (select 1 from public.np_challenges c where c.id = challenge_id
      and c.user_id = (select auth.uid()) and c.cancelled_at is null)
  );
