alter table public.np_entries add column if not exists is_important boolean not null default false;
