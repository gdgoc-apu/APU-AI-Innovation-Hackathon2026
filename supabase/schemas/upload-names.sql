-- Apply ONCE, after s3-files.sql. Uploads now keep the file's own name inside the object key,
-- so `deck_path` and `resume_path` may carry a readable tail after the identifier. Both checks
-- still pin the owner's prefix, the identifier and the extension; only the tail is new, and a key
-- stored without one stays valid.
--
-- The old checks are found by what they say rather than by name: a check that mentions two columns
-- is named after its table alone (`submissions_check`), not after the column it guards.
begin;

do $$
declare
  found text;
begin
  for found in
    select conname from pg_constraint
    where conrelid = 'public.submissions'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%deck_path%'
  loop
    execute format('alter table public.submissions drop constraint %I', found);
  end loop;
  for found in
    select conname from pg_constraint
    where conrelid = 'public.portal_profiles'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%resume_path%'
  loop
    execute format('alter table public.portal_profiles drop constraint %I', found);
  end loop;
end $$;

alter table public.submissions add constraint submissions_deck_path_check
  check (deck_path ~ ('^' || owner_id::text || '/[0-9a-f-]{36}(-[A-Za-z0-9._-]{1,60})?\.pdf$'));

alter table public.portal_profiles add constraint portal_profiles_resume_path_check
  check (resume_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}(-[A-Za-z0-9._-]{1,60})?\.pdf$'));

commit;
