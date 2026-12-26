-- Public forms without the service-role key (Phase 0 exit check: only jobs, payment notices and
-- email may use it).
--
-- The contact form and the intake forms at /f/<slug> are filled in by visitors who aren't signed
-- in. They now go through these functions with the public key. Since anyone could call them
-- directly, skipping the app's own checks (the hidden bot field, the fill-time check), each one
-- checks everything itself: the form is open, every field has a limit, required answers and
-- choice options follow the form's own questions, and there is a cap per hour.

-- What a visitor may see of a form: nothing beyond its title until it's published.
create or replace function public.public_intake_form(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when f.is_published then
           jsonb_build_object('slug', f.slug, 'title', f.title, 'description', f.description, 'form_type', f.form_type,
                              'questions', f.questions, 'is_published', true, 'closes_at', f.closes_at)
         else jsonb_build_object('slug', f.slug, 'title', f.title, 'description', null, 'form_type', f.form_type,
                                 'questions', '[]'::jsonb, 'is_published', false, 'closes_at', f.closes_at) end
    from public.intake_forms f
   where f.slug = p_slug
$$;

create or replace function private.clean(v text, max integer) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(btrim(coalesce(v, '')), max), '')
$$;

-- One entry. p_entry: {first_name, last_name, phone, email, gender, area, heard_about,
-- prayer_request, source, answers: {<question id>: text}}.
create or replace function public.submit_intake(p_slug text, p_entry jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  f public.intake_forms;
  q jsonb;
  qid text;
  value text;
  answers jsonb := '{}';
  v_first text := private.clean(p_entry ->> 'first_name', 80);
  v_last text := private.clean(p_entry ->> 'last_name', 80);
  v_phone text := private.clean(p_entry ->> 'phone', 30);
  v_email text := lower(private.clean(p_entry ->> 'email', 254));
  v_gender text := private.clean(p_entry ->> 'gender', 10);
begin
  select * into f from public.intake_forms
   where slug = p_slug and is_published and (closes_at is null or closes_at > now());
  if not found then raise exception 'this form is no longer taking entries' using errcode = '22023'; end if;
  if (select count(*) from public.intake_submissions where form_id = f.id and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'too many entries this hour' using errcode = '53400';
  end if;
  if jsonb_typeof(p_entry) <> 'object' or length(p_entry::text) > 20000 then
    raise exception 'entry too large' using errcode = '22023';
  end if;
  if v_first is null or v_last is null then raise exception 'a first and last name are needed' using errcode = '22023'; end if;
  if v_phone is null and v_email is null then raise exception 'a phone number or an email is needed' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email looks wrong' using errcode = '22023'; end if;
  if v_phone is not null and v_phone !~ '^[0-9+() .-]{7,30}$' then raise exception 'phone looks wrong' using errcode = '22023'; end if;
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'gender looks wrong' using errcode = '22023'; end if;

  -- Answers: only the form's own questions are kept, each checked by its type.
  for q in select * from jsonb_array_elements(f.questions) loop
    qid := q ->> 'id';
    if qid is null then continue; end if;
    value := private.clean(p_entry -> 'answers' ->> qid, case when q ->> 'type' = 'textarea' then 2000 else 300 end);
    if value is null then
      if coalesce((q ->> 'required')::boolean, false) then
        raise exception 'a required question is unanswered' using errcode = '22023';
      end if;
      continue;
    end if;
    if q ->> 'type' = 'choice' and not coalesce((q -> 'options') ? value, false) then
      raise exception 'an answer is not one of the options' using errcode = '22023';
    elsif q ->> 'type' = 'yesno' and value not in ('yes', 'no') then
      raise exception 'an answer must be yes or no' using errcode = '22023';
    elsif q ->> 'type' = 'date' and value !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'an answer must be a date' using errcode = '22023';
    end if;
    answers := answers || jsonb_build_object(qid, value);
  end loop;

  insert into public.intake_submissions (
    organization_id, form_id, first_name, last_name, phone, email, gender, area, heard_about, prayer_request, answers, source)
  values (
    f.organization_id, f.id, v_first, v_last, v_phone, v_email, v_gender,
    private.clean(p_entry ->> 'area', 120),
    case when f.form_type = 'member' then null else private.clean(p_entry ->> 'heard_about', 120) end,
    private.clean(p_entry ->> 'prayer_request', 2000),
    answers,
    case when p_entry ->> 'source' = 'kiosk' then 'kiosk' else 'link' end);
  return true;
end $$;

-- A message from the website's contact form.
create or replace function public.submit_contact_message(p_name text, p_email text, p_message text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := private.clean(p_name, 120);
  v_email text := lower(private.clean(p_email, 254));
  v_message text := private.clean(p_message, 5000);
begin
  if v_name is null or v_email is null or v_message is null then
    raise exception 'name, email and message are needed' using errcode = '22023';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email looks wrong' using errcode = '22023'; end if;
  if (select count(*) from public.contact_messages where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many messages this hour' using errcode = '53400';
  end if;
  insert into public.contact_messages (name, email, message) values (v_name, v_email, v_message);
  return true;
end $$;

revoke all on function private.clean(text, integer) from public;
grant execute on function private.clean(text, integer) to anon, authenticated, service_role;
revoke all on function public.public_intake_form(text), public.submit_intake(text, jsonb),
  public.submit_contact_message(text, text, text) from public;
grant execute on function public.public_intake_form(text), public.submit_intake(text, jsonb),
  public.submit_contact_message(text, text, text) to anon, authenticated, service_role;
