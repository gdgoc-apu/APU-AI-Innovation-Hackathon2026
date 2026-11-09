-- Apply ONCE, last: after portal.sql, profiles.sql, teams.sql, judges.sql, s3-files.sql, and score-precision.sql.
-- Teams link their deployed website. A draft may leave it empty; a final submission needs it.
-- Apply this BEFORE deploying the API, which writes the column on every save.
begin;

-- Same HTTPS shape and length bound as repository_url and demo_url.
alter table public.submissions
  add column if not exists website_url text not null default ''
  check (char_length(website_url) <= 500 and (website_url = '' or website_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'));

-- Identical to the s3-files.sql guard, plus the website requirement on submit.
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
      or new.repository_url = '' or new.website_url = '' or new.deck_path is null then
      raise exception 'Complete the team, project, challenge, summary, repository, deployed website, and pitch deck before submitting.' using errcode = '23514';
    end if;
    new.submitted_at := statement_timestamp();
  end if;
  return new;
end;
$$;

commit;
