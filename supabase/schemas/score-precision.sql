-- Apply ONCE, last: after portal.sql, profiles.sql, teams.sql, judges.sql, and s3-files.sql.
-- Judges score in fractions, so a score keeps two decimals instead of a whole number.
begin;

alter table public.submission_comments
  alter column score type numeric(4, 2) using score::numeric(4, 2);

commit;
