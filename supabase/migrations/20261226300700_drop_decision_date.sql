-- The decision for Christ now lives in member_milestones (20261226300600). Run this once the code
-- that writes it there is live: any date the old code saved in between is copied first.

insert into public.member_milestones (member_id, kind, achieved_on)
select id, 'decision', least(decision_date, private.church_today()) from public.members where decision_date is not null
on conflict (member_id, kind) do nothing;

alter table public.members drop column decision_date;
