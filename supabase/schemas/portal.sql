-- Desired schema for a NEW Supabase project. See docs/submission-portal.md.
-- Supabase manages auth.users and storage.objects; never recreate those in production.

create table public.portal_organizers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.portal_organizers enable row level security;
revoke all on public.portal_organizers from anon, authenticated;
grant select on public.portal_organizers to authenticated;
create policy organizers_read_own on public.portal_organizers for select to authenticated
  using (user_id = (select auth.uid()));

create table public.portal_settings (
  id boolean primary key default true check (id),
  submissions_open boolean not null default false,
  deadline timestamptz
);
alter table public.portal_settings enable row level security;
revoke all on public.portal_settings from anon, authenticated;
grant select, update on public.portal_settings to authenticated;
create policy settings_read on public.portal_settings for select to authenticated using (true);
create policy settings_organizer_update on public.portal_settings for update to authenticated
  using (exists (select 1 from public.portal_organizers where user_id = (select auth.uid())))
  with check (exists (select 1 from public.portal_organizers where user_id = (select auth.uid())));
insert into public.portal_settings (id) values (true);

create function public.portal_accepting_submissions() returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce((select submissions_open and deadline > statement_timestamp()
    from public.portal_settings where id), false);
$$;
revoke all on function public.portal_accepting_submissions() from public, anon;
grant execute on function public.portal_accepting_submissions() to authenticated;

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  team_name text not null default '' check (char_length(team_name) <= 80),
  project_title text not null default '' check (char_length(project_title) <= 120),
  track_id text not null default '' check (track_id in ('', 'human', 'campus', 'open')),
  summary text not null default '' check (char_length(summary) <= 2000),
  repository_url text not null default '' check (char_length(repository_url) <= 500 and (repository_url = '' or repository_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$')),
  demo_url text not null default '' check (char_length(demo_url) <= 500 and (demo_url = '' or demo_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$')),
  deck_path text check (deck_path ~ ('^' || owner_id::text || '/[0-9a-f-]{36}\.pdf$')),
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  version integer not null default 1,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  submitted_at timestamptz
);
-- The unique owner_id constraint indexes captain lookups and RLS predicates.
create index submissions_status_created_idx on public.submissions (status, created_at desc);
alter table public.submissions enable row level security;
revoke all on public.submissions from anon, authenticated;
grant select, insert, update on public.submissions to authenticated;

create policy submissions_read on public.submissions for select to authenticated
  using (owner_id = (select auth.uid()) or exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())
  ));
create policy submissions_insert_own on public.submissions for insert to authenticated
  with check (owner_id = (select auth.uid())
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
    and (select public.portal_accepting_submissions()));
create policy submissions_update_own on public.submissions for update to authenticated
  using (owner_id = (select auth.uid()) and status = 'draft'
    and (select public.portal_accepting_submissions()))
  with check (owner_id = (select auth.uid())
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
    and (select public.portal_accepting_submissions()));

create function public.portal_guard_submission() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if not public.portal_accepting_submissions() then
    raise exception 'Submissions are closed or the deadline has passed.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if new.owner_id <> old.owner_id or new.id <> old.id then
      raise exception 'Submission ownership cannot be changed.' using errcode = '42501';
    end if;
    if old.status = 'submitted' then
      raise exception 'Final submissions are locked.' using errcode = '42501';
    end if;
    new.version := old.version + 1;
    new.created_at := old.created_at;
  else
    new.version := 1;
    new.created_at := statement_timestamp();
  end if;
  new.updated_at := statement_timestamp();
  new.submitted_at := null;
  if new.status = 'submitted' then
    if char_length(btrim(new.team_name)) < 2 or char_length(btrim(new.project_title)) < 3
      or new.track_id = '' or char_length(btrim(new.summary)) < 50
      or new.repository_url = '' or new.deck_path is null then
      raise exception 'Complete the team, project, challenge, summary, repository, and pitch deck before submitting.' using errcode = '23514';
    end if;
    if not exists (select 1 from storage.objects where bucket_id = 'pitch-decks' and name = new.deck_path) then
      raise exception 'Upload your pitch deck before submitting.' using errcode = '23514';
    end if;
    new.submitted_at := statement_timestamp();
  end if;
  return new;
end;
$$;
revoke all on function public.portal_guard_submission() from public, anon;
create trigger guard_submission before insert or update on public.submissions
  for each row execute function public.portal_guard_submission();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pitch-decks', 'pitch-decks', false, 10485760, array['application/pdf']);

create policy deck_read on storage.objects for select to authenticated
  using (bucket_id = 'pitch-decks' and (
    name like (select auth.uid())::text || '/%'
    or exists (select 1 from public.portal_organizers where user_id = (select auth.uid()))
  ));
create policy deck_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pitch-decks'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.pdf$')
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
    and (select public.portal_accepting_submissions())
    and exists (select 1 from public.submissions where owner_id = (select auth.uid()) and status = 'draft'));
-- Immutable object paths prevent an upload racing with finalization from
-- replacing the bytes of the already-submitted PDF. Clients cannot UPDATE files.
create policy deck_delete_draft on storage.objects for delete to authenticated
  using (bucket_id = 'pitch-decks'
    and name like (select auth.uid())::text || '/%'
    and (select public.portal_accepting_submissions())
    and exists (select 1 from public.submissions where owner_id = (select auth.uid()) and status = 'draft')
    and not exists (select 1 from public.submissions where deck_path = storage.objects.name));
-- Captains may remove unlinked draft files, but never linked or final files.
