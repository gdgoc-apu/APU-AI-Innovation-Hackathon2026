-- Institutions and teams are tied together: a team takes members from one institution, and a member
-- cannot move their institution out from under the team. Apply after teams.sql (or teams-upgrade.sql),
-- institutions.sql and admin.sql. The functions are replaced here rather than edited in those files,
-- so a project that already ran them gains the rules by running this file alone, and each rule is
-- stated once instead of in both the fresh and the upgraded schema.

begin;

-- The preview's row shape gains the team's institution, so the old pair is dropped rather than replaced.
drop function if exists public.portal_invite_preview(uuid);
drop function if exists portal_private.invite_preview(uuid);

create function portal_private.invite_preview(invite_token uuid)
returns table(team_name text, track_id text, institution text)
language sql stable security definer set search_path = '' as $$
  select t.name, t.track_id, p.university
  from public.portal_teams t
  join portal_private.team_invites i on i.team_id = t.id
  join public.portal_profiles p on p.user_id = t.leader_id
  where i.token = invite_token and i.expires_at > statement_timestamp();
$$;
revoke all on function portal_private.invite_preview(uuid) from public, anon;
grant execute on function portal_private.invite_preview(uuid) to authenticated;

create function public.portal_invite_preview(invite_token uuid)
returns table(team_name text, track_id text, institution text)
language sql security invoker set search_path = '' as $$ select * from portal_private.invite_preview(invite_token); $$;
revoke all on function public.portal_invite_preview(uuid) from public, anon;
grant execute on function public.portal_invite_preview(uuid) to authenticated;

-- A team is anchored to its leader's institution. A refused join leaves the roster and the invite
-- untouched, so the link still works for someone from the right institution.
create or replace function portal_private.join_team(invite_token uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  team uuid;
  leader uuid;
  caller_institution text;
  team_institution text;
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

  select p.university into caller_institution from public.portal_profiles p where p.user_id = caller;
  select p.university into team_institution from public.portal_profiles p where p.user_id = leader;
  if team_institution is distinct from caller_institution then
    raise exception 'This team is for participants from %. Your profile is registered under %.',
      team_institution, caller_institution using errcode = '23514';
  end if;

  insert into public.portal_team_members(user_id, team_id) values(caller, team);
  return team;
end;
$$;
revoke all on function portal_private.join_team(uuid) from public, anon;
grant execute on function portal_private.join_team(uuid) to authenticated;

-- One definition of "organiser", shared by the profile guard below and the admin functions' own guard.
create function portal_private.is_organiser() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.portal_organizers where user_id = (select auth.uid()));
$$;
revoke all on function portal_private.is_organiser() from public, anon, authenticated;

create or replace function portal_private.assert_organiser() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'not_organizer: Sign in as an organiser to manage registrations.' using errcode = '42501';
  end if;
  if not portal_private.is_organiser() then
    raise exception 'not_organizer: Only organisers can manage registrations.' using errcode = '42501';
  end if;
  return caller;
end;
$$;

-- Profile writes go straight from the browser, so the lock sits on the write itself. Organisers are
-- exempt because correcting a participant's institution is the correction they are asked to make.
create function portal_private.guard_profile_institution() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.university is distinct from old.university
    and not portal_private.is_organiser()
    and exists (select 1 from public.portal_team_members where user_id = old.user_id) then
    raise exception 'Leave your team before changing your institution.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function portal_private.guard_profile_institution() from public, anon, authenticated;

create trigger guard_profile_institution before update on public.portal_profiles
  for each row execute function portal_private.guard_profile_institution();

commit;
