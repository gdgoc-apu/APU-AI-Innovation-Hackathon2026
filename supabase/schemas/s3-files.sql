-- Apply ONCE, after portal.sql, profiles.sql, teams.sql, and judges.sql.
-- Files live in S3 now. This file retires the Supabase Storage policies and the deck
-- existence check that pointed at them, and adds the optional demo video link. The empty
-- buckets themselves are deleted through the Storage API as a deployment step; see below.
begin;

-- Uploads and downloads are signed by the API, so no policy may describe file access any more.
drop policy if exists deck_read on storage.objects;
drop policy if exists deck_insert on storage.objects;
drop policy if exists deck_delete_draft on storage.objects;
drop policy if exists deck_team_read on storage.objects;
drop policy if exists deck_judge_read on storage.objects;
drop policy if exists resume_read on storage.objects;
drop policy if exists resume_insert on storage.objects;
drop policy if exists resume_update on storage.objects;
drop policy if exists resume_delete on storage.objects;

-- Supabase refuses direct deletes from the storage tables, so the empty buckets are deleted
-- through the Storage API (dashboard) as a deployment step. Their policies are gone above, so
-- nothing can read or write them in the meantime.

-- The deck now lives in S3, so submitting requires a recorded key rather than a Storage row.
create or replace function public.portal_guard_submission() returns trigger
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
      raise exception 'Final submissions are locked.' using errcode = '55000';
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
    new.submitted_at := statement_timestamp();
  end if;
  return new;
end;
$$;

-- Optional demo video. The key is owner-prefixed, like the deck, so it cannot point at someone else's file.
alter table public.submissions
  add column if not exists video_url text;

alter table public.submissions
  add constraint submissions_video_url_link
  check (
    video_url is null
    or video_url = ''
    or video_url ~ '^https?://(www\.|m\.)?(youtube\.com/(watch\?v=|shorts/|embed/|live/)|youtu\.be/)'
    or video_url ~ '^https?://drive\.google\.com/file/d/'
  );

commit;
