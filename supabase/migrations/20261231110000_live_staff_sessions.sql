-- An access token stays valid for up to an hour by itself. Checking its session here makes signing
-- out, a ban and the 7-day limit take effect on the next request, for every rule and function.
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    join auth.sessions s on s.user_id = u.id
    where p.id = (select auth.uid())
      and s.id = ((select auth.jwt()) ->> 'session_id')::uuid
      and s.created_at > now() - interval '7 days'
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until < now())
      and u.deleted_at is null
  )
$$;
