-- Apply ONCE, last: after score-precision.sql.
-- Adds the judging shortlist, the auto-shortlist rule it follows, and the ranked read the API serves.
begin;

alter table public.portal_settings
  add column auto_shortlist boolean not null default true,
  add column auto_shortlist_threshold numeric(4, 2) not null default 9.00
    check (auto_shortlist_threshold between 1 and 10);

create table public.submission_shortlist (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  source text not null check (source in ('organiser', 'auto')),
  shortlisted_by uuid references auth.users(id) on delete set null,
  shortlisted_at timestamptz not null default statement_timestamp()
);
alter table public.submission_shortlist enable row level security;
revoke all on public.submission_shortlist from anon, authenticated;
grant select, insert, delete on public.submission_shortlist to authenticated;

create policy shortlist_read on public.submission_shortlist for select to authenticated
  using ((select public.portal_is_organiser_or_judge()));
create policy shortlist_organiser_insert on public.submission_shortlist for insert to authenticated
  with check (
    source = 'organiser'
    and shortlisted_by = (select auth.uid())
    and exists (
      select 1 from public.portal_organizers where user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.submissions
      where id = submission_id and status = 'submitted'
    )
  );
create policy shortlist_organiser_delete on public.submission_shortlist for delete to authenticated
  using (exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())
  ));

-- How many scored reviews an entry needs before the auto rule may act on it.
create function public.portal_shortlist_min_scores() returns integer
language sql immutable set search_path = '' as $$ select 2 $$;
revoke all on function public.portal_shortlist_min_scores() from public, anon;
grant execute on function public.portal_shortlist_min_scores() to authenticated;

-- The one definition of an entry's score: the points it has collected divided by the staff who could
-- score it, per role and overall, with the number of scored reviews behind each figure. A staff member
-- who has not scored the entry yet counts as zero. Security definer because the role tables are readable
-- one row per caller; the whole sum is never granted to a role, only called from the reads below.
create function portal_private.submission_scores(target uuid)
returns table (
  staff_score numeric,
  staff_count integer,
  judge_score numeric,
  judge_count integer,
  organiser_score numeric,
  organiser_count integer
)
language sql stable security definer set search_path = '' as $$
  with scored as (
    select
      c.score,
      exists (select 1 from public.portal_judges j where j.user_id = c.author_id) as by_judge,
      exists (select 1 from public.portal_organizers o where o.user_id = c.author_id) as by_organiser
    from public.submission_comments c
    where c.submission_id = target and c.score is not null
  )
  select
    round(sum(score) / nullif((
      select count(*) from (
        select user_id from public.portal_judges
        union
        select user_id from public.portal_organizers
      ) staff
    ), 0), 2),
    count(*)::integer,
    round(sum(score) filter (where by_judge)
      / nullif((select count(*) from public.portal_judges), 0), 2),
    (count(*) filter (where by_judge))::integer,
    round(sum(score) filter (where by_organiser)
      / nullif((select count(*) from public.portal_organizers), 0), 2),
    (count(*) filter (where by_organiser))::integer
  from scored;
$$;
revoke all on function portal_private.submission_scores(uuid) from public, anon, authenticated;

-- Brings one entry's membership in line with the rule. An organiser row is never touched; an auto row
-- exists exactly while the entry is submitted, the rule is on, two or more scores exist, and their mean
-- is strictly above the threshold.
create function portal_private.refresh_shortlist(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  rule public.portal_settings;
  scores record;
begin
  if not exists (
    select 1 from public.submissions where id = target and status = 'submitted'
  ) then
    delete from public.submission_shortlist where submission_id = target;
    return;
  end if;

  select * into rule from public.portal_settings where id;
  if rule is null or not rule.auto_shortlist then
    delete from public.submission_shortlist where submission_id = target and source = 'auto';
    return;
  end if;

  select * into scores from portal_private.submission_scores(target);
  if scores.staff_count >= public.portal_shortlist_min_scores()
    and scores.staff_score > rule.auto_shortlist_threshold then
    insert into public.submission_shortlist(submission_id, source)
      values (target, 'auto')
      on conflict (submission_id) do nothing;
  else
    delete from public.submission_shortlist where submission_id = target and source = 'auto';
  end if;
end;
$$;
revoke all on function portal_private.refresh_shortlist(uuid) from public, anon, authenticated;

create function portal_private.shortlist_after_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform portal_private.refresh_shortlist(old.submission_id);
    return old;
  end if;
  perform portal_private.refresh_shortlist(new.submission_id);
  return new;
end;
$$;
revoke all on function portal_private.shortlist_after_review() from public, anon, authenticated;
create trigger refresh_shortlist_after_review
  after insert or update or delete on public.submission_comments
  for each row execute function portal_private.shortlist_after_review();

create function portal_private.shortlist_after_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.refresh_shortlist(s.id)
    from public.submissions s where s.status = 'submitted';
  return null;
end;
$$;
revoke all on function portal_private.shortlist_after_settings() from public, anon, authenticated;
create trigger refresh_shortlist_after_settings
  after update on public.portal_settings
  for each row
  when (
    old.auto_shortlist is distinct from new.auto_shortlist
    or old.auto_shortlist_threshold is distinct from new.auto_shortlist_threshold
  )
  execute function portal_private.shortlist_after_settings();

create function portal_private.shortlist_after_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'submitted' then
    delete from public.submission_shortlist where submission_id = new.id;
  else
    perform portal_private.refresh_shortlist(new.id);
  end if;
  return null;
end;
$$;
revoke all on function portal_private.shortlist_after_submission() from public, anon, authenticated;
create trigger refresh_shortlist_after_submission
  after insert or update of status on public.submissions
  for each row execute function portal_private.shortlist_after_submission();

-- The ranked shortlist: shortlisted submitted entries, judge-marked first, then by judge mean, then by
-- organiser mean, then by team name. Security definer because it calls the private score sum; the staff
-- check keeps a participant from reading the ranking through it.
create function public.portal_shortlist_ranked()
returns table (
  submission_id uuid,
  shortlist_source text,
  shortlisted_at timestamptz,
  staff_score numeric,
  staff_count integer,
  judge_score numeric,
  judge_count integer,
  organiser_score numeric,
  organiser_count integer,
  team_name text
)
language sql stable security definer set search_path = '' as $$
  select
    l.submission_id,
    l.source,
    l.shortlisted_at,
    scores.staff_score,
    scores.staff_count,
    scores.judge_score,
    scores.judge_count,
    scores.organiser_score,
    scores.organiser_count,
    coalesce(t.name, sub.team_name)
  from public.submission_shortlist l
  join public.submissions sub on sub.id = l.submission_id and sub.status = 'submitted'
  left join public.portal_teams t on t.leader_id = sub.owner_id
  cross join lateral portal_private.submission_scores(l.submission_id) scores
  where (select public.portal_is_organiser_or_judge())
  order by
    (scores.judge_count > 0) desc,
    scores.judge_score desc nulls last,
    scores.organiser_score desc nulls last,
    coalesce(t.name, sub.team_name) asc;
$$;
revoke all on function public.portal_shortlist_ranked() from public, anon;
grant execute on function public.portal_shortlist_ranked() to authenticated;

-- The same score sum for a page of entries the tracking board lists, in one call. Security definer for
-- the same reason as the ranked read, with the same staff check standing in for row rules.
create function public.portal_entry_scores(targets uuid[])
returns table (
  submission_id uuid,
  staff_score numeric,
  staff_count integer,
  judge_score numeric,
  judge_count integer,
  organiser_score numeric,
  organiser_count integer
)
language sql stable security definer set search_path = '' as $$
  select
    target.submission_id,
    scores.staff_score,
    scores.staff_count,
    scores.judge_score,
    scores.judge_count,
    scores.organiser_score,
    scores.organiser_count
  from unnest(targets) as target (submission_id)
  cross join lateral portal_private.submission_scores(target.submission_id) scores
  where (select public.portal_is_organiser_or_judge());
$$;
revoke all on function public.portal_entry_scores(uuid[]) from public, anon;
grant execute on function public.portal_entry_scores(uuid[]) to authenticated;

commit;
