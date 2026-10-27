-- Participant profiles. Apply after portal.sql and before teams.sql.
-- One row per account; the row existing is what "onboarding complete" means.

create table public.portal_profiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  ic_name text not null check (char_length(btrim(ic_name)) between 2 and 80),
  university text not null check (char_length(btrim(university)) between 2 and 120),
  course text not null check (char_length(btrim(course)) between 2 and 120),
  study_year smallint not null check (study_year between 1 and 8),
  whatsapp text not null check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  resume_path text check (resume_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}(-[A-Za-z0-9._-]{1,60})?\.pdf$')),
  consented_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp()
);
alter table public.portal_profiles enable row level security;
revoke all on public.portal_profiles from anon, authenticated;
grant select, insert, update on public.portal_profiles to authenticated;

create policy profiles_read on public.portal_profiles for select to authenticated
  using (user_id = (select auth.uid()) or exists (
    select 1 from public.portal_organizers where user_id = (select auth.uid())
  ));
create policy profiles_insert_own on public.portal_profiles for insert to authenticated
  with check (user_id = (select auth.uid())
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true');
create policy profiles_update_own on public.portal_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.portal_guard_profile() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id then
      raise exception 'A profile cannot change owner.' using errcode = '42501';
    end if;
    -- Consent is recorded once, at first capture, and is never rewritten later.
    new.consented_at := old.consented_at;
  end if;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function public.portal_guard_profile() from public, anon;
create trigger guard_profile before insert or update on public.portal_profiles
  for each row execute function public.portal_guard_profile();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array['application/pdf']);

create policy resume_read on storage.objects for select to authenticated
  using (bucket_id = 'resumes' and (
    name like (select auth.uid())::text || '/%'
    or exists (select 1 from public.portal_organizers where user_id = (select auth.uid()))
  ));
create policy resume_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'resumes'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.pdf$'));
create policy resume_update on storage.objects for update to authenticated
  using (bucket_id = 'resumes' and name like (select auth.uid())::text || '/%')
  with check (bucket_id = 'resumes' and name like (select auth.uid())::text || '/%');
create policy resume_delete on storage.objects for delete to authenticated
  using (bucket_id = 'resumes' and name like (select auth.uid())::text || '/%');
