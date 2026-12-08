-- Row Level Security and trigger tests. A failing assertion raises and stops the run.
-- People: admin, alice (assigned), bob (not assigned), carol (still has the first-time password).
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

create schema tests;
grant usage on schema tests to authenticated;

-- Number of rows a query returns for the current role.
create function tests.rows(query text, expected int, name text) returns void language plpgsql as $$
declare actual int;
begin
  execute format('select count(*) from (%s) q', query) into actual;
  if actual <> expected then
    raise exception 'FAIL %: expected % rows, got %', name, expected, actual;
  end if;
  raise notice 'ok %', name;
end $$;

-- Rows changed by an insert, update or delete (policies filter silently instead of failing).
create function tests.affects(statement text, expected int, name text) returns void language plpgsql as $$
declare actual int;
begin
  execute statement;
  get diagnostics actual = row_count;
  if actual <> expected then
    raise exception 'FAIL %: expected % affected rows, got %', name, expected, actual;
  end if;
  raise notice 'ok %', name;
end $$;

create function tests.fails(statement text, code text, name text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate <> code then
      raise exception 'FAIL %: expected error %, got % (%)', name, code, sqlstate, sqlerrm;
    end if;
    raise notice 'ok %', name;
    return;
  end;
  raise exception 'FAIL %: expected error %, but it succeeded', name, code;
end $$;

-- ------------------------------------------------------------- fixtures
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test', 'x', '{}'),
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test', 'x', '{"full_name":"Alice"}'),
  ('00000000-0000-0000-0000-0000000000b0', 'bob@test', 'x', '{}'),
  ('00000000-0000-0000-0000-0000000000c0', 'carol@test', 'x', '{"role":"admin"}');

select tests.rows($$select 1 from public.profiles where role = 'user' and must_change_password$$, 4,
  'new accounts are users with a first-time password, whatever the metadata says');

update auth.users set encrypted_password = 'y' where email <> 'carol@test';
select tests.rows($$select 1 from public.profiles where must_change_password$$, 1,
  'changing the password clears the flag');
update public.profiles set role = 'admin' where email = 'admin@test';

insert into public.forms (id, title, status, created_by) values
  ('10000000-0000-0000-0000-000000000001', 'Published', 'published', '00000000-0000-0000-0000-00000000000a'),
  ('10000000-0000-0000-0000-000000000002', 'Draft', 'draft', '00000000-0000-0000-0000-00000000000a');

select tests.rows($$select 1 from public.form_sections$$, 2, 'every new form gets a first section');

insert into public.form_questions (id, form_id, section_id, title, question_type, is_required, is_active, order_index)
select v.id::uuid, s.form_id, s.id, v.title, v.type::public.question_type, v.required, v.active, v.position
from public.form_sections s,
  (values
    ('20000000-0000-0000-0000-000000000001', 'Name', 'short_answer', true, true, 0),
    ('20000000-0000-0000-0000-000000000002', 'Scale', 'linear_scale', false, true, 1),
    ('20000000-0000-0000-0000-000000000003', 'Old', 'short_answer', true, false, 2)
  ) as v(id, title, type, required, active, position)
where s.form_id = '10000000-0000-0000-0000-000000000001';

insert into public.form_questions (id, form_id, section_id, title, question_type)
select '20000000-0000-0000-0000-000000000009', form_id, id, 'Other form', 'short_answer'
from public.form_sections where form_id = '10000000-0000-0000-0000-000000000002';

select tests.fails(
  $$insert into public.form_questions (form_id, section_id, title, question_type)
    select '10000000-0000-0000-0000-000000000001', id, 'x', 'short_answer'
    from public.form_sections where form_id = '10000000-0000-0000-0000-000000000002'$$,
  '23503', 'a question cannot sit in a section of another form');

insert into public.form_assignments (id, form_id, user_id, assigned_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-00000000000a');

set role authenticated;

-- ------------------------------------------------------------- carol: first-time password
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c0', false);
select tests.rows('select 1 from public.form_assignments', 0, 'first-time password: no assignments');
select tests.rows('select 1 from public.forms', 0, 'first-time password: no forms');
select tests.rows('select 1 from public.form_questions', 0, 'first-time password: no questions');
select tests.rows('select 1 from public.profiles', 1, 'first-time password: own profile is readable');

-- ------------------------------------------------------------- bob: unrelated user
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select tests.rows('select 1 from public.forms', 0, 'unrelated user: no forms');
select tests.rows('select 1 from public.form_sections', 0, 'unrelated user: no sections');
select tests.rows('select 1 from public.form_assignments', 0, 'unrelated user: no assignments');
select tests.rows('select 1 from public.profiles', 1, 'unrelated user: only own profile');
select tests.fails(
  $$insert into public.form_submissions (assignment_id) values ('30000000-0000-0000-0000-000000000001')$$,
  '42501', 'unrelated user cannot start a response for someone else');

-- ------------------------------------------------------------- alice: assigned user
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select tests.rows('select 1 from public.forms', 1, 'assigned user sees only the published form');
select tests.rows('select 1 from public.form_questions', 2, 'assigned user sees only active questions of published forms');
select tests.fails($$update public.profiles set role = 'admin'$$, '42501', 'a user cannot make themselves admin');
select tests.fails($$update public.profiles set must_change_password = true$$, '42501', 'a user cannot touch the password flag');
select tests.affects($$update public.profiles set full_name = 'Alice A' where email = 'alice@test'$$, 1, 'a user can rename themselves');
select tests.affects($$update public.profiles set full_name = 'Hacked' where email = 'bob@test'$$, 0, 'a user cannot rename others');
select tests.fails(
  $$select public.set_user_role('00000000-0000-0000-0000-0000000000a1', 'admin')$$,
  '42501', 'only admins can use set_user_role');
select tests.fails(
  $$insert into public.forms (title, created_by) values ('x', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', 'a user cannot create forms');
select tests.affects($$update public.forms set title = 'x'$$, 0, 'a user cannot edit forms');
select tests.affects($$delete from public.form_assignments$$, 0, 'a user cannot unassign');
select tests.fails(
  $$insert into public.form_submissions (assignment_id) values ('30000000-0000-0000-0000-000000000002')$$,
  '42501', 'no response for a draft form');

select tests.affects(
  $$insert into public.form_submissions (id, assignment_id) values ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001')$$,
  1, 'assigned user starts a draft');
select tests.fails(
  $$update public.form_submissions set status = 'submitted', submitted_at = now()$$,
  '23514', 'cannot submit while a required answer is missing');
select tests.fails(
  $$insert into public.form_answers (submission_id, question_id, value) values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000009', '"x"')$$,
  '42501', 'no answer for a question of another form');
select tests.fails(
  $$insert into public.form_answers (submission_id, question_id, value) values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '"four"')$$,
  '22023', 'the answer must match the question type');
select tests.affects(
  $$insert into public.form_answers (submission_id, question_id, value) values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '"Alice"')$$,
  1, 'assigned user answers in the draft');
select tests.affects(
  $$update public.form_submissions set status = 'submitted', submitted_at = now()$$,
  1, 'submits; the deactivated required question does not block');
select tests.rows($$select 1 from public.form_submissions where submitted_at is not null$$, 1, 'submitted_at is set');
select tests.affects($$update public.form_answers set value = '"Eve"'$$, 0, 'answers are frozen after submitting');
select tests.affects($$delete from public.form_answers$$, 0, 'answers cannot be deleted after submitting');
select tests.affects($$update public.form_submissions set status = 'draft', submitted_at = null$$, 0, 'no reopening unless the form allows it');
select tests.fails(
  $$insert into public.form_submissions (assignment_id) values ('30000000-0000-0000-0000-000000000001')$$,
  '23505', 'limit to one response');

-- ------------------------------------------------------------- bob cannot see alice's answers
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select tests.rows('select 1 from public.form_submissions', 0, 'unrelated user: no responses');
select tests.rows('select 1 from public.form_answers', 0, 'unrelated user: no answers');

-- ------------------------------------------------------------- admin
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select tests.rows('select 1 from public.forms', 2, 'admin sees all forms');
select tests.rows('select 1 from public.profiles', 4, 'admin sees all profiles');
select tests.rows('select 1 from public.form_answers', 1, 'admin reads answers');
select tests.affects($$update public.form_answers set value = '"changed"'$$, 0, 'admin cannot change answers');
select tests.fails($$delete from public.form_questions where id = '20000000-0000-0000-0000-000000000001'$$,
  '23503', 'a question with answers cannot be deleted');
select tests.affects($$update public.forms set allow_edit_after_submit = true where status = 'published'$$, 1, 'admin edits settings');
select public.set_user_role('00000000-0000-0000-0000-0000000000b0', 'admin');
select tests.rows($$select 1 from public.profiles where role = 'admin'$$, 2, 'admin changes roles');
select public.set_user_role('00000000-0000-0000-0000-0000000000b0', 'user');

-- ------------------------------------------------------------- reopening and closing
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select tests.affects($$update public.form_submissions set status = 'draft', submitted_at = null$$, 1, 'reopens when allowed');
select tests.rows($$select 1 from public.form_submissions where submitted_at is null$$, 1, 'reopening clears submitted_at');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.forms set is_accepting_responses = false where status = 'published';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select tests.affects($$update public.form_submissions set status = 'submitted', submitted_at = now()$$, 0, 'a closed form takes no submission');

-- ------------------------------------------------------------- branching: skipped sections are not required
reset role;
insert into public.forms (id, title, status, created_by)
values ('10000000-0000-0000-0000-000000000003', 'Branching', 'published', '00000000-0000-0000-0000-00000000000a');
insert into public.form_sections (id, form_id, order_index)
values ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 1);
insert into public.form_questions (id, form_id, section_id, title, question_type, options, settings)
select '20000000-0000-0000-0000-000000000011', form_id, id, 'Skip?', 'multiple_choice',
  '[{"id":"yes","label":"Yes","goTo":"submit"},{"id":"no","label":"No","goTo":null}]', '{"goToSectionBasedOnAnswer":true}'
from public.form_sections where form_id = '10000000-0000-0000-0000-000000000003' and order_index = 0;
insert into public.form_questions (form_id, section_id, title, question_type, is_required)
values ('10000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000002', 'Required later', 'short_answer', true);
insert into public.form_assignments (id, form_id, user_id, assigned_by)
values ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into public.form_submissions (id, assignment_id)
values ('40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004');
insert into public.form_answers (submission_id, question_id, value)
values ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000011', '{"optionId":"no"}');
select tests.fails(
  $$update public.form_submissions set status = 'submitted', submitted_at = now() where id = '40000000-0000-0000-0000-000000000004'$$,
  '23514', 'a visited section keeps its required question');
update public.form_answers set value = '{"optionId":"yes"}' where submission_id = '40000000-0000-0000-0000-000000000004';
select tests.affects(
  $$update public.form_submissions set status = 'submitted', submitted_at = now() where id = '40000000-0000-0000-0000-000000000004'$$,
  1, 'a skipped section is not required');

-- ------------------------------------------------------------- storage
select tests.affects(
  $$insert into storage.objects (bucket_id, name) values ('form-uploads', '00000000-0000-0000-0000-0000000000a1/s/q/a.pdf')$$,
  1, 'a user uploads into their own folder');
select tests.fails(
  $$insert into storage.objects (bucket_id, name) values ('form-uploads', '00000000-0000-0000-0000-0000000000b0/s/q/a.pdf')$$,
  '42501', 'no upload into someone else''s folder');
select tests.fails(
  $$insert into storage.objects (bucket_id, name) values ('form-media', 'f/q/a.png')$$,
  '42501', 'users cannot add question images');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select tests.rows($$select 1 from storage.objects where bucket_id = 'form-uploads'$$, 0, 'another user cannot read the file');
select tests.affects($$delete from storage.objects$$, 0, 'another user cannot delete the file');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select tests.rows($$select 1 from storage.objects where bucket_id = 'form-uploads'$$, 1, 'admin reads uploaded files');
select tests.affects($$insert into storage.objects (bucket_id, name) values ('form-media', 'f/q/a.png')$$, 1, 'admin adds a question image');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select tests.rows($$select 1 from storage.objects where bucket_id = 'form-media'$$, 1, 'signed-in users read question images');
