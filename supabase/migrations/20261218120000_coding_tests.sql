-- Timed coding tests.
--
-- A patron writes a test (one or more problems, each with test cases), sets a time
-- limit and an open/close window, and assigns it to chosen members or the whole club.
-- A member presses Start, the database stamps the start and the deadline, and every
-- save after the deadline (plus a 30 second grace for a slow connection) is refused.
--
-- Hidden test cases and reference solutions are readable by approved patrons only, so
-- they never reach a member's browser. Members can't write their attempts or answers
-- directly: they go through start_coding_test, save_coding_test_answer and
-- finish_coding_test, which check the clock. Scores are written by an approved patron
-- (the "Grade all" button runs every answer against every test in the patron's
-- browser).
--
-- Every table has row level security from the start.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- is_patron() only checks the role, and a patron sign-up starts as PENDING, so the
-- new tables use this stricter check.
create or replace function public.is_approved_patron()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users
    where uid = auth.uid()::text and role = 'PATRON' and status = 'APPROVED'
  );
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.coding_tests (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  instructions text not null default '',
  time_limit_minutes integer not null check (time_limit_minutes between 1 and 600),
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'CLOSED')),
  assign_to_all boolean not null default false,
  created_by text references public.users(uid) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coding_tests_window_check check (closes_at > opens_at)
);

create table if not exists public.coding_test_problems (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.coding_tests(id) on delete cascade,
  position integer not null default 0,
  title text not null check (length(btrim(title)) > 0),
  statement text not null default '',
  language text not null default 'python' check (language in ('python', 'javascript')),
  io_style text not null default 'stdio' check (io_style in ('function', 'stdio')),
  starter_code text not null default '',
  points integer not null default 10 check (points between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists coding_test_problems_test_idx on public.coding_test_problems(test_id, position);

create table if not exists public.coding_test_cases (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.coding_test_problems(id) on delete cascade,
  position integer not null default 0,
  input text not null default '',
  expected_output text not null default '',
  hidden boolean not null default true
);
create index if not exists coding_test_cases_problem_idx on public.coding_test_cases(problem_id, position);

-- The reference solution sits apart from the problem, which members can read once
-- they start.
create table if not exists public.coding_test_answer_keys (
  problem_id uuid primary key references public.coding_test_problems(id) on delete cascade,
  reference_solution text not null default ''
);

create table if not exists public.coding_test_assignments (
  test_id uuid not null references public.coding_tests(id) on delete cascade,
  user_uid text not null references public.users(uid) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (test_id, user_uid)
);
create index if not exists coding_test_assignments_user_idx on public.coding_test_assignments(user_uid);

create table if not exists public.coding_test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.coding_tests(id) on delete cascade,
  user_uid text not null references public.users(uid) on delete cascade,
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  finished_at timestamptz,
  score numeric(8,2),
  max_score integer not null default 0,
  graded_at timestamptz,
  graded_by text references public.users(uid) on delete set null,
  unique (test_id, user_uid)
);
create index if not exists coding_test_attempts_user_idx on public.coding_test_attempts(user_uid);

create table if not exists public.coding_test_answers (
  attempt_id uuid not null references public.coding_test_attempts(id) on delete cascade,
  problem_id uuid not null references public.coding_test_problems(id) on delete cascade,
  code text not null default '' check (length(code) <= 100000),
  saved_at timestamptz not null default now(),
  tests_passed integer check (tests_passed >= 0),
  tests_total integer check (tests_total >= 0),
  points_awarded numeric(8,2),
  graded_at timestamptz,
  primary key (attempt_id, problem_id)
);
create index if not exists coding_test_answers_problem_idx on public.coding_test_answers(problem_id);

-- ---------------------------------------------------------------------------
-- Who can see a test
-- ---------------------------------------------------------------------------

-- A published (or closed) test assigned to the caller, or to the whole club when the
-- caller is an approved member.
create or replace function public.is_assigned_coding_test(p_test_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.coding_tests t
    where t.id = p_test_id
      and t.status in ('PUBLISHED', 'CLOSED')
      and (
        exists (
          select 1 from public.coding_test_assignments a
          where a.test_id = t.id and a.user_uid = auth.uid()::text
        )
        or (
          t.assign_to_all
          and exists (
            select 1 from public.users u
            where u.uid = auth.uid()::text and u.status = 'APPROVED'
          )
        )
      )
  );
$$;

-- The caller has started this test, so its problems and sample tests are theirs to read.
create or replace function public.has_started_coding_test(p_test_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.coding_test_attempts
    where test_id = p_test_id and user_uid = auth.uid()::text
  );
$$;

create or replace function public.coding_test_of_problem(p_problem_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select test_id from public.coding_test_problems where id = p_problem_id;
$$;

create or replace function public.owns_coding_test_attempt(p_attempt_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.coding_test_attempts
    where id = p_attempt_id and user_uid = auth.uid()::text
  );
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.coding_tests enable row level security;
alter table public.coding_test_problems enable row level security;
alter table public.coding_test_cases enable row level security;
alter table public.coding_test_answer_keys enable row level security;
alter table public.coding_test_assignments enable row level security;
alter table public.coding_test_attempts enable row level security;
alter table public.coding_test_answers enable row level security;

-- Tests: members see the ones assigned to them; patrons manage all of them.
drop policy if exists "Coding tests read" on public.coding_tests;
create policy "Coding tests read" on public.coding_tests for select to authenticated
  using (public.is_approved_patron() or public.is_assigned_coding_test(id));
drop policy if exists "Coding tests manage" on public.coding_tests;
create policy "Coding tests manage" on public.coding_tests for all to authenticated
  using (public.is_approved_patron()) with check (public.is_approved_patron());

-- Problems: readable only after the member has started, so nobody reads ahead of the clock.
drop policy if exists "Coding test problems read" on public.coding_test_problems;
create policy "Coding test problems read" on public.coding_test_problems for select to authenticated
  using (public.is_approved_patron() or public.has_started_coding_test(test_id));
drop policy if exists "Coding test problems manage" on public.coding_test_problems;
create policy "Coding test problems manage" on public.coding_test_problems for all to authenticated
  using (public.is_approved_patron()) with check (public.is_approved_patron());

-- Test cases: members only ever see the sample (not hidden) cases, after starting.
drop policy if exists "Coding test cases read" on public.coding_test_cases;
create policy "Coding test cases read" on public.coding_test_cases for select to authenticated
  using (
    public.is_approved_patron()
    or (not hidden and public.has_started_coding_test(public.coding_test_of_problem(problem_id)))
  );
drop policy if exists "Coding test cases manage" on public.coding_test_cases;
create policy "Coding test cases manage" on public.coding_test_cases for all to authenticated
  using (public.is_approved_patron()) with check (public.is_approved_patron());

-- Reference solutions: patrons only.
drop policy if exists "Coding test answer keys manage" on public.coding_test_answer_keys;
create policy "Coding test answer keys manage" on public.coding_test_answer_keys for all to authenticated
  using (public.is_approved_patron()) with check (public.is_approved_patron());

-- Assignments: members see their own; patrons manage all.
drop policy if exists "Coding test assignments read" on public.coding_test_assignments;
create policy "Coding test assignments read" on public.coding_test_assignments for select to authenticated
  using (public.is_approved_patron() or user_uid = auth.uid()::text);
drop policy if exists "Coding test assignments manage" on public.coding_test_assignments;
create policy "Coding test assignments manage" on public.coding_test_assignments for all to authenticated
  using (public.is_approved_patron()) with check (public.is_approved_patron());

-- Attempts: members read their own and change them only through the functions below;
-- patrons read all and write scores.
drop policy if exists "Coding test attempts read" on public.coding_test_attempts;
create policy "Coding test attempts read" on public.coding_test_attempts for select to authenticated
  using (public.is_approved_patron() or user_uid = auth.uid()::text);
drop policy if exists "Coding test attempts grade" on public.coding_test_attempts;
create policy "Coding test attempts grade" on public.coding_test_attempts for update to authenticated
  using (public.is_approved_patron()) with check (public.is_approved_patron());
drop policy if exists "Coding test attempts remove" on public.coding_test_attempts;
create policy "Coding test attempts remove" on public.coding_test_attempts for delete to authenticated
  using (public.is_approved_patron());

-- Answers: the same split as attempts.
drop policy if exists "Coding test answers read" on public.coding_test_answers;
create policy "Coding test answers read" on public.coding_test_answers for select to authenticated
  using (public.is_approved_patron() or public.owns_coding_test_attempt(attempt_id));
drop policy if exists "Coding test answers grade" on public.coding_test_answers;
create policy "Coding test answers grade" on public.coding_test_answers for all to authenticated
  using (public.is_approved_patron()) with check (public.is_approved_patron());

-- ---------------------------------------------------------------------------
-- The clock: members start, save and finish only through these
-- ---------------------------------------------------------------------------

-- Starts the caller's attempt, or returns the one already running (so a refresh or a
-- second device resumes the same clock). The deadline is the time limit from now, cut
-- short by the test's closing time.
create or replace function public.start_coding_test(p_test_id uuid)
returns public.coding_test_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_test public.coding_tests;
  v_attempt public.coding_test_attempts;
begin
  if v_uid is null then
    raise exception 'Sign in to start this test.' using errcode = '28000';
  end if;

  select * into v_attempt from public.coding_test_attempts where test_id = p_test_id and user_uid = v_uid;
  if found then
    return v_attempt;
  end if;

  select * into v_test from public.coding_tests where id = p_test_id;
  if not found or not public.is_assigned_coding_test(p_test_id) then
    raise exception 'This test is not assigned to you.' using errcode = '42501';
  end if;
  if v_test.status <> 'PUBLISHED' then
    raise exception 'This test is closed.' using errcode = 'P0001';
  end if;
  if now() < v_test.opens_at then
    raise exception 'This test has not opened yet.' using errcode = 'P0001';
  end if;
  if now() >= v_test.closes_at then
    raise exception 'This test has closed.' using errcode = 'P0001';
  end if;

  insert into public.coding_test_attempts (test_id, user_uid, started_at, deadline_at, max_score)
  values (
    p_test_id,
    v_uid,
    now(),
    least(now() + make_interval(mins => v_test.time_limit_minutes), v_test.closes_at),
    coalesce((select sum(points) from public.coding_test_problems where test_id = p_test_id), 0)
  )
  on conflict (test_id, user_uid) do nothing
  returning * into v_attempt;

  if v_attempt.id is null then
    -- Another tab started it a moment ago.
    select * into v_attempt from public.coding_test_attempts where test_id = p_test_id and user_uid = v_uid;
  end if;
  return v_attempt;
end;
$$;

-- Saves the caller's code for one problem. Refused once the attempt is finished, or
-- more than 30 seconds after the deadline (the grace covers a save sent at 0:00 over a
-- slow connection). Returns the time the database recorded.
create or replace function public.save_coding_test_answer(p_attempt_id uuid, p_problem_id uuid, p_code text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.coding_test_attempts;
begin
  select * into v_attempt from public.coding_test_attempts
  where id = p_attempt_id and user_uid = auth.uid()::text;
  if not found then
    raise exception 'This attempt is not yours.' using errcode = '42501';
  end if;
  if v_attempt.finished_at is not null then
    raise exception 'You have already handed in this test.' using errcode = 'P0001';
  end if;
  if now() > v_attempt.deadline_at + interval '30 seconds' then
    raise exception 'Time is up, so this change was not saved.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.coding_test_problems where id = p_problem_id and test_id = v_attempt.test_id
  ) then
    raise exception 'That problem is not part of this test.' using errcode = '22023';
  end if;
  if length(coalesce(p_code, '')) > 100000 then
    raise exception 'The code is too long to save.' using errcode = '22001';
  end if;

  insert into public.coding_test_answers (attempt_id, problem_id, code, saved_at)
  values (p_attempt_id, p_problem_id, coalesce(p_code, ''), now())
  on conflict (attempt_id, problem_id)
  do update set code = excluded.code, saved_at = excluded.saved_at;

  return now();
end;
$$;

-- Hands the test in. Allowed at any time, also after the deadline (it changes no code).
create or replace function public.finish_coding_test(p_attempt_id uuid)
returns public.coding_test_attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.coding_test_attempts;
begin
  update public.coding_test_attempts
  set finished_at = coalesce(finished_at, least(now(), deadline_at + interval '30 seconds'))
  where id = p_attempt_id and user_uid = auth.uid()::text
  returning * into v_attempt;
  if not found then
    raise exception 'This attempt is not yours.' using errcode = '42501';
  end if;
  return v_attempt;
end;
$$;

-- Before a member starts, the list shows how many problems a test has without
-- revealing them.
create or replace function public.coding_test_problem_counts(p_test_ids uuid[])
returns table (test_id uuid, problem_count integer, total_points integer)
language sql
stable
security definer
set search_path = public
as $$
  select p.test_id, count(*)::integer, coalesce(sum(p.points), 0)::integer
  from public.coding_test_problems p
  where p.test_id = any (p_test_ids)
    and (public.is_approved_patron() or public.is_assigned_coding_test(p.test_id))
  group by p.test_id;
$$;

-- ---------------------------------------------------------------------------
-- Function access: signed-in users only
-- ---------------------------------------------------------------------------

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.is_approved_patron()',
    'public.is_assigned_coding_test(uuid)',
    'public.has_started_coding_test(uuid)',
    'public.coding_test_of_problem(uuid)',
    'public.owns_coding_test_attempt(uuid)',
    'public.start_coding_test(uuid)',
    'public.save_coding_test_answer(uuid, uuid, text)',
    'public.finish_coding_test(uuid)',
    'public.coding_test_problem_counts(uuid[])'
  ]
  loop
    execute format('revoke all on function %s from public', f);
    execute format('revoke all on function %s from anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Verify
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'coding_tests', 'coding_test_problems', 'coding_test_cases', 'coding_test_answer_keys',
    'coding_test_assignments', 'coding_test_attempts', 'coding_test_answers'
  ]
  loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'Row level security is off on %', t;
    end if;
  end loop;
end;
$$;
