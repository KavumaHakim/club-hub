import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CodingTest, CodingTestAnswer, CodingTestAttempt, CodingTestProblem, User } from '../types';
import { useData } from '../DataContext';
import {
    deleteTest,
    getAnswers,
    getAttempts,
    getCodingTests,
    getTestProblems,
    gradeAttempts,
    publishTest,
    resetAttempts,
    setTestStatus,
    startTest,
    testErrorMessage,
} from '../services/codingTestService';
import CodingTestBuilder from './CodingTestBuilder';
import CodingTestTaking from './CodingTestTaking';
import ConfirmationModal from './ConfirmationModal';
import { PageIntro, EmptyState, EYEBROW, BTN_PRIMARY, BTN_SECONDARY } from './SplitKit';
import { PlusCircleIcon } from './icons/PlusCircleIcon';
import { XIcon } from './icons/XIcon';
import { ChevronDownIcon } from './icons/ChevronDownIcon';
import { ChevronUpIcon } from './icons/ChevronUpIcon';

// Timed coding tests. Patrons build tests (by hand or with AI drafts), assign them and
// grade them; members see the tests assigned to them, start the clock and hand in.
// Timing and who can read what are enforced in the database; see
// supabase/migrations/20261218120000_coding_tests.sql.

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const STATUS_TONE: Record<CodingTest['status'], string> = {
    DRAFT: 'bg-ch-surface text-ch-muted',
    PUBLISHED: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    CLOSED: 'bg-ch-surface text-ch-text',
};

const fmtScore = (n?: number) => (n === undefined ? '' : Number.isInteger(n) ? String(n) : n.toFixed(1));

// ---------------------------------------------------------------------------
// Results (patrons)
// ---------------------------------------------------------------------------

const TestResults: React.FC<{
    test: CodingTest;
    currentUser: User;
    onClose: () => void;
}> = ({ test, currentUser, onClose }) => {
    const { allUsers, showToast, showAlert } = useData();
    const [problems, setProblems] = useState<CodingTestProblem[]>([]);
    const [attempts, setAttempts] = useState<CodingTestAttempt[]>([]);
    const [answers, setAnswers] = useState<CodingTestAnswer[]>([]);
    const [loading, setLoading] = useState(true);
    const [grading, setGrading] = useState<{ done: number; total: number } | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [confirmReset, setConfirmReset] = useState<CodingTestAttempt[] | null>(null);
    const [resetting, setResetting] = useState(false);

    const load = useCallback(async () => {
        const [ps, ats] = await Promise.all([getTestProblems(test.id, true), getAttempts(test.id)]);
        setProblems(ps);
        setAttempts(ats);
        setAnswers(ats.length ? await getAnswers(ats.map(a => a.id)) : []);
    }, [test.id]);

    useEffect(() => {
        load()
            .catch(e => showToast(testErrorMessage(e, 'Could not load the results.'), 'error'))
            .finally(() => setLoading(false));
    }, [load, showToast]);

    const name = (uid: string) => allUsers.find(u => u.uid === uid)?.name || 'Former member';
    const now = Date.now();
    const inProgress = (a: CodingTestAttempt) => !a.finishedAt && new Date(a.deadlineAt).getTime() + 30000 >= now;
    const sorted = useMemo(
        () => [...attempts].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || name(a.userId).localeCompare(name(b.userId))),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [attempts, allUsers],
    );
    const ungraded = attempts.filter(a => !a.gradedAt && !inProgress(a)).length;
    // Members still working are left out: deleting a live attempt would lock them out mid-test.
    const resettable = attempts.filter(a => !inProgress(a));
    const canRetake = test.status === 'PUBLISHED' && new Date(test.closesAt).getTime() > now;

    const gradeAll = async () => {
        setGrading({ done: 0, total: 0 });
        try {
            const count = await gradeAttempts(problems, attempts, currentUser.uid, setGrading);
            await load();
            showToast(count ? `Marked ${count} ${count === 1 ? 'test' : 'tests'}.` : 'Nothing to mark yet.', 'success');
        } catch (e) {
            console.error(e);
            showAlert({ title: 'Marking stopped', message: testErrorMessage(e, 'Please try again.'), type: 'error' });
        } finally {
            setGrading(null);
        }
    };

    const reset = async (chosen: CodingTestAttempt[]) => {
        setResetting(true);
        try {
            await resetAttempts(chosen.map(a => a.id));
            showToast(`Reset ${chosen.length} ${chosen.length === 1 ? 'result' : 'results'}.`, 'success');
            await load();
        } catch (e) {
            console.error(e);
            showAlert({ title: 'Could not reset', message: testErrorMessage(e, 'Please try again.'), type: 'error' });
        } finally {
            setResetting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="flex max-h-[92vh] w-full max-w-3xl flex-col border-2 border-ch-rule bg-ch-bg">
                <div className="flex flex-none items-center justify-between gap-3 border-b border-ch-divider px-6 py-4">
                    <div className="min-w-0">
                        <p className={EYEBROW}>Results</p>
                        <h3 className="truncate text-[20px] font-extrabold tracking-[-0.02em] text-ch-text">{test.title}</h3>
                    </div>
                    <button onClick={onClose} className="text-ch-muted hover:text-ch-text" title="Close"><XIcon /></button>
                </div>

                <div className="flex flex-none flex-wrap items-center gap-3 border-b border-ch-divider px-6 py-3">
                    <p className="flex-1 text-xs text-ch-muted">
                        {attempts.length} started · {attempts.filter(a => !inProgress(a)).length} handed in · {ungraded} waiting to be marked.
                        {' '}Marking runs every answer against all test cases, hidden ones included, in this browser.
                    </p>
                    <button onClick={() => setConfirmReset(resettable)} disabled={!!grading || resetting || loading || resettable.length === 0} className={BTN_SECONDARY}>
                        Reset all
                    </button>
                    <button onClick={gradeAll} disabled={!!grading || resetting || loading || ungraded === 0} className={BTN_PRIMARY}>
                        {grading ? `Marking ${grading.done}/${grading.total || '…'}` : ungraded ? `Mark ${ungraded}` : 'All marked'}
                    </button>
                </div>

                <div className="custom-scrollbar flex-1 overflow-y-auto">
                    {loading ? (
                        <p className="p-6 text-sm text-ch-muted">Loading results…</p>
                    ) : attempts.length === 0 ? (
                        <p className="p-6 text-sm text-ch-muted">Nobody has started this test yet.</p>
                    ) : (
                        sorted.map(a => {
                            const mine = answers.filter(x => x.attemptId === a.id);
                            const isOpen = open === a.id;
                            return (
                                <div key={a.id} className="border-b border-ch-divider">
                                    <button onClick={() => setOpen(isOpen ? null : a.id)} className="flex w-full items-center gap-3 px-6 py-3 text-left hover:bg-ch-surface">
                                        {isOpen ? <ChevronUpIcon className="h-4 w-4 text-ch-muted" /> : <ChevronDownIcon className="h-4 w-4 text-ch-muted" />}
                                        <span className="flex-1 truncate text-sm font-bold text-ch-text">{name(a.userId)}</span>
                                        <span className="text-xs text-ch-muted">
                                            {inProgress(a) ? 'Still working' : a.finishedAt ? `Handed in ${fmtDate(a.finishedAt)}` : 'Ran out of time'}
                                        </span>
                                        <span className="w-20 text-right text-sm font-extrabold tabular-nums text-ch-text">
                                            {a.gradedAt ? `${fmtScore(a.score)}/${a.maxScore}` : '–'}
                                        </span>
                                    </button>
                                    {isOpen && (
                                        <div className="space-y-3 px-6 pb-4">
                                            {problems.map(p => {
                                                const ans = mine.find(x => x.problemId === p.id);
                                                return (
                                                    <div key={p.id} className="border border-ch-divider">
                                                        <div className="flex items-center justify-between bg-ch-surface px-3 py-1.5 text-xs">
                                                            <span className="font-bold text-ch-text">{p.title}</span>
                                                            <span className="text-ch-muted">
                                                                {ans?.gradedAt ? `${ans.testsPassed}/${ans.testsTotal} tests · ${fmtScore(ans.pointsAwarded)}/${p.points} pts` : 'Not marked'}
                                                            </span>
                                                        </div>
                                                        <pre className="custom-scrollbar max-h-60 overflow-auto whitespace-pre px-3 py-2 font-mono text-xs text-ch-text">
                                                            {ans?.code?.trim() ? ans.code : <span className="text-ch-muted">(no answer)</span>}
                                                        </pre>
                                                    </div>
                                                );
                                            })}
                                            {!inProgress(a) && (
                                                <button
                                                    onClick={() => setConfirmReset([a])}
                                                    disabled={!!grading || resetting}
                                                    className="text-[13px] font-bold text-red-600 hover:underline disabled:opacity-50 dark:text-red-400"
                                                >
                                                    Reset so {name(a.userId)} can retake
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
            <ConfirmationModal
                isOpen={!!confirmReset}
                onClose={() => setConfirmReset(null)}
                onConfirm={() => { if (confirmReset) void reset(confirmReset); }}
                title={confirmReset?.length === 1 ? `Reset ${name(confirmReset[0].userId)}'s result?` : `Reset ${confirmReset?.length} results?`}
                message={`The answers and scores will be deleted. This can't be undone. ${canRetake
                    ? 'They can start again straight away.'
                    : 'This test is closed, so nobody can retake it until you reopen it with a later closing time.'}`}
                confirmText="Reset"
                isDangerous
            />
        </div>
    );
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const CodingTests: React.FC<{ currentUser: User; theme: 'light' | 'dark'; isVisible: boolean }> = ({ currentUser, theme, isVisible }) => {
    const { showToast, showAlert } = useData();
    const isPatron = currentUser.role === 'PATRON' && currentUser.status === 'APPROVED';
    const [tests, setTests] = useState<CodingTest[]>([]);
    const [attempts, setAttempts] = useState<CodingTestAttempt[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [editing, setEditing] = useState<CodingTest | null | 'new'>(null);
    const [results, setResults] = useState<CodingTest | null>(null);
    const [confirmDelete, setConfirmDelete] = useState<CodingTest | null>(null);
    const [taking, setTaking] = useState<{ test: CodingTest; attempt: CodingTestAttempt } | null>(null);
    const [startingId, setStartingId] = useState<string | null>(null);
    const [confirmStart, setConfirmStart] = useState<CodingTest | null>(null);

    const load = useCallback(async () => {
        try {
            const [ts, ats] = await Promise.all([getCodingTests(), getAttempts()]);
            setTests(isPatron ? ts : ts.filter(t => t.status !== 'DRAFT'));
            setAttempts(ats);
            setFailed(false);
        } catch (e) {
            console.error(e);
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, [isPatron]);

    useEffect(() => {
        if (isVisible) void load();
    }, [isVisible, load]);

    // Refresh the "open / closed" labels once a minute.
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        if (!isVisible) return;
        const t = setInterval(() => setNow(Date.now()), 60_000);
        return () => clearInterval(t);
    }, [isVisible]);

    const attemptsFor = (testId: string) => attempts.filter(a => a.testId === testId);
    const myAttempt = (testId: string) => attempts.find(a => a.testId === testId && a.userId === currentUser.uid);

    const run = async (action: () => Promise<void>, done: string) => {
        try {
            await action();
            showToast(done, 'success');
            await load();
        } catch (e) {
            console.error(e);
            showAlert({ title: 'That did not work', message: testErrorMessage(e, 'Please try again.'), type: 'error' });
        }
    };

    const begin = async (test: CodingTest) => {
        setStartingId(test.id);
        try {
            const attempt = await startTest(test.id);
            setTaking({ test, attempt });
        } catch (e) {
            showAlert({ title: 'Could not start the test', message: testErrorMessage(e, 'Please check your connection and try again.'), type: 'error' });
        } finally {
            setStartingId(null);
        }
    };

    if (taking) {
        return (
            <CodingTestTaking
                test={taking.test}
                attempt={taking.attempt}
                theme={theme}
                onDone={() => { setTaking(null); void load(); }}
            />
        );
    }

    // ---------- member card ----------
    const memberCard = (t: CodingTest) => {
        const a = myAttempt(t.id);
        const opens = new Date(t.opensAt).getTime();
        const closes = new Date(t.closesAt).getTime();
        const running = a && !a.finishedAt && new Date(a.deadlineAt).getTime() > now;
        let state: React.ReactNode;
        let action: React.ReactNode = null;
        if (a && running) {
            state = `In progress, ends ${fmtDate(a.deadlineAt)}`;
            action = <button onClick={() => begin(t)} disabled={startingId === t.id} className={BTN_PRIMARY}>Continue</button>;
        } else if (a) {
            state = a.gradedAt ? <span className="font-bold text-ch-text">Score: {fmtScore(a.score)}/{a.maxScore}</span> : 'Handed in. Waiting to be marked.';
        } else if (t.status === 'CLOSED' || now > closes) {
            state = 'Closed';
        } else if (now < opens) {
            state = `Opens ${fmtDate(t.opensAt)}`;
        } else {
            state = `Open until ${fmtDate(t.closesAt)}`;
            action = (
                <button onClick={() => setConfirmStart(t)} disabled={startingId === t.id} className={BTN_PRIMARY}>
                    {startingId === t.id ? 'Starting…' : 'Start'}
                </button>
            );
        }
        return (
            <div key={t.id} className="flex flex-col gap-3 border-2 border-ch-rule p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                    <h3 className="text-[17px] font-extrabold text-ch-text">{t.title}</h3>
                    <p className="mt-1 text-xs text-ch-muted">
                        {t.timeLimitMinutes} minutes · {t.problemCount} {t.problemCount === 1 ? 'problem' : 'problems'} · {t.totalPoints} points
                    </p>
                    <p className="mt-2 text-sm text-ch-muted">{state}</p>
                </div>
                {action}
            </div>
        );
    };

    // ---------- patron card ----------
    const patronCard = (t: CodingTest) => {
        const ats = attemptsFor(t.id);
        const ungraded = ats.filter(a => !a.gradedAt).length;
        return (
            <div key={t.id} className="border-2 border-ch-rule p-5">
                <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                            <h3 className="text-[17px] font-extrabold text-ch-text">{t.title}</h3>
                            <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_TONE[t.status]}`}>{t.status.toLowerCase()}</span>
                        </div>
                        <p className="mt-1 text-xs text-ch-muted">
                            {t.timeLimitMinutes} min · {t.problemCount} {t.problemCount === 1 ? 'problem' : 'problems'} · {t.totalPoints} pts · {fmtDate(t.opensAt)} to {fmtDate(t.closesAt)}
                        </p>
                        <p className="mt-1 text-xs text-ch-muted">
                            {t.assignToAll ? 'Whole club' : 'Chosen members'} · {ats.length} started{ungraded ? ` · ${ungraded} to mark` : ''}
                        </p>
                    </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => setEditing(t)} className={BTN_SECONDARY}>Edit</button>
                    {t.status === 'DRAFT' && (
                        <button
                            onClick={() => run(() => publishTest(t, currentUser.uid), 'Test published. Assigned members have been notified.')}
                            disabled={!t.problemCount}
                            className={BTN_PRIMARY}
                        >
                            Publish
                        </button>
                    )}
                    {t.status === 'PUBLISHED' && (
                        <button onClick={() => run(() => setTestStatus(t.id, 'CLOSED'), 'Test closed. Nobody new can start it.')} className={BTN_SECONDARY}>Close now</button>
                    )}
                    {t.status === 'CLOSED' && (
                        <button onClick={() => run(() => setTestStatus(t.id, 'PUBLISHED'), 'Test reopened.')} className={BTN_SECONDARY}>Reopen</button>
                    )}
                    {t.status !== 'DRAFT' && <button onClick={() => setResults(t)} className={BTN_SECONDARY}>Results</button>}
                    <button onClick={() => setConfirmDelete(t)} className="px-3 text-[13px] font-bold text-red-600 hover:underline dark:text-red-400">Delete</button>
                </div>
            </div>
        );
    };

    return (
        <div className="mx-auto max-w-4xl">
            <PageIntro
                eyebrow="Timed tests"
                title="Tests"
                description={isPatron
                    ? 'Set timed coding tests with your own problems or AI drafts, assign them, and mark them against hidden test cases.'
                    : 'Timed coding tests your patrons have set for you. The clock starts when you press Start and keeps running if you leave the page.'}
                actions={isPatron ? (
                    <button onClick={() => setEditing('new')} className={BTN_PRIMARY}><PlusCircleIcon /> New test</button>
                ) : undefined}
            />

            {loading ? (
                <p className="text-sm text-ch-muted">Loading tests…</p>
            ) : failed ? (
                <EmptyState
                    eyebrow="Not available"
                    title="Tests could not be loaded"
                    description="Please check your connection and try again."
                    action={<button onClick={() => { setLoading(true); void load(); }} className={BTN_SECONDARY}>Try again</button>}
                />
            ) : tests.length === 0 ? (
                <EmptyState
                    title={isPatron ? 'No tests yet' : 'No tests for you right now'}
                    description={isPatron ? 'Create a test, add problems, then publish it to the members you choose.' : 'When a patron assigns you a test, it shows up here and you get a notification.'}
                />
            ) : (
                <div className="space-y-4">{tests.map(t => (isPatron ? patronCard(t) : memberCard(t)))}</div>
            )}

            {editing && (
                <CodingTestBuilder
                    currentUser={currentUser}
                    test={editing === 'new' ? null : editing}
                    hasAttempts={editing !== 'new' && attemptsFor(editing.id).length > 0}
                    onClose={() => setEditing(null)}
                    onSaved={() => { setEditing(null); void load(); }}
                />
            )}
            {results && <TestResults test={results} currentUser={currentUser} onClose={() => { setResults(null); void load(); }} />}

            <ConfirmationModal
                isOpen={!!confirmDelete}
                onClose={() => setConfirmDelete(null)}
                onConfirm={() => {
                    const t = confirmDelete;
                    setConfirmDelete(null);
                    if (t) void run(() => deleteTest(t.id), 'Test deleted.');
                }}
                title="Delete this test?"
                message={confirmDelete ? `"${confirmDelete.title}" and every member's answers and scores for it will be deleted. This can't be undone.` : ''}
                confirmText="Delete"
                isDangerous
            />
            <ConfirmationModal
                isOpen={!!confirmStart}
                onClose={() => setConfirmStart(null)}
                onConfirm={() => {
                    const t = confirmStart;
                    setConfirmStart(null);
                    if (t) void begin(t);
                }}
                title={confirmStart ? `Start ${confirmStart.title}?` : 'Start the test?'}
                message={confirmStart
                    ? `${confirmStart.instructions ? confirmStart.instructions.trim() + ' ' : ''}You will have ${confirmStart.timeLimitMinutes} minutes, and the clock keeps running if you close the page. When time runs out, your saved code is handed in.`
                    : ''}
                confirmText="Start the clock"
                cancelText="Not yet"
            />
        </div>
    );
};

export default CodingTests;
