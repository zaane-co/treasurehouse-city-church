-- Sermons are YouTube only (decided by the church, 2026-12-26): no Vimeo, no audio-only uploads.
-- The table was empty when this ran. provider stays, fixed to 'youtube', so the rows say where the
-- video lives.

alter table public.sermons drop constraint sermons_video_shape;
alter table public.sermons drop constraint if exists sermons_provider_check;
alter table public.sermons drop column video_hash;
alter table public.sermons alter column provider set default 'youtube';
alter table public.sermons add constraint sermons_provider_check check (provider = 'youtube');
alter table public.sermons add constraint sermons_video_shape check (video_id ~ '^[A-Za-z0-9_-]{11}$');
