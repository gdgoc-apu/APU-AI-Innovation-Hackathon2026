-- Apply ONCE after portal.sql and profiles.sql. Also upgrades the original captain-only schema.
-- The table and policy section is one transaction; the policies and invite helpers appended after
-- commit rely on portal_private, so each of those statements stands on its own.
begin;
create schema if not exists portal_private;
revoke all on schema portal_private from public, anon;
grant usage on schema portal_private to authenticated;

create table public.portal_teams (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid not null unique references auth.users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  track_id text not null default '' check (track_id in ('', 'human', 'campus', 'open')),
  created_at timestamptz not null default statement_timestamp()
);
-- A membership row requires a profile: names are read from the profile, never typed here.
create table public.portal_team_members (
  user_id uuid primary key references public.portal_profiles(user_id) on delete restrict,
  team_id uuid not null references public.portal_teams(id) on delete cascade,
  joined_at timestamptz not null default statement_timestamp()
);
create index portal_team_members_team_idx on public.portal_team_members(team_id);
create table portal_private.team_invites (
  team_id uuid primary key references public.portal_teams(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default (statement_timestamp() + interval '7 days')
);
alter table public.portal_teams enable row level security;
alter table public.portal_team_members enable row level security;
alter table portal_private.team_invites enable row level security;
revoke all on public.portal_teams, public.portal_team_members from public, anon, authenticated;
revoke all on portal_private.team_invites from public, anon, authenticated;
grant select on public.portal_teams, public.portal_team_members to authenticated;

-- Non-exposed helper breaks recursive roster RLS. It only returns the caller's team.
create function portal_private.my_team() returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.portal_team_members where user_id = (select auth.uid());
$$;
revoke all on function portal_private.my_team() from public, anon;
grant execute on function portal_private.my_team() to authenticated;
create policy team_read on public.portal_teams for select to authenticated
  using (id = (select portal_private.my_team()) or exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())));
create policy roster_read on public.portal_team_members for select to authenticated
  using (team_id = (select portal_private.my_team()) or exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())));

-- Preserve all existing captain submissions, including locked entries.
-- Only leaders who finished the details step keep a team, because a membership row
-- now requires a profile. Everyone else re-registers through that step.
insert into public.portal_teams(leader_id, name)
  select s.owner_id, case when char_length(btrim(s.team_name)) >= 2 then btrim(s.team_name) else 'My team' end
  from public.submissions s
  join public.portal_profiles p on p.user_id = s.owner_id;
insert into public.portal_team_members(user_id, team_id)
  select leader_id, id from public.portal_teams;

-- Atomic membership changes need elevated writes because clients have NO table
-- write grants. These narrowly scoped private functions authenticate every caller;
-- public API wrappers below stay SECURITY INVOKER. Never expose portal_private.
create function portal_private.create_team(team_name text, track_id text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); result uuid;
begin
  if caller is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'Sign in with a participant account.' using errcode = '42501';
  end if;
  if not exists(select 1 from public.portal_profiles where user_id = caller) then
    raise exception 'Add your details before creating a team.' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(caller::text, 0));
  if exists(select 1 from public.portal_team_members where user_id = caller) then
    raise exception 'You already belong to a team.' using errcode = '23505';
  end if;
  insert into public.portal_teams(leader_id, name, track_id) values (caller, btrim(team_name), track_id) returning id into result;
  insert into public.portal_team_members(user_id, team_id) values(caller, result);
  return result;
end;
$$;
create function portal_private.rotate_invite() returns uuid
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); team uuid; result uuid;
begin
  if caller is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'Sign in with a participant account.' using errcode = '42501';
  end if;
  select id into team from public.portal_teams where leader_id = caller for update;
  if team is null or exists(select 1 from public.submissions where owner_id = caller and status = 'submitted') then
    raise exception 'Only a leader with an unsubmitted entry can invite members.' using errcode = '42501';
  end if;
  insert into portal_private.team_invites(team_id) values(team)
    on conflict(team_id) do update set token = gen_random_uuid(), expires_at = statement_timestamp() + interval '7 days'
    returning token into result;
  return result;
end;
$$;
create function portal_private.join_team(invite_token uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); team uuid; leader uuid;
begin
  if caller is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'Sign in with a participant account.' using errcode = '42501';
  end if;
  if not exists(select 1 from public.portal_profiles where user_id = caller) then
    raise exception 'Add your details before joining a team.' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(caller::text, 0));
  select t.id, t.leader_id into team, leader from public.portal_teams t
    join portal_private.team_invites i on i.team_id = t.id
    where i.token = invite_token and i.expires_at > statement_timestamp() for update of t, i;
  if team is null then raise exception 'This invite is invalid or expired. Ask your leader for a new link.' using errcode = '22023'; end if;
  if exists(select 1 from public.submissions where owner_id = leader and status = 'submitted') then
    raise exception 'This team has submitted. Its roster is locked.' using errcode = '42501';
  end if;
  if exists(select 1 from public.portal_team_members where user_id = caller) then
    raise exception 'You already belong to a team.' using errcode = '23505';
  end if;
  insert into public.portal_team_members(user_id, team_id) values(caller, team);
  return team;
end;
$$;
create function portal_private.leave_team() returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); team uuid; leader uuid;
begin
  if caller is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'Sign in with a participant account.' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(caller::text, 0));
  select t.id, t.leader_id into team, leader from public.portal_teams t
    join public.portal_team_members m on m.team_id = t.id where m.user_id = caller for update of t;
  if team is null or leader = caller or exists(select 1 from public.submissions where owner_id = leader and status = 'submitted') then
    raise exception 'Leaders and submitted team members cannot leave their team.' using errcode = '42501';
  end if;
  delete from public.portal_team_members where user_id = caller;
end;
$$;
revoke all on function portal_private.create_team(text,text), portal_private.rotate_invite(), portal_private.join_team(uuid), portal_private.leave_team() from public, anon;
grant execute on function portal_private.create_team(text,text), portal_private.rotate_invite(), portal_private.join_team(uuid), portal_private.leave_team() to authenticated;
create function public.portal_create_team(team_name text, track_id text) returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.create_team(team_name, track_id); $$;
create function public.portal_rotate_invite() returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.rotate_invite(); $$;
create function public.portal_join_team(invite_token uuid) returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.join_team(invite_token); $$;
create function public.portal_leave_team() returns void
language sql security invoker set search_path = '' as $$ select portal_private.leave_team(); $$;
revoke all on function public.portal_create_team(text,text), public.portal_rotate_invite(), public.portal_join_team(uuid), public.portal_leave_team() from public, anon;
grant execute on function public.portal_create_team(text,text), public.portal_rotate_invite(), public.portal_join_team(uuid), public.portal_leave_team() to authenticated;

drop policy submissions_read on public.submissions;
create policy submissions_read on public.submissions for select to authenticated
  using (owner_id = (select auth.uid()) or exists (
    select 1 from public.portal_teams where leader_id = submissions.owner_id and id = (select portal_private.my_team())
  ) or exists(select 1 from public.portal_organizers where user_id = (select auth.uid())));
-- Restrictive policy preserves the existing owner/window checks and requires a team.
create policy submission_team_leader on public.submissions as restrictive for all to authenticated
  using (true) with check (exists(select 1 from public.portal_teams where leader_id = (select auth.uid())));

-- Lock the team row during a save/finalization to serialize it with joining/leaving.
create function portal_private.guard_team_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare team_name text;
begin
  if auth.uid() is null or new.owner_id <> auth.uid() then
    raise exception 'Only the team leader can change the project.' using errcode = '42501';
  end if;
  select name into team_name from public.portal_teams where leader_id = auth.uid() for update;
  if team_name is null then raise exception 'Create a team first.' using errcode = '42501'; end if;
  new.team_name := team_name;
  return new;
end;
$$;
revoke all on function portal_private.guard_team_submission() from public, anon, authenticated;
create trigger a_guard_team_submission before insert or update on public.submissions
  for each row execute function portal_private.guard_team_submission();

-- Members may download only the deck currently linked to their team's entry.
create policy deck_team_read on storage.objects for select to authenticated
  using (bucket_id = 'pitch-decks' and exists (
    select 1 from public.submissions s join public.portal_teams t on t.leader_id = s.owner_id
    where s.deck_path = storage.objects.name and t.id = (select portal_private.my_team())
  ));
commit;

-- Teammates may see each other's name so a roster can show who is on the team.
create policy profiles_read_teammates on public.portal_profiles for select to authenticated
  using (exists (
    select 1 from public.portal_team_members m
    where m.user_id = public.portal_profiles.user_id
      and m.team_id = (select portal_private.my_team())
  ));

-- Read the current invite without rotating it, so a leader can copy the link again.
create function portal_private.current_invite() returns uuid
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); team uuid; result uuid;
begin
  if caller is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'Sign in with a participant account.' using errcode = '42501';
  end if;
  select id into team from public.portal_teams where leader_id = caller;
  if team is null then
    raise exception 'Only a team leader has an invite link.' using errcode = '42501';
  end if;
  select token into result from portal_private.team_invites
    where team_id = team and expires_at > statement_timestamp();
  return result;
end;
$$;

-- Show what a link joins without joining anything.
create function portal_private.invite_preview(invite_token uuid)
returns table(team_name text, track_id text)
language sql stable security definer set search_path = '' as $$
  select t.name, t.track_id
  from public.portal_teams t
  join portal_private.team_invites i on i.team_id = t.id
  where i.token = invite_token and i.expires_at > statement_timestamp();
$$;

revoke all on function portal_private.current_invite(), portal_private.invite_preview(uuid) from public, anon;
grant execute on function portal_private.current_invite(), portal_private.invite_preview(uuid) to authenticated;

create function public.portal_current_invite() returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.current_invite(); $$;
create function public.portal_invite_preview(invite_token uuid)
returns table(team_name text, track_id text)
language sql security invoker set search_path = '' as $$ select * from portal_private.invite_preview(invite_token); $$;
revoke all on function public.portal_current_invite(), public.portal_invite_preview(uuid) from public, anon;
grant execute on function public.portal_current_invite(), public.portal_invite_preview(uuid) to authenticated;
