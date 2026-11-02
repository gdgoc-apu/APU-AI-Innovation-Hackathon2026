-- Organiser roster member paging. Apply ONCE, after roster-filters.sql.
--
-- The roster read is restated here rather than edited in roster-filters.sql, because every file is
-- applied once. The ten-argument signature it replaces is dropped so no caller can keep using a
-- definition that ignores the member offset.
--
-- Filters compose with the search by AND. A value outside a parameter's vocabulary behaves like its
-- default, so a stale client narrows nothing rather than failing. Team size counts real members, not
-- the rows a leaders-only request lists. Entry status and problem statement describe a team, so either
-- one set to anything but its default hides the teamless group; teamless people have neither.
--
-- The roster pages by team and never splits a team. The teamless group is the one group larger than a
-- page, so it alone reads p_member_limit people from p_member_offset: an organiser walks the whole
-- group instead of being shown its first page. Ties in the name order break by user id, so somebody
-- who shares a name keeps their place while the caller pages past them.
begin;

drop function if exists public.portal_admin_roster(text, integer, integer, integer, text, integer, integer, boolean, text, text);

create function public.portal_admin_roster(
  p_query text default '',
  p_group_limit integer default 10,
  p_group_offset integer default 0,
  p_member_limit integer default 25,
  p_member_offset integer default 0,
  p_on_team text default 'any',
  p_min_size integer default null,
  p_max_size integer default null,
  p_leaders_only boolean default false,
  p_entry_status text default 'any',
  p_track_id text default null
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  term text := btrim(coalesce(p_query, ''));
  pattern text;
  team_limit integer := least(greatest(coalesce(p_group_limit, 10), 1), 50);
  team_offset integer := greatest(coalesce(p_group_offset, 0), 0);
  capped integer := least(greatest(coalesce(p_member_limit, 25), 1), 500);
  teamless_offset integer := greatest(coalesce(p_member_offset, 0), 0);
  membership text := case
    when p_on_team in ('yes', 'no') then p_on_team
    else 'any'
  end;
  entry_filter text := case
    when p_entry_status in ('none', 'draft', 'submitted') then p_entry_status
    else 'any'
  end;
  size_floor integer := greatest(coalesce(p_min_size, 1), 1);
  size_ceiling integer := coalesce(p_max_size, 2147483647);
  leaders boolean := coalesce(p_leaders_only, false);
  track text := p_track_id;
  show_teams boolean := membership <> 'no';
  show_teamless boolean := membership <> 'yes'
    and not leaders
    and entry_filter = 'any'
    and track is null;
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
  where show_teams
    and (
      pattern is null
      or t.name ilike pattern escape '\'
      or exists (
        select 1 from public.portal_team_members m
        join public.portal_profiles p on p.user_id = m.user_id
        where m.team_id = t.id and portal_private.member_matches(p, pattern)
      )
    )
    and (
      select count(*) from public.portal_team_members m where m.team_id = t.id
    ) between size_floor and size_ceiling
    and (
      entry_filter = 'any'
      or coalesce(
        (select s.status::text from public.submissions s where s.owner_id = t.leader_id),
        'none'
      ) = entry_filter
    )
    and (track is null or t.track_id = track);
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
          and (not leaders or p.user_id = t.leader_id)
      ), '[]'::jsonb)
    ) as grp,
    array_position(matching, t.id) as position
    from public.portal_teams t
    where t.id = any(page_ids)
  ) page;

  select count(*) into without_team
  from public.portal_profiles p
  where show_teamless
    and not exists (select 1 from public.portal_team_members m where m.user_id = p.user_id)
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
        select jsonb_agg(member order by name, id)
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
          p.ic_name as name,
          p.user_id as id
          from public.portal_profiles p
          where show_teamless
            and not exists (select 1 from public.portal_team_members m where m.user_id = p.user_id)
            and portal_private.member_matches(p, pattern)
          order by p.ic_name, p.user_id
          limit capped offset teamless_offset
        ) listed
      ), '[]'::jsonb)
    ));
  end if;

  if leaders then
    member_total := total_teams;
  else
    select count(*) into member_total
    from public.portal_team_members m
    where m.team_id = any(matching);
  end if;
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

revoke all on function public.portal_admin_roster(text, integer, integer, integer, integer, text, integer, integer, boolean, text, text) from public, anon;
grant execute on function public.portal_admin_roster(text, integer, integer, integer, integer, text, integer, integer, boolean, text, text) to authenticated;

commit;
