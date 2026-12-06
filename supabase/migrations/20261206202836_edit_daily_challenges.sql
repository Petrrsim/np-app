-- Allow owners to revise open challenges while preserving completed days.
grant update (title, minutes_per_day, start_date, duration_days, cheat_days_per_week, reward)
  on public.np_challenges to authenticated;
alter policy challenges_cancel on public.np_challenges
  with check ((select auth.uid()) = user_id);
alter policy challenges_cancel on public.np_challenges rename to challenges_update;

create function public.np_guard_challenge_edit() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (new.title, new.minutes_per_day, new.start_date, new.duration_days, new.cheat_days_per_week, new.reward)
    is not distinct from
    (old.title, old.minutes_per_day, old.start_date, old.duration_days, old.cheat_days_per_week, old.reward) then
    return new;
  end if;
  -- Allow one calendar day of timezone tolerance; the app uses the exact local date.
  if old.cancelled_at is not null or new.cancelled_at is not null
     or old.start_date + old.duration_days - 1 < (now() at time zone 'UTC')::date - 1
     or new.start_date + new.duration_days - 1 < (now() at time zone 'UTC')::date - 1 then
    raise exception 'Only open challenges can be edited.' using errcode = '23514';
  end if;
  if new.start_date is distinct from old.start_date then
    if new.start_date < (now() at time zone 'UTC')::date - 1 then
      raise exception 'Choose a new start date today or later.' using errcode = '23514';
    end if;
    if exists (select 1 from public.np_challenge_days d where d.challenge_id = old.id) then
      raise exception 'The start date is fixed once a check-in has been recorded.' using errcode = '23514';
    end if;
  end if;
  if exists (select 1 from public.np_challenge_days d where d.challenge_id = old.id
             and (d.day < new.start_date or d.day >= new.start_date + new.duration_days)) then
    raise exception 'The new dates must include all completed days.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.np_guard_challenge_edit() from public, anon, authenticated;
create trigger np_guard_challenge_edit before update on public.np_challenges
  for each row execute function public.np_guard_challenge_edit();

-- Serialize check-in insertion with schedule edits on the same parent row.
create function public.np_guard_challenge_checkin() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.np_challenges c
    where c.id = new.challenge_id and c.user_id = new.user_id
      and c.cancelled_at is null and new.day >= c.start_date
      and new.day < c.start_date + c.duration_days
    for share;
  if not found then
    raise exception 'Check-in is outside the open challenge schedule.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.np_guard_challenge_checkin() from public, anon, authenticated;
create trigger np_guard_challenge_checkin before insert on public.np_challenge_days
  for each row execute function public.np_guard_challenge_checkin();
