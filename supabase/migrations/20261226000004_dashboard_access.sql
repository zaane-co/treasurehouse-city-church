-- The staff dashboard now reads and writes with the staff member's own sign-in instead of the
-- service-role key (roadmap task 0.9), so the access rules in 20261226000003 apply to it.
--
-- One gap: a Super Admin adding staff creates a profile with no role yet, then reads it back to
-- give it one. Profiles with no role in a church were hidden from everyone, so the read failed.
-- Super Admins may now also see the profiles they are allowed to manage: their own church's
-- staff and profiles that have no role anywhere yet.

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid())
      or private.can_see_profile(id)
      or private.can_manage_profile(id));
