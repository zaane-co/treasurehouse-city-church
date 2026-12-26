-- Spiritual milestones (roadmap 1.21, PRD 2.1): decision for Christ, water baptism, Holy Spirit
-- baptism, Foundation School started and finished, and ordination as a worker.
--
-- Decided 2026-12-26: Super Admins, Pastors and Administrators record and see them, in the
-- branches they cover; members see their own and can't change them. They have a table of their own
-- because finance officers and cell leaders may read members rows, and row rules can't hide one
-- column. members.decision_date moves here in the next migration, once the new code is live.

create table public.member_milestones (
  member_id uuid not null,
  kind text not null,
  -- Empty when it happened but nobody remembers the day.
  achieved_on date,
  recorded_by_profile_id uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint member_milestones_pkey primary key (member_id, kind),
  constraint member_milestones_kind_check check (kind in
    ('decision', 'water_baptism', 'spirit_baptism', 'foundation_started', 'foundation_finished', 'ordination')),
  constraint member_milestones_member_id_fkey foreign key (member_id) references public.members(id) on delete cascade,
  constraint member_milestones_recorded_by_fkey foreign key (recorded_by_profile_id) references public.profiles(id) on delete set null
);
create index member_milestones_recorded_by_idx on public.member_milestones (recorded_by_profile_id);

-- Who recorded it comes from the sign-in, not the request. The two refusals are read by
-- src/lib/milestones.ts, which turns them into a sentence.
create or replace function private.member_milestone_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.achieved_on > private.church_today() then
    raise exception 'milestone_in_future' using errcode = 'check_violation';
  end if;
  if new.kind in ('foundation_started', 'foundation_finished') and exists (
    select 1 from public.member_milestones o
     where o.member_id = new.member_id
       and ((new.kind = 'foundation_finished' and o.kind = 'foundation_started' and o.achieved_on > new.achieved_on)
         or (new.kind = 'foundation_started' and o.kind = 'foundation_finished' and o.achieved_on < new.achieved_on))
  ) then
    raise exception 'milestone_finish_before_start' using errcode = 'check_violation';
  end if;
  new.recorded_by_profile_id := coalesce(private.current_profile_id(), new.recorded_by_profile_id);
  new.updated_at := now();
  return new;
end;
$$;

create trigger member_milestones_stamp before insert or update on public.member_milestones
  for each row execute function private.member_milestone_stamp();

alter table public.member_milestones enable row level security;
revoke all on public.member_milestones from anon;

create policy member_milestones_staff on public.member_milestones for all to authenticated
  using (private.member_staff(member_id, '{super_admin,pastor,administrator}'))
  with check (private.member_staff(member_id, '{super_admin,pastor,administrator}'));
create policy member_milestones_own on public.member_milestones for select to authenticated
  using (member_id = (select private.current_member_id()));

insert into public.member_milestones (member_id, kind, achieved_on)
select id, 'decision', least(decision_date, private.church_today()) from public.members where decision_date is not null;
