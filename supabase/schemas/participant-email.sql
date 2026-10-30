-- Participant emails in the organiser roster. Apply ONCE, after admin.sql.
--
-- Addresses live in auth.users, which no caller client may read, so one security-definer helper
-- reads a single address for a profile row the caller may already read. The roster and the roster
-- search are restated here rather than edited in admin.sql, because every file is applied once.
begin;

-- The address travels only with a profile row the caller may already read: their own, or anybody's
-- once they organise. That restates the profiles_read policy because a definer function runs outside
-- row-level security, so the rule is written here too rather than left to the policy alone.
create function portal_private.member_email(p_user uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
begin
  if p_user <> caller and not exists (
    select 1 from public.portal_organizers where user_id = caller
  ) then
    return null;
  end if;
  return (select u.email from auth.users u where u.id = p_user);
end;
$$;

revoke all on function portal_private.member_email(uuid) from public, anon;
grant execute on function portal_private.member_email(uuid) to authenticated;

-- Whether a profile matches a search, case-insensitively and on partial text. A WhatsApp
-- number matches whether or not the organiser types the leading plus, and the address
-- matches as typed. Reads the address, so this is no longer immutable.
create or replace function portal_private.member_matches(p public.portal_profiles, pattern text)
returns boolean
language sql stable set search_path = '' as $$
  select pattern is null
    or p.ic_name ilike pattern escape '\'
    or p.university ilike pattern escape '\'
    or p.course ilike pattern escape '\'
    or p.whatsapp ilike pattern escape '\'
    or replace(p.whatsapp, '+', '') ilike replace(pattern, '+', '') escape '\'
    or portal_private.member_email(p.user_id) ilike pattern escape '\';
$$;

create or replace function public.portal_admin_roster(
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
          'email', portal_private.member_email(p.user_id),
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
            'email', portal_private.member_email(p.user_id),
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

commit;
