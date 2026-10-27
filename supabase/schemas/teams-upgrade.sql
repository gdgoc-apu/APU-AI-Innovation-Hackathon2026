-- Apply ONCE, in place of teams.sql, on a project that already ran the captain-only
-- teams schema (the one with portal_team_members.display_name). A fresh project runs
-- teams.sql and never this file; running both is an error.
-- Order: portal.sql -> profiles.sql -> teams-upgrade.sql -> judges.sql -> s3-files.sql
-- -> score-precision.sql.
-- Members without a portal_profiles row are deleted, because a membership row now
-- requires a profile; those people re-register through the details step.
begin;

-- The old team API identified members by a typed name, which is gone.
drop function if exists public.portal_create_team(text, text);
drop function if exists public.portal_join_team(uuid, text);
drop function if exists portal_private.create_team(text, text);
drop function if exists portal_private.join_team(uuid, text);

-- Drop members and teams the new profile key cannot represent.
delete from public.portal_team_members
 where user_id not in (select user_id from public.portal_profiles);
delete from public.portal_teams t
 where not exists (select 1 from public.portal_team_members m where m.team_id = t.id);

-- A team now names the problem statement it entered.
alter table public.portal_teams
  add column track_id text not null default ''
  check (track_id in ('', 'human', 'campus', 'open'));

-- Replace whatever foreign key the old schema put on user_id with the profile key.
do $$
declare found text;
begin
  for found in
    select c.conname from pg_catalog.pg_constraint c
     where c.conrelid = 'public.portal_team_members'::regclass
       and c.contype = 'f'
       and c.conkey = array[(select a.attnum from pg_catalog.pg_attribute a
                              where a.attrelid = 'public.portal_team_members'::regclass
                                and a.attname = 'user_id')]
  loop
    execute format('alter table public.portal_team_members drop constraint %I', found);
  end loop;
end;
$$;
alter table public.portal_team_members
  drop column if exists display_name,
  add constraint portal_team_members_user_id_fkey
    foreign key (user_id) references public.portal_profiles(user_id) on delete restrict;

revoke all on public.portal_teams, public.portal_team_members from public, anon, authenticated;
revoke all on portal_private.team_invites from public, anon, authenticated;
grant select on public.portal_teams, public.portal_team_members to authenticated;

-- Non-exposed helper breaks recursive roster RLS. It only returns the caller's team.
create or replace function portal_private.my_team() returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.portal_team_members where user_id = (select auth.uid());
$$;
revoke all on function portal_private.my_team() from public, anon;
grant execute on function portal_private.my_team() to authenticated;
drop policy if exists team_read on public.portal_teams;
create policy team_read on public.portal_teams for select to authenticated
  using (id = (select portal_private.my_team()) or exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())));
drop policy if exists roster_read on public.portal_team_members;
create policy roster_read on public.portal_team_members for select to authenticated
  using (team_id = (select portal_private.my_team()) or exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())));

-- Atomic membership changes need elevated writes because clients have NO table
-- write grants. These narrowly scoped private functions authenticate every caller;
-- public API wrappers below stay SECURITY INVOKER. Never expose portal_private.
create or replace function portal_private.create_team(team_name text, track_id text) returns uuid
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
create or replace function portal_private.rotate_invite() returns uuid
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
create or replace function portal_private.join_team(invite_token uuid) returns uuid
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
create or replace function portal_private.leave_team() returns void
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
create or replace function public.portal_create_team(team_name text, track_id text) returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.create_team(team_name, track_id); $$;
create or replace function public.portal_rotate_invite() returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.rotate_invite(); $$;
create or replace function public.portal_join_team(invite_token uuid) returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.join_team(invite_token); $$;
create or replace function public.portal_leave_team() returns void
language sql security invoker set search_path = '' as $$ select portal_private.leave_team(); $$;
revoke all on function public.portal_create_team(text,text), public.portal_rotate_invite(), public.portal_join_team(uuid), public.portal_leave_team() from public, anon;
grant execute on function public.portal_create_team(text,text), public.portal_rotate_invite(), public.portal_join_team(uuid), public.portal_leave_team() to authenticated;

drop policy if exists submissions_read on public.submissions;
create policy submissions_read on public.submissions for select to authenticated
  using (owner_id = (select auth.uid()) or exists (
    select 1 from public.portal_teams where leader_id = submissions.owner_id and id = (select portal_private.my_team())
  ) or exists(select 1 from public.portal_organizers where user_id = (select auth.uid())));
-- Restrictive policy preserves the existing owner/window checks and requires a team.
drop policy if exists submission_team_leader on public.submissions;
create policy submission_team_leader on public.submissions as restrictive for all to authenticated
  using (true) with check (exists(select 1 from public.portal_teams where leader_id = (select auth.uid())));

-- Lock the team row during a save/finalization to serialize it with joining/leaving.
create or replace function portal_private.guard_team_submission() returns trigger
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
drop trigger if exists a_guard_team_submission on public.submissions;
create trigger a_guard_team_submission before insert or update on public.submissions
  for each row execute function portal_private.guard_team_submission();

-- Members may download only the deck currently linked to their team's entry.
drop policy if exists deck_team_read on storage.objects;
create policy deck_team_read on storage.objects for select to authenticated
  using (bucket_id = 'pitch-decks' and exists (
    select 1 from public.submissions s join public.portal_teams t on t.leader_id = s.owner_id
    where s.deck_path = storage.objects.name and t.id = (select portal_private.my_team())
  ));

-- Teammates may see each other's name so a roster can show who is on the team.
drop policy if exists profiles_read_teammates on public.portal_profiles;
create policy profiles_read_teammates on public.portal_profiles for select to authenticated
  using (exists (
    select 1 from public.portal_team_members m
    where m.user_id = public.portal_profiles.user_id
      and m.team_id = (select portal_private.my_team())
  ));

-- Read the current invite without rotating it, so a leader can copy the link again.
create or replace function portal_private.current_invite() returns uuid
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
create or replace function portal_private.invite_preview(invite_token uuid)
returns table(team_name text, track_id text)
language sql stable security definer set search_path = '' as $$
  select t.name, t.track_id
  from public.portal_teams t
  join portal_private.team_invites i on i.team_id = t.id
  where i.token = invite_token and i.expires_at > statement_timestamp();
$$;

revoke all on function portal_private.current_invite(), portal_private.invite_preview(uuid) from public, anon;
grant execute on function portal_private.current_invite(), portal_private.invite_preview(uuid) to authenticated;

create or replace function public.portal_current_invite() returns uuid
language sql security invoker set search_path = '' as $$ select portal_private.current_invite(); $$;
create or replace function public.portal_invite_preview(invite_token uuid)
returns table(team_name text, track_id text)
language sql security invoker set search_path = '' as $$ select * from portal_private.invite_preview(invite_token); $$;
revoke all on function public.portal_current_invite(), public.portal_invite_preview(uuid) from public, anon;
grant execute on function public.portal_current_invite(), public.portal_invite_preview(uuid) to authenticated;

commit;
