-- Organiser administration of participants and teams. Apply ONCE after teams.sql.
-- Reads run as the caller, so row-level security stays the boundary. Every write is a
-- SECURITY DEFINER function that re-checks the organiser listing and appends one audit row.
-- Refusals carry a machine-readable code before the colon of their message, so the API can
-- answer 404/409/422 without guessing from English.

begin;

create table public.portal_admin_actions (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  action text not null,
  target_user_id uuid,
  target_team_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default statement_timestamp()
);
create index portal_admin_actions_created_idx on public.portal_admin_actions (created_at desc);
alter table public.portal_admin_actions enable row level security;
revoke all on public.portal_admin_actions from public, anon, authenticated;
grant select on public.portal_admin_actions to authenticated;
create policy admin_actions_read on public.portal_admin_actions for select to authenticated
  using (exists (select 1 from public.portal_organizers where user_id = (select auth.uid())));

-- The caller's own account once their listing confirms they organise.
create function portal_private.assert_organiser() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'not_organizer: Sign in as an organiser to manage registrations.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.portal_organizers where user_id = caller) then
    raise exception 'not_organizer: Only organisers can manage registrations.' using errcode = '42501';
  end if;
  return caller;
end;
$$;

create function portal_private.audit(
  actor uuid, action text, target_user uuid, target_team uuid, detail jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.portal_admin_actions(actor_id, action, target_user_id, target_team_id, detail)
  values (actor, action, target_user, target_team, detail);
$$;

-- Whether a profile matches a search, case-insensitively and on partial text. A WhatsApp
-- number matches whether or not the organiser types the leading plus.
create function portal_private.member_matches(p public.portal_profiles, pattern text)
returns boolean
language sql immutable set search_path = '' as $$
  select pattern is null
    or p.ic_name ilike pattern escape '\'
    or p.university ilike pattern escape '\'
    or p.course ilike pattern escape '\'
    or p.whatsapp ilike pattern escape '\'
    or replace(p.whatsapp, '+', '') ilike replace(pattern, '+', '') escape '\';
$$;

create function public.portal_admin_roster(
  p_query text default '',
  p_group_limit integer default 10,
  p_group_offset integer default 0,
  p_member_limit integer default 25
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  term text := btrim(coalesce(p_query, ''));
  pattern text;
  team_limit integer := least(greatest(coalesce(p_group_limit, 10), 1), 50);
  team_offset integer := greatest(coalesce(p_group_offset, 0), 0);
  capped integer := least(greatest(coalesce(p_member_limit, 25), 1), 100);
  matching uuid[];
  page_ids uuid[];
  total_teams integer;
  without_team integer;
  member_total integer;
  groups jsonb;
begin
  if term <> '' then
    pattern := '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  select coalesce(array_agg(t.id order by lower(t.name), t.id), '{}'::uuid[]) into matching
  from public.portal_teams t
  where pattern is null
    or t.name ilike pattern escape '\'
    or exists (
      select 1 from public.portal_team_members m
      join public.portal_profiles p on p.user_id = m.user_id
      where m.team_id = t.id and portal_private.member_matches(p, pattern)
    );
  total_teams := coalesce(array_length(matching, 1), 0);
  page_ids := matching[team_offset + 1 : team_offset + team_limit];

  select coalesce(jsonb_agg(grp order by position), '[]'::jsonb) into groups
  from (
    select jsonb_build_object(
      'teamId', t.id,
      'teamName', t.name,
      'trackId', t.track_id,
      'entryStatus', (select s.status from public.submissions s where s.owner_id = t.leader_id),
      'memberCount', (select count(*) from public.portal_team_members m where m.team_id = t.id),
      'members', coalesce((
        select jsonb_agg(jsonb_build_object(
          'userId', p.user_id,
          'icName', p.ic_name,
          'university', p.university,
          'course', p.course,
          'studyYear', p.study_year,
          'whatsapp', p.whatsapp,
          'resumePath', p.resume_path,
          'consentedAt', p.consented_at,
          'isLeader', p.user_id = t.leader_id
        ) order by (p.user_id = t.leader_id) desc, p.ic_name)
        from public.portal_team_members m
        join public.portal_profiles p on p.user_id = m.user_id
        where m.team_id = t.id
      ), '[]'::jsonb)
    ) as grp,
    array_position(matching, t.id) as position
    from public.portal_teams t
    where t.id = any(page_ids)
  ) page;

  select count(*) into without_team
  from public.portal_profiles p
  where not exists (select 1 from public.portal_team_members m where m.user_id = p.user_id)
    and portal_private.member_matches(p, pattern);

  -- The teamless sit at position total_teams, so they land on the last page of groups.
  if without_team > 0 and total_teams >= team_offset and total_teams < team_offset + team_limit then
    groups := groups || jsonb_build_array(jsonb_build_object(
      'teamId', null,
      'teamName', 'No team yet',
      'trackId', '',
      'entryStatus', null,
      'memberCount', without_team,
      'members', coalesce((
        select jsonb_agg(member order by name)
        from (
          select jsonb_build_object(
            'userId', p.user_id,
            'icName', p.ic_name,
            'university', p.university,
            'course', p.course,
            'studyYear', p.study_year,
            'whatsapp', p.whatsapp,
            'resumePath', p.resume_path,
            'consentedAt', p.consented_at,
            'isLeader', false
          ) as member,
          p.ic_name as name
          from public.portal_profiles p
          where not exists (select 1 from public.portal_team_members m where m.user_id = p.user_id)
            and portal_private.member_matches(p, pattern)
          order by p.ic_name
          limit capped
        ) listed
      ), '[]'::jsonb)
    ));
  end if;

  select count(*) into member_total
  from public.portal_team_members m
  where m.team_id = any(matching);
  member_total := member_total + without_team;

  return jsonb_build_object(
    'groups', groups,
    'totalGroups', total_teams + case when without_team > 0 then 1 else 0 end,
    'totalTeams', total_teams,
    'totalMembers', member_total,
    'withoutTeamTotal', without_team
  );
end;
$$;

create function portal_private.update_profile(
  p_user_id uuid, p_ic_name text, p_university text, p_course text, p_study_year integer, p_whatsapp text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  before_row public.portal_profiles;
begin
  select * into before_row from public.portal_profiles where user_id = p_user_id;
  if not found then
    raise exception 'participant_not_found: No registration matches that participant.' using errcode = 'P0002';
  end if;
  update public.portal_profiles set
    ic_name = btrim(p_ic_name),
    university = btrim(p_university),
    course = btrim(p_course),
    study_year = p_study_year,
    whatsapp = btrim(p_whatsapp)
  where user_id = p_user_id;
  perform portal_private.audit(actor, 'update_participant', p_user_id, null, jsonb_build_object(
    'before', to_jsonb(before_row),
    'after', (select to_jsonb(p) from public.portal_profiles p where p.user_id = p_user_id)
  ));
end;
$$;

create function portal_private.delete_profile(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  team uuid;
  entry_status text;
begin
  if not exists (select 1 from public.portal_profiles where user_id = p_user_id) then
    raise exception 'participant_not_found: No registration matches that participant.' using errcode = 'P0002';
  end if;
  select t.id, s.status into team, entry_status
  from public.portal_teams t
  left join public.submissions s on s.owner_id = t.leader_id
  where t.leader_id = p_user_id;
  if entry_status = 'submitted' then
    raise exception 'submitted_entry: That participant leads a submitted entry, so their registration stays.' using errcode = 'P0001';
  end if;
  -- Membership rows reference the profile, so they go first; the account itself is untouched.
  delete from public.portal_team_members where user_id = p_user_id;
  if team is not null then
    delete from public.portal_team_members where team_id = team;
    delete from public.submissions where owner_id = p_user_id and status = 'draft';
    delete from public.portal_teams where id = team;
  end if;
  delete from public.portal_profiles where user_id = p_user_id;
  perform portal_private.audit(actor, 'delete_participant', p_user_id, team, jsonb_build_object(
    'teamId', team,
    'entryStatus', entry_status
  ));
end;
$$;

create function portal_private.create_team(p_name text, p_track_id text, p_leader_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  team uuid;
begin
  if not exists (select 1 from public.portal_profiles where user_id = p_leader_id) then
    raise exception 'participant_not_found: Choose a participant who has completed their registration.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.portal_team_members where user_id = p_leader_id) then
    raise exception 'already_on_team: That participant is already on a team.' using errcode = 'P0001';
  end if;
  insert into public.portal_teams(leader_id, name, track_id)
  values (p_leader_id, btrim(p_name), p_track_id) returning id into team;
  insert into public.portal_team_members(user_id, team_id) values (p_leader_id, team);
  perform portal_private.audit(actor, 'create_team', p_leader_id, team, jsonb_build_object(
    'name', btrim(p_name),
    'trackId', p_track_id
  ));
end;
$$;

create function portal_private.update_team(p_team_id uuid, p_name text, p_track_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  before_row public.portal_teams;
begin
  select * into before_row from public.portal_teams where id = p_team_id;
  if not found then
    raise exception 'team_not_found: No team matches that entry.' using errcode = 'P0002';
  end if;
  -- Judging reads the team's name from this row, so a submitted entry needs no change here.
  update public.portal_teams set name = btrim(p_name), track_id = p_track_id where id = p_team_id;
  perform portal_private.audit(actor, 'update_team', before_row.leader_id, p_team_id, jsonb_build_object(
    'before', jsonb_build_object('name', before_row.name, 'trackId', before_row.track_id),
    'after', jsonb_build_object('name', btrim(p_name), 'trackId', p_track_id)
  ));
end;
$$;

create function portal_private.delete_team(p_team_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  before_row public.portal_teams;
  entry public.submissions;
begin
  select * into before_row from public.portal_teams where id = p_team_id;
  if not found then
    raise exception 'team_not_found: No team matches that entry.' using errcode = 'P0002';
  end if;
  select * into entry from public.submissions where owner_id = before_row.leader_id;
  if entry.status = 'submitted' then
    raise exception 'submitted_entry: That team has submitted, so it cannot be deleted.' using errcode = 'P0001';
  end if;
  delete from public.submissions where owner_id = before_row.leader_id;
  delete from public.portal_teams where id = p_team_id;
  perform portal_private.audit(actor, 'delete_team', before_row.leader_id, p_team_id, jsonb_build_object(
    'name', before_row.name,
    'deckPath', entry.deck_path
  ));
  return entry.deck_path;
end;
$$;

create function portal_private.set_member_team(p_team_id uuid, p_user_id uuid, p_team_max integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  leader uuid;
  current_team uuid;
  members integer;
  limit_size integer := least(greatest(coalesce(p_team_max, 5), 1), 100);
begin
  select leader_id into leader from public.portal_teams where id = p_team_id;
  if leader is null then
    raise exception 'team_not_found: No team matches that entry.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.portal_profiles where user_id = p_user_id) then
    raise exception 'participant_not_found: No registration matches that participant.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.portal_teams where leader_id = p_user_id) then
    raise exception 'leader_locked: Hand the team to another member before moving its leader.' using errcode = 'P0001';
  end if;
  select team_id into current_team from public.portal_team_members where user_id = p_user_id;
  if current_team = p_team_id then
    raise exception 'already_on_team: That participant is already on this team.' using errcode = 'P0001';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_team_id::text, 1));
  select count(*) into members from public.portal_team_members where team_id = p_team_id;
  if members >= limit_size then
    raise exception 'team_full: That team already has the maximum of % participants.', limit_size using errcode = 'P0001';
  end if;
  -- One statement either way, so nobody is ever briefly on two teams or on none.
  insert into public.portal_team_members(user_id, team_id) values (p_user_id, p_team_id)
    on conflict (user_id) do update set team_id = excluded.team_id, joined_at = statement_timestamp();
  perform portal_private.audit(actor, 'set_member_team', p_user_id, p_team_id, jsonb_build_object(
    'fromTeamId', current_team,
    'toTeamId', p_team_id
  ));
end;
$$;

create function portal_private.remove_member(p_team_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  leader uuid;
begin
  select leader_id into leader from public.portal_teams where id = p_team_id;
  if leader is null then
    raise exception 'team_not_found: No team matches that entry.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.portal_teams where leader_id = p_user_id) then
    raise exception 'leader_locked: Hand the team to another member before removing its leader.' using errcode = 'P0001';
  end if;
  delete from public.portal_team_members where team_id = p_team_id and user_id = p_user_id;
  if not found then
    raise exception 'participant_not_found: That participant is not on this team.' using errcode = 'P0002';
  end if;
  perform portal_private.audit(actor, 'remove_member', p_user_id, p_team_id, '{}'::jsonb);
end;
$$;

create function portal_private.set_team_leader(p_team_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  leader uuid;
begin
  select leader_id into leader from public.portal_teams where id = p_team_id;
  if leader is null then
    raise exception 'team_not_found: No team matches that entry.' using errcode = 'P0002';
  end if;
  if p_user_id = leader then return; end if;
  -- The entry belongs to its owner by a trigger and by its deck path, so it never changes hands.
  if exists (select 1 from public.submissions where owner_id = leader) then
    raise exception 'entry_exists: This team already has an entry. Discard it before handing the team over.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.portal_team_members where team_id = p_team_id and user_id = p_user_id) then
    raise exception 'not_a_member: Choose a member of this team.' using errcode = 'P0001';
  end if;
  update public.portal_teams set leader_id = p_user_id where id = p_team_id;
  perform portal_private.audit(actor, 'change_leader', p_user_id, p_team_id, jsonb_build_object(
    'fromLeaderId', leader,
    'toLeaderId', p_user_id
  ));
end;
$$;

create function portal_private.discard_entry(p_team_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := portal_private.assert_organiser();
  leader uuid;
  entry public.submissions;
begin
  select leader_id into leader from public.portal_teams where id = p_team_id;
  if leader is null then
    raise exception 'team_not_found: No team matches that entry.' using errcode = 'P0002';
  end if;
  select * into entry from public.submissions where owner_id = leader;
  if entry.id is null then return null; end if;
  if entry.status = 'submitted' then
    raise exception 'submitted_entry: That entry is submitted, so it cannot be discarded.' using errcode = 'P0001';
  end if;
  delete from public.submissions where id = entry.id;
  perform portal_private.audit(actor, 'discard_entry', leader, p_team_id, jsonb_build_object(
    'projectTitle', entry.project_title,
    'deckPath', entry.deck_path
  ));
  return entry.deck_path;
end;
$$;

revoke all on function portal_private.assert_organiser() from public, anon, authenticated;
revoke all on function portal_private.audit(uuid, text, uuid, uuid, jsonb) from public, anon, authenticated;
-- The roster runs as the caller, so it needs this predicate itself.
revoke all on function portal_private.member_matches(public.portal_profiles, text) from public, anon;
grant execute on function portal_private.member_matches(public.portal_profiles, text) to authenticated;
-- The write functions are the elevated step: each one proves the caller organises before touching a row.
revoke all on function portal_private.update_profile(uuid, text, text, text, integer, text) from public, anon;
revoke all on function portal_private.delete_profile(uuid) from public, anon;
revoke all on function portal_private.create_team(text, text, uuid) from public, anon;
revoke all on function portal_private.update_team(uuid, text, text) from public, anon;
revoke all on function portal_private.delete_team(uuid) from public, anon;
revoke all on function portal_private.set_member_team(uuid, uuid, integer) from public, anon;
revoke all on function portal_private.remove_member(uuid, uuid) from public, anon;
revoke all on function portal_private.set_team_leader(uuid, uuid) from public, anon;
revoke all on function portal_private.discard_entry(uuid) from public, anon;
grant execute on function portal_private.update_profile(uuid, text, text, text, integer, text) to authenticated;
grant execute on function portal_private.delete_profile(uuid) to authenticated;
grant execute on function portal_private.create_team(text, text, uuid) to authenticated;
grant execute on function portal_private.update_team(uuid, text, text) to authenticated;
grant execute on function portal_private.delete_team(uuid) to authenticated;
grant execute on function portal_private.set_member_team(uuid, uuid, integer) to authenticated;
grant execute on function portal_private.remove_member(uuid, uuid) to authenticated;
grant execute on function portal_private.set_team_leader(uuid, uuid) to authenticated;
grant execute on function portal_private.discard_entry(uuid) to authenticated;

commit;

-- The API wrappers stay SECURITY INVOKER, so the caller's identity reaches the checks above.
create function public.portal_admin_update_profile(
  p_user_id uuid, p_ic_name text, p_university text, p_course text, p_study_year integer, p_whatsapp text
) returns void
language sql security invoker set search_path = '' as $$
  select portal_private.update_profile(p_user_id, p_ic_name, p_university, p_course, p_study_year, p_whatsapp);
$$;
create function public.portal_admin_delete_profile(p_user_id uuid) returns void
language sql security invoker set search_path = '' as $$ select portal_private.delete_profile(p_user_id); $$;
create function public.portal_admin_create_team(p_name text, p_track_id text, p_leader_id uuid) returns void
language sql security invoker set search_path = '' as $$ select portal_private.create_team(p_name, p_track_id, p_leader_id); $$;
create function public.portal_admin_update_team(p_team_id uuid, p_name text, p_track_id text) returns void
language sql security invoker set search_path = '' as $$ select portal_private.update_team(p_team_id, p_name, p_track_id); $$;
create function public.portal_admin_delete_team(p_team_id uuid) returns text
language sql security invoker set search_path = '' as $$ select portal_private.delete_team(p_team_id); $$;
create function public.portal_admin_set_member_team(p_team_id uuid, p_user_id uuid, p_team_max integer) returns void
language sql security invoker set search_path = '' as $$ select portal_private.set_member_team(p_team_id, p_user_id, p_team_max); $$;
create function public.portal_admin_remove_member(p_team_id uuid, p_user_id uuid) returns void
language sql security invoker set search_path = '' as $$ select portal_private.remove_member(p_team_id, p_user_id); $$;
create function public.portal_admin_set_team_leader(p_team_id uuid, p_user_id uuid) returns void
language sql security invoker set search_path = '' as $$ select portal_private.set_team_leader(p_team_id, p_user_id); $$;
create function public.portal_admin_discard_entry(p_team_id uuid) returns text
language sql security invoker set search_path = '' as $$ select portal_private.discard_entry(p_team_id); $$;

revoke all on function public.portal_admin_roster(text, integer, integer, integer) from public, anon;
revoke all on function public.portal_admin_update_profile(uuid, text, text, text, integer, text) from public, anon;
revoke all on function public.portal_admin_delete_profile(uuid) from public, anon;
revoke all on function public.portal_admin_create_team(text, text, uuid) from public, anon;
revoke all on function public.portal_admin_update_team(uuid, text, text) from public, anon;
revoke all on function public.portal_admin_delete_team(uuid) from public, anon;
revoke all on function public.portal_admin_set_member_team(uuid, uuid, integer) from public, anon;
revoke all on function public.portal_admin_remove_member(uuid, uuid) from public, anon;
revoke all on function public.portal_admin_set_team_leader(uuid, uuid) from public, anon;
revoke all on function public.portal_admin_discard_entry(uuid) from public, anon;

grant execute on function public.portal_admin_roster(text, integer, integer, integer) to authenticated;
grant execute on function public.portal_admin_update_profile(uuid, text, text, text, integer, text) to authenticated;
grant execute on function public.portal_admin_delete_profile(uuid) to authenticated;
grant execute on function public.portal_admin_create_team(text, text, uuid) to authenticated;
grant execute on function public.portal_admin_update_team(uuid, text, text) to authenticated;
grant execute on function public.portal_admin_delete_team(uuid) to authenticated;
grant execute on function public.portal_admin_set_member_team(uuid, uuid, integer) to authenticated;
grant execute on function public.portal_admin_remove_member(uuid, uuid) to authenticated;
grant execute on function public.portal_admin_set_team_leader(uuid, uuid) to authenticated;
grant execute on function public.portal_admin_discard_entry(uuid) to authenticated;
