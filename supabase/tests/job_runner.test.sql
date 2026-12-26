-- Job runner (roadmap 0.16). Run with: npm run db:test
-- Real schedules are switched off inside this transaction so only the test ones count.
update public.job_schedules set active = false;
insert into public.job_schedules (key, kind, local_time) values ('test-midnight', 'test.ping', '00:00');

-- 23:59 in Lagos on 26 December is 22:59 UTC; midnight in Lagos is 23:00 UTC.
insert into results (name, got, want) values
  ('nothing is made at 23:59 Lagos time', private.enqueue_due('2026-12-26 22:59:00+00'), 0),
  ('a job is made at 00:00 Lagos time', private.enqueue_due('2026-12-26 23:00:00+00'), 1),
  ('a minute later it is not made again', private.enqueue_due('2026-12-26 23:01:00+00'), 0),
  ('an hour later it is not made again', private.enqueue_due('2026-12-27 00:00:00+00'), 0);
insert into results (name, got, want)
select 'the job is due at midnight Lagos time, which is 23:00 UTC',
       count(*), 1 from public.jobs where dedupe_key = 'test-midnight:2026-12-27' and run_at = '2026-12-26 23:00:00+00';
-- Even if the schedule forgot the last run, the job for that day can't be made twice.
update public.job_schedules set last_run_for = null where key = 'test-midnight';
insert into results (name, got, want) values
  ('a day never gets two jobs', private.enqueue_due('2026-12-26 23:02:00+00'), 0),
  ('the next midnight makes the next one', private.enqueue_due('2026-12-27 23:00:30+00'), 1);
-- A run missed by hours is skipped, not run late.
insert into results (name, got, want) values
  ('a run missed by 7 hours is skipped', private.enqueue_due('2026-12-29 06:00:00+00'), 0),
  ('and it still counts the day as done', private.enqueue_due('2026-12-29 07:00:00+00'), 0);
insert into results (name, got, want)
select 'the test schedule made two jobs in all', count(*), 2 from public.jobs where dedupe_key like 'test-midnight:%';

-- Nobody signed in can see or run jobs
insert into checks (name, uid, q, want, extra) values
  ('a signed-in person cannot read jobs',       'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.jobs$q$, -1, '{}'),
  ('a signed-in person cannot add a job',       'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.enqueue_job('test.ping')) x$q$, -1, '{}'),
  ('a signed-in person cannot claim jobs',      'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.claim_jobs()$q$, -1, '{}'),
  ('a signed-in person cannot finish a job',    'c1000000-0000-4000-8000-000000000001', $q$select count(*) from (select public.finish_job(gen_random_uuid(), true)) x$q$, -1, '{}'),
  ('a signed-in person cannot read schedules',  'c1000000-0000-4000-8000-000000000001', $q$select count(*) from public.job_schedules$q$, -1, '{}'),
  ('the public cannot claim jobs',              '00000000-0000-0000-0000-000000000000', $q$select count(*) from public.claim_jobs()$q$, -1, '{}'),
  ('the public cannot run the tick',            '00000000-0000-0000-0000-000000000000', $q$select count(*) from (select private.jobs_tick()) x$q$, -1, '{}');

insert into results (name, got, want)
select name, pg_temp.as_user(uid, q, extra), want from checks order by n;

-- The worker's side, as the server
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.jobs set status = 'cancelled' where status in ('queued', 'running');
create temp table job (name text, id uuid);
insert into job values ('a', public.enqueue_job('test.ping', '{"n":1}', now() - interval '1 minute', 'test:a'));
insert into job values ('again', public.enqueue_job('test.ping', '{"n":2}', now(), 'test:a'));
insert into job values ('later', public.enqueue_job('test.ping', '{}', now() + interval '1 hour', 'test:later'));
insert into results (name, got, want)
select 'asking twice with the same key gives the same job', count(distinct id), 1 from job where name in ('a', 'again');

create temp table claimed as select * from public.claim_jobs(10, 60);
insert into results (name, got, want) values
  ('only the due job is claimed', (select count(*) from claimed), 1),
  ('the claimed job is the due one', (select count(*) from claimed c join job j on j.id = c.id and j.name = 'a'), 1),
  ('a second worker gets nothing while it is held', (select count(*) from public.claim_jobs(10, 60)), 0);

-- It fails: tried again 30 seconds later
insert into results (name, got, want) values
  ('a failure puts it back in the queue',
   (select count(*) from (select public.finish_job((select id from job where name = 'a'), false, 'network down') s) x where s = 'queued'), 1),
  ('reporting the same failure twice changes nothing',
   (select count(*) from (select public.finish_job((select id from job where name = 'a'), false, 'network down') s) x where s is null), 1);
insert into results (name, got, want) values
  ('the retry waits about 30 seconds',
   (select count(*) from public.jobs where id = (select id from job where name = 'a')
      and run_at between now() + interval '25 seconds' and now() + interval '35 seconds' and last_error = 'network down'), 1);

-- A worker that died: its lease runs out and the job is taken again
update public.jobs set run_at = now() - interval '1 second' where id = (select id from job where name = 'a');
insert into results (name, got, want) values ('the retry is claimed', (select count(*) from public.claim_jobs(10, 60)), 1);
update public.jobs set locked_until = now() - interval '1 second' where id = (select id from job where name = 'a');
insert into results (name, got, want) values
  ('a job whose worker died is claimed again', (select count(*) from public.claim_jobs(10, 60)), 1);
insert into results (name, got, want) values
  ('it has been tried three times', (select attempts from public.jobs where id = (select id from job where name = 'a')), 3);

insert into results (name, got, want) values
  ('success marks it done',
   (select count(*) from (select public.finish_job((select id from job where name = 'a'), true, null, '{"ok":true}') s) x where s = 'done'), 1);
insert into results (name, got, want) values
  ('a done job is never claimed again', (select count(*) from public.claim_jobs(10, 60)), 0),
  ('finishing a done job again changes nothing',
   (select count(*) from (select public.finish_job((select id from job where name = 'a'), false, 'late') s) x where s is null), 1);
insert into results (name, got, want) values
  ('the result is kept',
   (select count(*) from public.jobs where id = (select id from job where name = 'a') and result = '{"ok":true}' and finished_at is not null), 1);

-- Out of tries: failed for good
insert into job values ('fragile', public.enqueue_job('test.ping', '{}', now() - interval '1 second', 'test:fragile', null, 2));
select count(*) from public.claim_jobs(10, 60);
select public.finish_job((select id from job where name = 'fragile'), false, 'boom');
update public.jobs set run_at = now() - interval '1 second' where id = (select id from job where name = 'fragile');
select count(*) from public.claim_jobs(10, 60);
insert into results (name, got, want) values
  ('after its last try a job fails for good',
   (select count(*) from (select public.finish_job((select id from job where name = 'fragile'), false, 'boom') s) x where s = 'failed'), 1);

-- A job that can never work (an unknown kind) fails at once
insert into job values ('unknown', public.enqueue_job('nobody.handles', '{}', now() - interval '1 second', 'test:unknown'));
select count(*) from public.claim_jobs(10, 60);
insert into results (name, got, want) values
  ('a job that cannot work fails without retrying',
   (select count(*) from (select public.finish_job((select id from job where name = 'unknown'), false, 'no handler', null, false) s) x where s = 'failed'), 1);

-- A worker that died on its last try: the job is failed, not left running
insert into job values ('last', public.enqueue_job('test.ping', '{}', now() - interval '1 second', 'test:last', null, 1));
select count(*) from public.claim_jobs(10, 60);
update public.jobs set locked_until = now() - interval '1 second' where id = (select id from job where name = 'last');
select count(*) from public.claim_jobs(10, 60);
insert into results (name, got, want) values
  ('a job whose worker died on its last try is failed',
   (select count(*) from public.jobs where id = (select id from job where name = 'last') and status = 'failed'), 1);

-- Housekeeping
insert into public.jobs (kind, status, finished_at, dedupe_key) values ('test.ping', 'done', now() - interval '40 days', 'test:old');
create temp table tidy as select public.run_housekeeping() r;
insert into results (name, got, want) values
  ('housekeeping removes jobs finished over 30 days ago',
   (select ((select r ->> 'jobs' from tidy)::int >= 1 and not exists (select 1 from public.jobs where dedupe_key = 'test:old'))::int), 1),
  ('housekeeping keeps recent jobs',
   (select count(*) from public.jobs where dedupe_key = 'test:a'), 1);

-- The tick, with no worker address: it queues but calls nothing (and does not fail)
update public.job_schedules set last_run_for = null, local_time = '00:00' where key = 'test-midnight';
select set_config('request.jwt.claims', '', true);
do $$ begin
  perform private.jobs_tick();
  insert into results (name, got, want) values ('the tick runs as the database', 1, 1);
end $$;
insert into results (name, got, want)
select 'the tick is scheduled every minute', count(*), 1 from cron.job where jobname = 'jobs-tick' and schedule = '* * * * *';

select name, got, want, case when got = want then 'pass' else 'FAIL' end as result from results order by n;
