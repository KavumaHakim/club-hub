import { supabase } from './supabaseClient';
import { notifyAllUsers, notifyUsers } from './apiService';
import { runChallengeTests } from './challengeRunner';
import type {
  ChallengeIoStyle,
  ChallengeLanguage,
  ChallengeTestCase,
  CodingTest,
  CodingTestAnswer,
  CodingTestAttempt,
  CodingTestProblem,
} from '../types';

// Timed coding tests. The clock lives in the database: start_coding_test stamps the
// start and deadline, save_coding_test_answer refuses saves after the deadline, and
// members can't write attempts or answers any other way. Hidden cases and reference
// solutions are readable by approved patrons only (row level security), so the
// queries below return them for patrons and leave them out for members.

const toTest = (r: any): CodingTest => ({
  id: r.id,
  title: r.title,
  instructions: r.instructions || '',
  timeLimitMinutes: r.time_limit_minutes,
  opensAt: r.opens_at,
  closesAt: r.closes_at,
  status: r.status,
  assignToAll: !!r.assign_to_all,
  createdBy: r.created_by || undefined,
  createdAt: r.created_at,
});

const toAttempt = (r: any): CodingTestAttempt => ({
  id: r.id,
  testId: r.test_id,
  userId: r.user_uid,
  startedAt: r.started_at,
  deadlineAt: r.deadline_at,
  finishedAt: r.finished_at || undefined,
  score: r.score === null || r.score === undefined ? undefined : Number(r.score),
  maxScore: r.max_score ?? 0,
  gradedAt: r.graded_at || undefined,
});

const toAnswer = (r: any): CodingTestAnswer => ({
  attemptId: r.attempt_id,
  problemId: r.problem_id,
  code: r.code || '',
  savedAt: r.saved_at,
  testsPassed: r.tests_passed ?? undefined,
  testsTotal: r.tests_total ?? undefined,
  pointsAwarded: r.points_awarded === null || r.points_awarded === undefined ? undefined : Number(r.points_awarded),
  gradedAt: r.graded_at || undefined,
});

/** Database errors raised by the clock functions carry a sentence meant for the member. */
export const testErrorMessage = (error: any, fallback: string): string => {
  const msg = typeof error?.message === 'string' ? error.message : '';
  return msg && !/^(fetch|network|failed to fetch)/i.test(msg) ? msg : fallback;
};

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** Tests the caller can see: all of them for patrons, assigned and published ones for members. */
export const getCodingTests = async (): Promise<CodingTest[]> => {
  const { data, error } = await supabase.from('coding_tests').select('*').order('opens_at', { ascending: false });
  if (error) throw error;
  const tests = (data || []).map(toTest);
  if (tests.length === 0) return tests;
  const { data: counts } = await supabase.rpc('coding_test_problem_counts', { p_test_ids: tests.map((t) => t.id) });
  const byId = new Map<string, { problem_count: number; total_points: number }>((counts || []).map((c: any) => [c.test_id, c]));
  return tests.map((t) => ({
    ...t,
    problemCount: byId.get(t.id)?.problem_count ?? 0,
    totalPoints: byId.get(t.id)?.total_points ?? 0,
  }));
};

/** Problems with their cases. Members get these only after starting, and only the sample cases. */
export const getTestProblems = async (testId: string, withAnswerKeys = false): Promise<CodingTestProblem[]> => {
  const { data, error } = await supabase
    .from('coding_test_problems')
    .select('*, coding_test_cases (*)')
    .eq('test_id', testId)
    .order('position', { ascending: true });
  if (error) throw error;
  const problems: CodingTestProblem[] = (data || []).map((p: any) => ({
    id: p.id,
    testId: p.test_id,
    position: p.position,
    title: p.title,
    statement: p.statement || '',
    language: p.language as ChallengeLanguage,
    ioStyle: p.io_style as ChallengeIoStyle,
    starterCode: p.starter_code || '',
    points: p.points,
    testCases: [...(p.coding_test_cases || [])]
      .sort((a: any, b: any) => a.position - b.position)
      .map((c: any): ChallengeTestCase => ({
        id: c.id,
        input: c.input,
        expectedOutput: c.expected_output,
        hidden: !!c.hidden,
      })),
  }));
  if (withAnswerKeys && problems.length) {
    const { data: keys } = await supabase
      .from('coding_test_answer_keys')
      .select('*')
      .in('problem_id', problems.map((p) => p.id));
    const byId = new Map<string, string>((keys || []).map((k: any) => [k.problem_id, k.reference_solution]));
    problems.forEach((p) => { p.referenceSolution = byId.get(p.id) || ''; });
  }
  return problems;
};

export const getAssignedUserIds = async (testId: string): Promise<string[]> => {
  const { data, error } = await supabase.from('coding_test_assignments').select('user_uid').eq('test_id', testId);
  if (error) throw error;
  return (data || []).map((r: any) => r.user_uid);
};

/** The caller's own attempts (members), or every attempt at one test (patrons). */
export const getAttempts = async (testId?: string): Promise<CodingTestAttempt[]> => {
  let query = supabase.from('coding_test_attempts').select('*');
  if (testId) query = query.eq('test_id', testId);
  const { data, error } = await query.order('started_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(toAttempt);
};

export const getAnswers = async (attemptIds: string[]): Promise<CodingTestAnswer[]> => {
  if (attemptIds.length === 0) return [];
  const { data, error } = await supabase.from('coding_test_answers').select('*').in('attempt_id', attemptIds);
  if (error) throw error;
  return (data || []).map(toAnswer);
};

// ---------------------------------------------------------------------------
// Taking a test (members)
// ---------------------------------------------------------------------------

/** Starts the clock, or returns the attempt already running so a refresh resumes it. */
export const startTest = async (testId: string): Promise<CodingTestAttempt> => {
  const { data, error } = await supabase.rpc('start_coding_test', { p_test_id: testId });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return toAttempt(row);
};

/** Saves code for one problem; returns the database's time of the save. */
export const saveAnswer = async (attemptId: string, problemId: string, code: string): Promise<string> => {
  const { data, error } = await supabase.rpc('save_coding_test_answer', {
    p_attempt_id: attemptId,
    p_problem_id: problemId,
    p_code: code,
  });
  if (error) throw error;
  return String(data);
};

export const finishTest = async (attemptId: string): Promise<CodingTestAttempt> => {
  const { data, error } = await supabase.rpc('finish_coding_test', { p_attempt_id: attemptId });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return toAttempt(row);
};

// ---------------------------------------------------------------------------
// Writing tests (patrons)
// ---------------------------------------------------------------------------

export interface CodingTestDraftProblem {
  title: string;
  statement: string;
  language: ChallengeLanguage;
  ioStyle: ChallengeIoStyle;
  starterCode: string;
  referenceSolution: string;
  points: number;
  testCases: ChallengeTestCase[];
}

export interface CodingTestDraft {
  id?: string;
  title: string;
  instructions: string;
  timeLimitMinutes: number;
  opensAt: string;
  closesAt: string;
  assignToAll: boolean;
  assignedUserIds: string[];
  problems: CodingTestDraftProblem[];
}

/**
 * Saves a test with its problems, cases, answer keys and assignments. Problems are
 * replaced wholesale, which is only safe before anyone has started: once a member
 * has an attempt, pass `lockProblems` and only the details and assignments change.
 */
export const saveTest = async (draft: CodingTestDraft, createdBy: string, lockProblems = false): Promise<string> => {
  const row = {
    title: draft.title.trim(),
    instructions: draft.instructions,
    time_limit_minutes: draft.timeLimitMinutes,
    opens_at: new Date(draft.opensAt).toISOString(),
    closes_at: new Date(draft.closesAt).toISOString(),
    assign_to_all: draft.assignToAll,
    updated_at: new Date().toISOString(),
  };

  let testId = draft.id;
  if (testId) {
    const { error } = await supabase.from('coding_tests').update(row).eq('id', testId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase
      .from('coding_tests')
      .insert({ ...row, status: 'DRAFT', created_by: createdBy })
      .select('id')
      .single();
    if (error) throw error;
    testId = data.id as string;
  }

  if (!lockProblems) {
    const { error: delError } = await supabase.from('coding_test_problems').delete().eq('test_id', testId);
    if (delError) throw delError;
    for (const [index, p] of draft.problems.entries()) {
      const { data: inserted, error } = await supabase
        .from('coding_test_problems')
        .insert({
          test_id: testId,
          position: index,
          title: p.title.trim() || `Problem ${index + 1}`,
          statement: p.statement,
          language: p.language,
          io_style: p.ioStyle,
          starter_code: p.starterCode,
          points: Math.max(1, Math.round(p.points) || 1),
        })
        .select('id')
        .single();
      if (error) throw error;
      const problemId = inserted.id as string;
      const cases = p.testCases
        .filter((c) => c.input.trim() !== '' || c.expectedOutput.trim() !== '')
        .map((c, i) => ({
          problem_id: problemId,
          position: i,
          input: c.input,
          expected_output: c.expectedOutput,
          hidden: c.hidden,
        }));
      if (cases.length) {
        const { error: caseError } = await supabase.from('coding_test_cases').insert(cases);
        if (caseError) throw caseError;
      }
      if (p.referenceSolution.trim()) {
        const { error: keyError } = await supabase
          .from('coding_test_answer_keys')
          .insert({ problem_id: problemId, reference_solution: p.referenceSolution });
        if (keyError) throw keyError;
      }
    }
  }

  await setAssignments(testId, draft.assignedUserIds);
  return testId;
};

const setAssignments = async (testId: string, userIds: string[]) => {
  const current = await getAssignedUserIds(testId);
  const wanted = new Set(userIds);
  const toRemove = current.filter((uid) => !wanted.has(uid));
  const toAdd = [...wanted].filter((uid) => !current.includes(uid));
  if (toRemove.length) {
    const { error } = await supabase.from('coding_test_assignments').delete().eq('test_id', testId).in('user_uid', toRemove);
    if (error) throw error;
  }
  if (toAdd.length) {
    const { error } = await supabase.from('coding_test_assignments').insert(toAdd.map((uid) => ({ test_id: testId, user_uid: uid })));
    if (error) throw error;
  }
};

/** Publishing makes the test visible to the members it's assigned to and tells them. */
export const publishTest = async (test: CodingTest, publishedBy: string): Promise<void> => {
  const { error } = await supabase.from('coding_tests').update({ status: 'PUBLISHED', updated_at: new Date().toISOString() }).eq('id', test.id);
  if (error) throw error;
  const message = `New test: ${test.title} (${test.timeLimitMinutes} min). Open Tests to start it.`;
  try {
    if (test.assignToAll) {
      await notifyAllUsers(message, 'tests', publishedBy);
    } else {
      await notifyUsers(await getAssignedUserIds(test.id), message, 'tests', publishedBy);
    }
  } catch (e) {
    console.warn('Could not notify members about the test', e);
  }
};

export const setTestStatus = async (testId: string, status: 'DRAFT' | 'PUBLISHED' | 'CLOSED'): Promise<void> => {
  const { error } = await supabase.from('coding_tests').update({ status, updated_at: new Date().toISOString() }).eq('id', testId);
  if (error) throw error;
};

export const deleteTest = async (testId: string): Promise<void> => {
  const { error } = await supabase.from('coding_tests').delete().eq('id', testId);
  if (error) throw error;
};

/** Deletes attempts, and their answers with them, so those members can start the test again. */
export const resetAttempts = async (attemptIds: string[]): Promise<void> => {
  const { error } = await supabase.from('coding_test_attempts').delete().in('id', attemptIds);
  if (error) throw error;
};

// ---------------------------------------------------------------------------
// Grading (patrons): runs in the patron's browser with the hidden cases
// ---------------------------------------------------------------------------

export interface GradeProgress {
  done: number;
  total: number;
}

/**
 * Runs every answer of every attempt against all of its problem's cases, awards each
 * problem's points in proportion to the cases passed, and saves the scores. Attempts
 * still inside their time are skipped. Returns how many attempts were graded.
 */
export const gradeAttempts = async (
  problems: CodingTestProblem[],
  attempts: CodingTestAttempt[],
  graderId: string,
  onProgress?: (p: GradeProgress) => void,
): Promise<number> => {
  const now = Date.now();
  const ready = attempts.filter((a) => a.finishedAt || new Date(a.deadlineAt).getTime() + 30000 < now);
  const answers = await getAnswers(ready.map((a) => a.id));
  const total = ready.length * problems.length;
  let done = 0;

  for (const attempt of ready) {
    let score = 0;
    for (const problem of problems) {
      const answer = answers.find((x) => x.attemptId === attempt.id && x.problemId === problem.id);
      const cases = problem.testCases;
      let passed = 0;
      if (answer && answer.code.trim() && cases.length) {
        try {
          const run = await runChallengeTests(problem.language, answer.code, cases);
          passed = run.passed;
        } catch (e) {
          console.warn('Grading run failed', e);
          throw new Error('The code runner could not start. Check your connection and try again.');
        }
      }
      const points = cases.length ? Math.round((problem.points * passed / cases.length) * 100) / 100 : 0;
      score += points;
      const { error } = await supabase.from('coding_test_answers').upsert(
        {
          attempt_id: attempt.id,
          problem_id: problem.id,
          code: answer?.code ?? '',
          saved_at: answer?.savedAt ?? attempt.startedAt,
          tests_passed: passed,
          tests_total: cases.length,
          points_awarded: points,
          graded_at: new Date().toISOString(),
        },
        { onConflict: 'attempt_id,problem_id' },
      );
      if (error) throw error;
      done += 1;
      onProgress?.({ done, total });
    }
    const { error } = await supabase
      .from('coding_test_attempts')
      .update({ score: Math.round(score * 100) / 100, graded_at: new Date().toISOString(), graded_by: graderId })
      .eq('id', attempt.id);
    if (error) throw error;
  }
  return ready.length;
};
