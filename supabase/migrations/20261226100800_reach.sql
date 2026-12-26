-- Whether the signed-in person's role reaches every branch of a church (roadmap 0.17): Super
-- Admins, and Pastors or Administrators with no branch limits. The dashboard uses it to save a
-- "Whole church" announcement for the whole church (branch_id null) and to send its notification
-- church-wide, rather than only to the poster's first branch. The rules still decide: this only
-- picks which request to make.
create or replace function public.covers_all_branches(p_organization_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.covers_all_branches(p_organization_id), false)
$$;
revoke all on function public.covers_all_branches(uuid) from public, anon;
grant execute on function public.covers_all_branches(uuid) to authenticated;
