-- Public forms for collecting members, visitors and new converts.
-- Staff create a form and share its link or QR code. People fill it in on their own phone, or an
-- usher fills it in for many people on one tablet. Every entry waits in a review queue; only an
-- approved entry becomes (or is linked to) a member record.
--
-- Like the other church tables, these have row level security on and no policies: the public form
-- and the dashboard reach them only from the server, with the service role.

-- New converts: the date of the decision for Christ (PRD 2.1 spiritual milestones).
alter table public.members
  add column if not exists decision_date date;

create table public.intake_forms (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  -- Public address: /f/<slug>. Short and hard to guess.
  slug text not null,
  title text not null,
  description text,
  -- Decides the status an approved entry gets: member -> active, visitor and new_convert -> visitor.
  form_type text not null,
  -- Extra questions on top of the fixed ones: [{ id, label, type, required, options }].
  questions jsonb default '[]'::jsonb not null,
  is_published boolean default false not null,
  closes_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint intake_forms_pkey primary key (id),
  constraint intake_forms_slug_key unique (slug),
  constraint intake_forms_form_type_check check (form_type in ('member', 'visitor', 'new_convert')),
  constraint intake_forms_questions_check check (jsonb_typeof(questions) = 'array'),
  constraint intake_forms_organization_id_fkey foreign key (organization_id) references public.organizations(id) on delete cascade,
  constraint intake_forms_branch_id_fkey foreign key (branch_id) references public.branches(id) on delete set null,
  constraint intake_forms_created_by_fkey foreign key (created_by) references public.profiles(id) on delete set null
);

create table public.intake_submissions (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  form_id uuid not null,
  first_name text not null,
  last_name text not null,
  phone text,
  email text,
  gender text,
  area text,
  heard_about text,
  prayer_request text,
  -- Answers to the form's extra questions, keyed by question id.
  answers jsonb default '{}'::jsonb not null,
  -- 'link' when someone filled it in themselves, 'kiosk' when an usher entered it.
  source text default 'link' not null,
  status text default 'pending' not null,
  -- The member this entry became (approved) or matched (duplicate).
  member_id uuid,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  constraint intake_submissions_pkey primary key (id),
  constraint intake_submissions_status_check check (status in ('pending', 'approved', 'duplicate', 'rejected')),
  constraint intake_submissions_source_check check (source in ('link', 'kiosk')),
  constraint intake_submissions_gender_check check (gender is null or gender in ('male', 'female')),
  constraint intake_submissions_contact_check check (phone is not null or email is not null),
  constraint intake_submissions_answers_check check (jsonb_typeof(answers) = 'object'),
  constraint intake_submissions_organization_id_fkey foreign key (organization_id) references public.organizations(id) on delete cascade,
  constraint intake_submissions_form_id_fkey foreign key (form_id) references public.intake_forms(id) on delete cascade,
  constraint intake_submissions_member_id_fkey foreign key (member_id) references public.members(id) on delete set null,
  constraint intake_submissions_reviewed_by_fkey foreign key (reviewed_by) references public.profiles(id) on delete set null
);

create index intake_forms_organization_id_idx on public.intake_forms (organization_id);
create index intake_submissions_form_status_idx on public.intake_submissions (form_id, status, created_at desc);
create index intake_submissions_organization_status_idx on public.intake_submissions (organization_id, status);

create trigger intake_forms_set_updated_at before update on public.intake_forms
  for each row execute function public.set_updated_at();

alter table public.intake_forms enable row level security;
alter table public.intake_submissions enable row level security;
