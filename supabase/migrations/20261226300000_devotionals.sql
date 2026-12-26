-- Daily devotionals (roadmap 1.3, P7).
--
-- One devotional per church per day. Steps: draft -> review -> approved.
--   write    super_admin, pastor, administrator
--   approve  super_admin, pastor
-- An approved devotional can only be changed by someone who may approve, so what members read is
-- always what a pastor passed.
--
-- Publishing needs no job: members can read an approved devotional once its date has arrived in
-- Lagos (devotionals_read). There is no "published" status to set, so nothing can fail at midnight.
-- The timezone is written here, as in job_schedules (D7): organizations.timezone still defaults
-- to UTC, which would publish an hour late.
--
-- Members can't read ahead. Saving the next 7 days on the phone (1.6) needs its own rule.

create or replace function private.church_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Lagos')::date
$$;
revoke all on function private.church_today() from public, anon;
grant execute on function private.church_today() to authenticated, service_role;

create table public.devotionals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  devotional_date date not null,
  status text not null default 'draft' check (status in ('draft', 'review', 'approved')),
  topic text not null check (length(btrim(topic)) between 1 and 150),
  memory_verse_ref text check (length(memory_verse_ref) <= 100),
  memory_verse_text text check (length(memory_verse_text) <= 1000),
  bible_reading text check (length(bible_reading) <= 200),
  exhortation text check (length(exhortation) <= 20000),
  prayer_point text check (length(prayer_point) <= 3000),
  further_reading text check (length(further_reading) <= 500),
  -- Why a pastor sent it back. Cleared when it goes for approval again.
  review_note text check (length(review_note) <= 1000),
  created_by_profile_id uuid references public.profiles(id) on delete set null,
  updated_by_profile_id uuid references public.profiles(id) on delete set null,
  approved_by_profile_id uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint devotionals_one_per_day unique (organization_id, devotional_date),
  -- Only a draft may have gaps. Further reading is always optional.
  constraint devotionals_complete check (
    status = 'draft' or (
      nullif(btrim(memory_verse_ref), '') is not null
      and nullif(btrim(memory_verse_text), '') is not null
      and nullif(btrim(bible_reading), '') is not null
      and nullif(btrim(exhortation), '') is not null
      and nullif(btrim(prayer_point), '') is not null))
);

-- Who wrote, changed and approved it is recorded here, never taken from the request.
create or replace function private.devotional_stamp() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := private.current_profile_id();
begin
  if tg_op = 'INSERT' then
    new.created_by_profile_id := me;
  else
    new.organization_id := old.organization_id;
    new.created_by_profile_id := old.created_by_profile_id;
    new.created_at := old.created_at;
  end if;
  new.updated_by_profile_id := me;
  if new.status = 'approved' then
    new.approved_by_profile_id := me;
    new.approved_at := now();
  else
    new.approved_by_profile_id := null;
    new.approved_at := null;
  end if;
  if new.status <> 'draft' then
    new.review_note := null;
  end if;
  return new;
end $$;

create trigger devotionals_stamp before insert or update on public.devotionals
  for each row execute function private.devotional_stamp();
create trigger devotionals_set_updated_at before update on public.devotionals
  for each row execute function public.set_updated_at();

alter table public.devotionals enable row level security;

create policy devotionals_read on public.devotionals for select to authenticated
  using (private.has_role(organization_id, '{super_admin,pastor,administrator}')
      or (status = 'approved'
          and devotional_date <= (select private.church_today())
          and private.in_org(organization_id)));
create policy devotionals_insert on public.devotionals for insert to authenticated
  with check (private.has_role(organization_id, '{super_admin,pastor}')
      or (status <> 'approved' and private.has_role(organization_id, '{administrator}')));
create policy devotionals_update on public.devotionals for update to authenticated
  using (private.has_role(organization_id, '{super_admin,pastor}')
      or (status <> 'approved' and private.has_role(organization_id, '{administrator}')))
  with check (private.has_role(organization_id, '{super_admin,pastor}')
      or (status <> 'approved' and private.has_role(organization_id, '{administrator}')));
-- An approved one has to go back to draft before it can be deleted.
create policy devotionals_delete on public.devotionals for delete to authenticated
  using (status <> 'approved' and private.has_role(organization_id, '{super_admin,pastor,administrator}'));

revoke all on public.devotionals from anon, authenticated;
grant select, insert, update, delete on public.devotionals to authenticated;
grant all on public.devotionals to service_role;
