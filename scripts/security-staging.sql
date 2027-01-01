begin;
create table public.np_diary_encrypted (
 owner uuid primary key references auth.users(id),
 revision bigint not null check (revision between 1 and 9007199254740991),
 iv text not null, body text not null
);
alter table public.np_diary_encrypted enable row level security;
revoke all on public.np_diary_encrypted from public,anon,authenticated;
grant select,insert,update on public.np_diary_encrypted to service_role;
commit;
