-- Apply ONCE after portal.sql and teams.sql.
-- Adds judge accounts and private comments/scores on submitted entries.
begin;

create table public.portal_judges (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.portal_judges enable row level security;
revoke all on public.portal_judges from anon, authenticated;
grant select on public.portal_judges to authenticated;
create policy judges_read_own on public.portal_judges for select to authenticated
  using (user_id = (select auth.uid()));

create table public.submission_comments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (
    char_length(btrim(body)) between 1 and 2000
  ),
  score integer check (score is null or (score between 1 and 10)),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique (submission_id, author_id)
);
create index submission_comments_submission_idx
  on public.submission_comments (submission_id, created_at desc);
alter table public.submission_comments enable row level security;
revoke all on public.submission_comments from anon, authenticated;
grant select, insert, update, delete on public.submission_comments to authenticated;

create function public.portal_is_organiser_or_judge() returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())
  ) or exists (
    select 1 from public.portal_judges where user_id = (select auth.uid())
  );
$$;
revoke all on function public.portal_is_organiser_or_judge() from public, anon;
grant execute on function public.portal_is_organiser_or_judge() to authenticated;

create function public.portal_guard_comment() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.submission_id <> old.submission_id or new.author_id <> old.author_id then
      raise exception 'Comment ownership cannot be changed.' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
  else
    new.created_at := statement_timestamp();
  end if;
  new.updated_at := statement_timestamp();
  new.body := btrim(new.body);
  if not exists (
    select 1 from public.submissions
    where id = new.submission_id and status = 'submitted'
  ) then
    raise exception 'Comments are only allowed on submitted entries.' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.portal_judges where user_id = (select auth.uid())
  ) and not exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())
  ) then
    raise exception 'Only judges and organisers can comment.' using errcode = '42501';
  end if;
  if new.author_id <> (select auth.uid()) then
    raise exception 'You can only author comments as yourself.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.portal_guard_comment() from public, anon;
create trigger guard_comment before insert or update on public.submission_comments
  for each row execute function public.portal_guard_comment();

create policy comments_read on public.submission_comments for select to authenticated
  using ((select public.portal_is_organiser_or_judge()));
create policy comments_insert on public.submission_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
    and (select public.portal_is_organiser_or_judge())
  );
create policy comments_update_own on public.submission_comments for update to authenticated
  using (
    author_id = (select auth.uid())
    and (select public.portal_is_organiser_or_judge())
  )
  with check (
    author_id = (select auth.uid())
    and (select public.portal_is_organiser_or_judge())
  );
create policy comments_delete_own on public.submission_comments for delete to authenticated
  using (
    author_id = (select auth.uid())
    and (select public.portal_is_organiser_or_judge())
  );

-- Judges may read submitted entries only; organisers keep full review access.
drop policy submissions_read on public.submissions;
create policy submissions_read on public.submissions for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.portal_teams
      where leader_id = submissions.owner_id
        and id = (select portal_private.my_team())
    )
    or exists (
      select 1 from public.portal_organizers where user_id = (select auth.uid())
    )
    or (
      submissions.status = 'submitted'
      and exists (
        select 1 from public.portal_judges where user_id = (select auth.uid())
      )
    )
  );

create policy deck_judge_read on storage.objects for select to authenticated
  using (
    bucket_id = 'pitch-decks'
    and exists (
      select 1
      from public.submissions s
      where s.deck_path = storage.objects.name
        and s.status = 'submitted'
        and exists (
          select 1 from public.portal_judges where user_id = (select auth.uid())
        )
    )
  );

commit;
