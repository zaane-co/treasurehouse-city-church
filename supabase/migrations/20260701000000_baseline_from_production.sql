-- Baseline: the church database as it exists in production (project arrwlsxrcewyolyvvkpz).
-- Read from the live catalog on 2026-12-26 with read-only queries; nothing in production was changed.
-- Production was built in the Supabase dashboard, so this file was never run there: on 2026-12-26
-- it was recorded as applied in supabase_migrations.schema_migrations (npm run db:migrate does
-- this). Run it only to build a fresh, empty database.
-- From here on, database changes go through migrations only (roadmap P10).
--
-- Left out on purpose, because every Supabase project already has them: the auth, storage and
-- realtime schemas, the platform's own event triggers, and the default grants to anon,
-- authenticated and service_role.

create extension if not exists "pgcrypto" with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

-- Enum types (7)
create type public.attendance_status as enum ('present', 'absent', 'excused', 'guest');
create type public.church_role as enum ('super_admin', 'pastor', 'administrator', 'finance_officer', 'member');
create type public.event_rsvp_status as enum ('pending', 'going', 'not_going', 'waitlist');
create type public.giving_type as enum ('tithe', 'offering', 'donation', 'pledge', 'other');
create type public.member_status as enum ('visitor', 'active', 'inactive', 'transferred', 'deceased');
create type public.notification_channel as enum ('in_app', 'email');
create type public.notification_status as enum ('queued', 'processing', 'sent', 'failed', 'cancelled');

-- Functions (2)
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ begin new.updated_at = now(); return new; end; $function$
;

-- Tables (28)
create table public.announcements (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  title text not null,
  body text not null,
  audience_type text default 'organization'::text not null,
  audience_reference_id uuid,
  publish_at timestamp with time zone default now() not null,
  created_by_profile_id uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.attendance_records (
  id uuid default gen_random_uuid() not null,
  attendance_session_id uuid not null,
  member_id uuid,
  guest_name text,
  status public.attendance_status default 'present'::public.attendance_status not null,
  check_in_at timestamp with time zone,
  note text,
  created_at timestamp with time zone default now() not null
);

create table public.attendance_sessions (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  event_id uuid,
  program_id uuid,
  group_id uuid,
  title text not null,
  session_date date not null,
  category text default 'service'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.audit_events (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  actor_profile_id uuid,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  metadata jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null
);

create table public.branch_access (
  id uuid default gen_random_uuid() not null,
  profile_id uuid not null,
  branch_id uuid not null,
  created_at timestamp with time zone default now() not null
);

create table public.branch_leader_assignments (
  id uuid default gen_random_uuid() not null,
  branch_id uuid not null,
  member_id uuid not null,
  leader_role text default 'leader'::text not null,
  created_at timestamp with time zone default now() not null
);

create table public.branches (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  name text not null,
  code text,
  address_line_1 text,
  address_line_2 text,
  city text,
  region text,
  postal_code text,
  country text,
  email text,
  phone text,
  pastor_member_id uuid,
  is_active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.course_completions (
  id uuid default gen_random_uuid() not null,
  course_id uuid not null,
  member_id uuid not null,
  completed_at timestamp with time zone default now() not null,
  completed_by_profile_id uuid,
  note text,
  created_at timestamp with time zone default now() not null
);

create table public.courses (
  id uuid default gen_random_uuid() not null,
  program_id uuid not null,
  title text not null,
  description text,
  curriculum_document_id uuid,
  sequence_no integer default 1 not null,
  created_at timestamp with time zone default now() not null
);

create table public.documents (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  member_id uuid,
  program_id uuid,
  folder text default 'general'::text not null,
  title text not null,
  filename text not null,
  object_key text not null,
  content_type text not null,
  byte_size bigint,
  status text default 'pending'::text not null,
  uploaded_by_profile_id uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.email_deliveries (
  id uuid default gen_random_uuid() not null,
  notification_job_id uuid not null,
  provider_message_id text,
  provider_event_id text,
  status text default 'queued'::text not null,
  recipient_email text not null,
  delivered_at timestamp with time zone,
  bounced_at timestamp with time zone,
  last_provider_event_at timestamp with time zone,
  raw_event jsonb,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.event_rsvps (
  id uuid default gen_random_uuid() not null,
  event_id uuid not null,
  member_id uuid not null,
  status public.event_rsvp_status default 'pending'::public.event_rsvp_status not null,
  guest_count integer default 0 not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.events (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  program_id uuid,
  title text not null,
  description text,
  starts_at timestamp with time zone not null,
  ends_at timestamp with time zone,
  location text,
  capacity integer,
  rsvp_enabled boolean default true not null,
  reminder_hours_before integer default 24 not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.family_relationships (
  id uuid default gen_random_uuid() not null,
  family_unit_id uuid not null,
  member_id uuid not null,
  relationship_label text not null,
  is_primary_contact boolean default false not null,
  created_at timestamp with time zone default now() not null
);

create table public.family_units (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  name text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.funds (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  name text not null,
  code text,
  is_active boolean default true not null,
  created_at timestamp with time zone default now() not null
);

create table public.giving_records (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  member_id uuid,
  fund_id uuid,
  amount numeric(12,2) not null,
  currency character(3) default 'USD'::bpchar not null,
  giving_type public.giving_type default 'donation'::public.giving_type not null,
  payment_method text default 'other'::text not null,
  received_at timestamp with time zone default now() not null,
  reference text,
  note text,
  receipt_number text,
  created_by_profile_id uuid,
  created_at timestamp with time zone default now() not null
);

create table public.group_memberships (
  id uuid default gen_random_uuid() not null,
  group_id uuid not null,
  member_id uuid not null,
  membership_role text default 'member'::text not null,
  joined_at timestamp with time zone default now() not null,
  ended_at timestamp with time zone
);

create table public.groups (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  name text not null,
  category text default 'small_group'::text not null,
  description text,
  meeting_day text,
  meeting_time text,
  location text,
  leader_member_id uuid,
  is_active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.members (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  first_name text not null,
  last_name text not null,
  preferred_name text,
  email text,
  phone text,
  date_of_birth date,
  join_date date,
  membership_status public.member_status default 'visitor'::public.member_status not null,
  photo_document_id uuid,
  address_line_1 text,
  address_line_2 text,
  city text,
  region text,
  postal_code text,
  country text,
  email_opt_in boolean default true not null,
  pastoral_notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.notification_jobs (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  channel public.notification_channel not null,
  recipient_member_id uuid,
  recipient_email text,
  title text not null,
  body text not null,
  payload jsonb default '{}'::jsonb not null,
  scheduled_for timestamp with time zone default now() not null,
  status public.notification_status default 'queued'::public.notification_status not null,
  idempotency_key text not null,
  attempts integer default 0 not null,
  locked_at timestamp with time zone,
  sent_at timestamp with time zone,
  failed_at timestamp with time zone,
  error_message text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.notification_schedules (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  schedule_cron_task_uid character varying(65),
  cron_expression text default '0 */15 * * * *'::text not null,
  is_enabled boolean default true not null,
  created_by_profile_id uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.notifications (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  profile_id uuid,
  member_id uuid,
  notification_job_id uuid,
  title text not null,
  body text not null,
  category text not null,
  is_read boolean default false not null,
  created_at timestamp with time zone default now() not null
);

create table public.organizations (
  id uuid default gen_random_uuid() not null,
  name text not null,
  legal_name text,
  email text,
  phone text,
  timezone text default 'UTC'::text not null,
  logo_document_id uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.profiles (
  id uuid default gen_random_uuid() not null,
  open_id text not null,
  full_name text,
  email text,
  member_id uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.program_enrollments (
  id uuid default gen_random_uuid() not null,
  program_id uuid not null,
  member_id uuid not null,
  status text default 'enrolled'::text not null,
  enrolled_at timestamp with time zone default now() not null,
  completed_at timestamp with time zone
);

create table public.programs (
  id uuid default gen_random_uuid() not null,
  organization_id uuid not null,
  branch_id uuid,
  name text not null,
  category text default 'program'::text not null,
  description text,
  start_date date,
  end_date date,
  leader_member_id uuid,
  capacity integer,
  is_active boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.user_roles (
  id uuid default gen_random_uuid() not null,
  profile_id uuid not null,
  organization_id uuid not null,
  role public.church_role not null,
  created_at timestamp with time zone default now() not null
);

-- Primary keys, unique and check constraints (58)
alter table public.announcements add constraint announcements_pkey PRIMARY KEY (id);
alter table public.attendance_records add constraint attendance_records_attendance_session_id_member_id_key UNIQUE (attendance_session_id, member_id);
alter table public.attendance_records add constraint attendance_records_check CHECK (((member_id IS NOT NULL) OR (guest_name IS NOT NULL)));
alter table public.attendance_records add constraint attendance_records_pkey PRIMARY KEY (id);
alter table public.attendance_sessions add constraint attendance_sessions_pkey PRIMARY KEY (id);
alter table public.audit_events add constraint audit_events_pkey PRIMARY KEY (id);
alter table public.branch_access add constraint branch_access_pkey PRIMARY KEY (id);
alter table public.branch_access add constraint branch_access_profile_id_branch_id_key UNIQUE (profile_id, branch_id);
alter table public.branch_leader_assignments add constraint branch_leader_assignments_branch_id_member_id_leader_role_key UNIQUE (branch_id, member_id, leader_role);
alter table public.branch_leader_assignments add constraint branch_leader_assignments_pkey PRIMARY KEY (id);
alter table public.branches add constraint branches_organization_id_code_key UNIQUE (organization_id, code);
alter table public.branches add constraint branches_organization_id_name_key UNIQUE (organization_id, name);
alter table public.branches add constraint branches_pkey PRIMARY KEY (id);
alter table public.course_completions add constraint course_completions_course_id_member_id_key UNIQUE (course_id, member_id);
alter table public.course_completions add constraint course_completions_pkey PRIMARY KEY (id);
alter table public.courses add constraint courses_pkey PRIMARY KEY (id);
alter table public.courses add constraint courses_program_id_sequence_no_key UNIQUE (program_id, sequence_no);
alter table public.documents add constraint documents_check CHECK (((member_id IS NOT NULL) OR (program_id IS NOT NULL) OR (branch_id IS NOT NULL)));
alter table public.documents add constraint documents_object_key_key UNIQUE (object_key);
alter table public.documents add constraint documents_pkey PRIMARY KEY (id);
alter table public.email_deliveries add constraint email_deliveries_pkey PRIMARY KEY (id);
alter table public.email_deliveries add constraint email_deliveries_provider_event_id_key UNIQUE (provider_event_id);
alter table public.email_deliveries add constraint email_deliveries_provider_message_id_key UNIQUE (provider_message_id);
alter table public.event_rsvps add constraint event_rsvps_event_id_member_id_key UNIQUE (event_id, member_id);
alter table public.event_rsvps add constraint event_rsvps_guest_count_check CHECK ((guest_count >= 0));
alter table public.event_rsvps add constraint event_rsvps_pkey PRIMARY KEY (id);
alter table public.events add constraint events_capacity_check CHECK (((capacity IS NULL) OR (capacity > 0)));
alter table public.events add constraint events_pkey PRIMARY KEY (id);
alter table public.events add constraint events_reminder_hours_before_check CHECK ((reminder_hours_before >= 0));
alter table public.family_relationships add constraint family_relationships_family_unit_id_member_id_key UNIQUE (family_unit_id, member_id);
alter table public.family_relationships add constraint family_relationships_pkey PRIMARY KEY (id);
alter table public.family_units add constraint family_units_pkey PRIMARY KEY (id);
alter table public.funds add constraint funds_organization_id_name_key UNIQUE (organization_id, name);
alter table public.funds add constraint funds_pkey PRIMARY KEY (id);
alter table public.giving_records add constraint giving_records_amount_check CHECK ((amount > (0)::numeric));
alter table public.giving_records add constraint giving_records_pkey PRIMARY KEY (id);
alter table public.giving_records add constraint giving_records_receipt_number_key UNIQUE (receipt_number);
alter table public.group_memberships add constraint group_memberships_group_id_member_id_key UNIQUE (group_id, member_id);
alter table public.group_memberships add constraint group_memberships_pkey PRIMARY KEY (id);
alter table public.groups add constraint groups_pkey PRIMARY KEY (id);
alter table public.members add constraint members_pkey PRIMARY KEY (id);
alter table public.notification_jobs add constraint notification_jobs_idempotency_key_key UNIQUE (idempotency_key);
alter table public.notification_jobs add constraint notification_jobs_pkey PRIMARY KEY (id);
alter table public.notification_schedules add constraint notification_schedules_organization_id_key UNIQUE (organization_id);
alter table public.notification_schedules add constraint notification_schedules_pkey PRIMARY KEY (id);
alter table public.notification_schedules add constraint notification_schedules_schedule_cron_task_uid_key UNIQUE (schedule_cron_task_uid);
alter table public.notifications add constraint notifications_check CHECK (((profile_id IS NOT NULL) OR (member_id IS NOT NULL)));
alter table public.notifications add constraint notifications_notification_job_id_key UNIQUE (notification_job_id);
alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);
alter table public.organizations add constraint organizations_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_open_id_key UNIQUE (open_id);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.program_enrollments add constraint program_enrollments_pkey PRIMARY KEY (id);
alter table public.program_enrollments add constraint program_enrollments_program_id_member_id_key UNIQUE (program_id, member_id);
alter table public.programs add constraint programs_capacity_check CHECK (((capacity IS NULL) OR (capacity > 0)));
alter table public.programs add constraint programs_pkey PRIMARY KEY (id);
alter table public.user_roles add constraint user_roles_pkey PRIMARY KEY (id);
alter table public.user_roles add constraint user_roles_profile_id_organization_id_role_key UNIQUE (profile_id, organization_id, role);

-- Foreign keys (70)
alter table public.announcements add constraint announcements_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.announcements add constraint announcements_created_by_profile_id_fkey FOREIGN KEY (created_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.announcements add constraint announcements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.attendance_records add constraint attendance_records_attendance_session_id_fkey FOREIGN KEY (attendance_session_id) REFERENCES public.attendance_sessions(id) ON DELETE CASCADE;
alter table public.attendance_records add constraint attendance_records_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE SET NULL;
alter table public.attendance_sessions add constraint attendance_sessions_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.attendance_sessions add constraint attendance_sessions_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;
alter table public.attendance_sessions add constraint attendance_sessions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE SET NULL;
alter table public.attendance_sessions add constraint attendance_sessions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.attendance_sessions add constraint attendance_sessions_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE SET NULL;
alter table public.audit_events add constraint audit_events_actor_profile_id_fkey FOREIGN KEY (actor_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.audit_events add constraint audit_events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.branch_access add constraint branch_access_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;
alter table public.branch_access add constraint branch_access_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
alter table public.branch_leader_assignments add constraint branch_leader_assignments_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;
alter table public.branch_leader_assignments add constraint branch_leader_assignments_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.branches add constraint branches_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.branches add constraint branches_pastor_member_id_fkey FOREIGN KEY (pastor_member_id) REFERENCES public.members(id) ON DELETE SET NULL;
alter table public.course_completions add constraint course_completions_completed_by_profile_id_fkey FOREIGN KEY (completed_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.course_completions add constraint course_completions_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE;
alter table public.course_completions add constraint course_completions_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.courses add constraint courses_curriculum_document_id_fkey FOREIGN KEY (curriculum_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;
alter table public.courses add constraint courses_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE CASCADE;
alter table public.documents add constraint documents_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.documents add constraint documents_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.documents add constraint documents_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.documents add constraint documents_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE CASCADE;
alter table public.documents add constraint documents_uploaded_by_profile_id_fkey FOREIGN KEY (uploaded_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.email_deliveries add constraint email_deliveries_notification_job_id_fkey FOREIGN KEY (notification_job_id) REFERENCES public.notification_jobs(id) ON DELETE CASCADE;
alter table public.event_rsvps add constraint event_rsvps_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;
alter table public.event_rsvps add constraint event_rsvps_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.events add constraint events_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.events add constraint events_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.events add constraint events_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE SET NULL;
alter table public.family_relationships add constraint family_relationships_family_unit_id_fkey FOREIGN KEY (family_unit_id) REFERENCES public.family_units(id) ON DELETE CASCADE;
alter table public.family_relationships add constraint family_relationships_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.family_units add constraint family_units_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.family_units add constraint family_units_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.funds add constraint funds_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.funds add constraint funds_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.giving_records add constraint giving_records_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.giving_records add constraint giving_records_created_by_profile_id_fkey FOREIGN KEY (created_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.giving_records add constraint giving_records_fund_id_fkey FOREIGN KEY (fund_id) REFERENCES public.funds(id) ON DELETE SET NULL;
alter table public.giving_records add constraint giving_records_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE SET NULL;
alter table public.giving_records add constraint giving_records_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.group_memberships add constraint group_memberships_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;
alter table public.group_memberships add constraint group_memberships_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.groups add constraint groups_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.groups add constraint groups_leader_member_id_fkey FOREIGN KEY (leader_member_id) REFERENCES public.members(id) ON DELETE SET NULL;
alter table public.groups add constraint groups_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.members add constraint members_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.members add constraint members_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.members add constraint members_photo_document_id_fkey FOREIGN KEY (photo_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;
alter table public.notification_jobs add constraint notification_jobs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.notification_jobs add constraint notification_jobs_recipient_member_id_fkey FOREIGN KEY (recipient_member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.notification_schedules add constraint notification_schedules_created_by_profile_id_fkey FOREIGN KEY (created_by_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.notification_schedules add constraint notification_schedules_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_notification_job_id_fkey FOREIGN KEY (notification_job_id) REFERENCES public.notification_jobs(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.notifications add constraint notifications_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
alter table public.organizations add constraint organizations_logo_document_id_fkey FOREIGN KEY (logo_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;
alter table public.profiles add constraint profiles_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE SET NULL;
alter table public.program_enrollments add constraint program_enrollments_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;
alter table public.program_enrollments add constraint program_enrollments_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(id) ON DELETE CASCADE;
alter table public.programs add constraint programs_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;
alter table public.programs add constraint programs_leader_member_id_fkey FOREIGN KEY (leader_member_id) REFERENCES public.members(id) ON DELETE SET NULL;
alter table public.programs add constraint programs_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.user_roles add constraint user_roles_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
alter table public.user_roles add constraint user_roles_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Indexes (16)
CREATE INDEX idx_attendance_records_session ON public.attendance_records USING btree (attendance_session_id);
CREATE INDEX idx_attendance_sessions_organization_date ON public.attendance_sessions USING btree (organization_id, session_date);
CREATE INDEX idx_audit_events_organization_created ON public.audit_events USING btree (organization_id, created_at DESC);
CREATE INDEX idx_branch_leader_assignments_branch ON public.branch_leader_assignments USING btree (branch_id);
CREATE INDEX idx_branches_organization ON public.branches USING btree (organization_id);
CREATE INDEX idx_course_completions_course ON public.course_completions USING btree (course_id, completed_at DESC);
CREATE INDEX idx_documents_organization_resource ON public.documents USING btree (organization_id, member_id, program_id);
CREATE INDEX idx_events_organization_starts_at ON public.events USING btree (organization_id, starts_at);
CREATE INDEX idx_giving_records_organization_received_at ON public.giving_records USING btree (organization_id, received_at);
CREATE INDEX idx_groups_organization_branch ON public.groups USING btree (organization_id, branch_id);
CREATE INDEX idx_members_name ON public.members USING btree (organization_id, last_name, first_name);
CREATE INDEX idx_members_organization_branch ON public.members USING btree (organization_id, branch_id);
CREATE INDEX idx_notification_jobs_due ON public.notification_jobs USING btree (status, scheduled_for);
CREATE INDEX idx_notification_schedules_task_uid ON public.notification_schedules USING btree (schedule_cron_task_uid);
CREATE INDEX idx_notifications_member_created ON public.notifications USING btree (member_id, created_at DESC);
CREATE INDEX idx_programs_organization_branch ON public.programs USING btree (organization_id, branch_id);

-- Triggers (14)
CREATE TRIGGER announcements_set_updated_at BEFORE UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER attendance_sessions_set_updated_at BEFORE UPDATE ON public.attendance_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER branches_set_updated_at BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER documents_set_updated_at BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER email_deliveries_set_updated_at BEFORE UPDATE ON public.email_deliveries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER event_rsvps_set_updated_at BEFORE UPDATE ON public.event_rsvps FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER events_set_updated_at BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER groups_set_updated_at BEFORE UPDATE ON public.groups FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER members_set_updated_at BEFORE UPDATE ON public.members FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER notification_jobs_set_updated_at BEFORE UPDATE ON public.notification_jobs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER notification_schedules_set_updated_at BEFORE UPDATE ON public.notification_schedules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER organizations_set_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER programs_set_updated_at BEFORE UPDATE ON public.programs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Row-level security (on for every table; no policies yet) (28)
alter table public.announcements enable row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.audit_events enable row level security;
alter table public.branch_access enable row level security;
alter table public.branch_leader_assignments enable row level security;
alter table public.branches enable row level security;
alter table public.course_completions enable row level security;
alter table public.courses enable row level security;
alter table public.documents enable row level security;
alter table public.email_deliveries enable row level security;
alter table public.event_rsvps enable row level security;
alter table public.events enable row level security;
alter table public.family_relationships enable row level security;
alter table public.family_units enable row level security;
alter table public.funds enable row level security;
alter table public.giving_records enable row level security;
alter table public.group_memberships enable row level security;
alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.notification_schedules enable row level security;
alter table public.notifications enable row level security;
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.program_enrollments enable row level security;
alter table public.programs enable row level security;
alter table public.user_roles enable row level security;

-- Event trigger: switch on row-level security for every new table in public
create event trigger ensure_rls on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function public.rls_auto_enable();
