import React, { useCallback, useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { CodingTest, CodingTestAttempt, CodingTestProblem } from '../types';
import { useData } from '../DataContext';
import { finishTest, getAnswers, getTestProblems, saveAnswer, testErrorMessage } from '../services/codingTestService';
import { runChallengeTestReport, ChallengeTestReport } from '../services/challengeJudge';
import { setupMonaco, splitEditorTheme } from '../lib/monacoThemes';
import { FormattedMessage } from './FormattedMessage';
import ChallengeTestResults from './ChallengeTestResults';
import ConfirmationModal from './ConfirmationModal';
import { PlayIcon } from './icons/PlayIcon';

// Full-screen test taking. The deadline comes from the database; the countdown here is
// only a display, corrected by the server time each save returns. Code is saved to the
// database every 30 seconds, when the member switches problems, when time runs out and
// when they hand in, and is kept in this browser too in case the connection drops.

const AUTOSAVE_MS = 30_000;

const backupKey = (attemptId: string, problemId: string) => `ch-test-${attemptId}-${problemId}`;

const formatRemaining = (ms: number) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

type SaveState = 'saved' | 'saving' | 'unsaved' | 'offline';

const CodingTestTaking: React.FC<{
    test: CodingTest;
    attempt: CodingTestAttempt;
    theme: 'light' | 'dark';
    onDone: (attempt: CodingTestAttempt | null) => void;
}> = ({ test, attempt, theme, onDone }) => {
    const { showToast, showAlert } = useData();
    const [problems, setProblems] = useState<CodingTestProblem[]>([]);
    const [loading, setLoading] = useState(true);
    const [current, setCurrent] = useState(0);
    const [codes, setCodes] = useState<Record<string, string>>({});
    const [saveState, setSaveState] = useState<SaveState>('saved');
    const [now, setNow] = useState(Date.now());
    const [report, setReport] = useState<ChallengeTestReport | null>(null);
    const [running, setRunning] = useState(false);
    const [confirmHandIn, setConfirmHandIn] = useState(false);
    const [finishing, setFinishing] = useState(false);

    // Server time minus browser time, learned from each save.
    const offsetRef = useRef(0);
    const dirtyRef = useRef<Set<string>>(new Set());
    const codesRef = useRef(codes);
    codesRef.current = codes;
    const finishedRef = useRef(false);

    const deadline = new Date(attempt.deadlineAt).getTime();
    const remaining = deadline - (now + offsetRef.current);

    const saveOne = useCallback(async (problemId: string) => {
        const code = codesRef.current[problemId] ?? '';
        const before = Date.now();
        const serverTime = await saveAnswer(attempt.id, problemId, code);
        const after = Date.now();
        if (serverTime) offsetRef.current = new Date(serverTime).getTime() - (before + after) / 2;
        dirtyRef.current.delete(problemId);
    }, [attempt.id]);

    const saveDirty = useCallback(async (): Promise<boolean> => {
        const ids = [...dirtyRef.current];
        if (ids.length === 0) return true;
        setSaveState('saving');
        try {
            for (const id of ids) await saveOne(id);
            setSaveState(dirtyRef.current.size ? 'unsaved' : 'saved');
            return true;
        } catch (e) {
            console.warn('Test save failed', e);
            setSaveState('offline');
            return false;
        }
    }, [saveOne]);

    // Load the problems (readable only now that the clock has started) and any saved code.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const [ps, answers] = await Promise.all([getTestProblems(test.id, false), getAnswers([attempt.id])]);
                if (cancelled) return;
                const initial: Record<string, string> = {};
                for (const p of ps) {
                    const saved = answers.find(a => a.problemId === p.id);
                    let local: { code: string; at: number } | null = null;
                    try { local = JSON.parse(localStorage.getItem(backupKey(attempt.id, p.id)) || 'null'); } catch { /* ignore */ }
                    const savedAt = saved ? new Date(saved.savedAt).getTime() : 0;
                    if (local && local.at > savedAt && local.code !== saved?.code) {
                        // This browser has newer work than the database: keep it and save it.
                        initial[p.id] = local.code;
                        dirtyRef.current.add(p.id);
                    } else {
                        initial[p.id] = saved?.code ?? p.starterCode;
                    }
                }
                setProblems(ps);
                setCodes(initial);
                if (ps[0] && !dirtyRef.current.has(ps[0].id)) dirtyRef.current.add(ps[0].id); // learns the server time
                await saveDirty();
            } catch (e) {
                if (!cancelled) {
                    showAlert({ title: 'Could not open the test', message: testErrorMessage(e, 'Please check your connection and try again.'), type: 'error' });
                    onDone(null);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [test.id, attempt.id]);

    const handIn = useCallback(async (timeUp: boolean) => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        setFinishing(true);
        const saved = await saveDirty();
        try {
            const done = await finishTest(attempt.id);
            for (const p of problems) localStorage.removeItem(backupKey(attempt.id, p.id));
            showToast(timeUp ? "Time's up. Your answers were handed in." : 'Your answers were handed in.', 'success');
            onDone(done);
        } catch (e) {
            finishedRef.current = false;
            setFinishing(false);
            showAlert({
                title: saved ? 'Could not hand in' : 'Your last changes may not be saved',
                message: saved
                    ? testErrorMessage(e, 'Please check your connection and press Hand in again.')
                    : "The connection dropped, so your latest code is kept in this browser. Reconnect and press Hand in. If time has run out, your last saved code is what gets marked.",
                type: 'warning',
            });
        }
    }, [attempt.id, problems, saveDirty, showAlert, showToast, onDone]);

    // Clock, autosave and time-up.
    useEffect(() => {
        const tick = setInterval(() => setNow(Date.now()), 1000);
        const autosave = setInterval(() => { void saveDirty(); }, AUTOSAVE_MS);
        return () => { clearInterval(tick); clearInterval(autosave); };
    }, [saveDirty]);

    useEffect(() => {
        if (!loading && remaining <= 0 && !finishedRef.current) void handIn(true);
    }, [remaining, loading, handIn]);

    // Warn before closing the tab with unsaved work.
    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (dirtyRef.current.size && !finishedRef.current) { e.preventDefault(); e.returnValue = ''; }
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, []);

    const problem = problems[current];

    const changeCode = (value: string | undefined) => {
        if (!problem) return;
        const code = value ?? '';
        setCodes(c => ({ ...c, [problem.id]: code }));
        dirtyRef.current.add(problem.id);
        setSaveState(s => (s === 'offline' ? 'offline' : 'unsaved'));
        try { localStorage.setItem(backupKey(attempt.id, problem.id), JSON.stringify({ code, at: Date.now() })); } catch { /* storage full */ }
    };

    const switchTo = (index: number) => {
        if (index === current) return;
        void saveDirty();
        setReport(null);
        setCurrent(index);
    };

    const runSamples = async () => {
        if (!problem) return;
        setRunning(true);
        setReport(null);
        try {
            const r = await runChallengeTestReport(
                { language: problem.language, testCases: problem.testCases } as any,
                codes[problem.id] ?? '',
                true,
            );
            setReport(r);
        } catch (e) {
            console.error(e);
            showToast('The code runner could not start. Check your connection and try again.', 'error');
        } finally {
            setRunning(false);
        }
    };

    const lowTime = remaining < 5 * 60 * 1000;
    const saveLabel: Record<SaveState, string> = {
        saved: 'All changes saved',
        saving: 'Saving…',
        unsaved: 'Unsaved changes',
        offline: 'Offline: kept in this browser',
    };

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-ch-bg">
            {/* Top bar */}
            <div className="flex flex-none flex-wrap items-center gap-3 border-b-2 border-ch-rule px-4 py-3">
                <h2 className="min-w-0 flex-1 truncate text-[17px] font-extrabold text-ch-text">{test.title}</h2>
                <span className={`text-xs ${saveState === 'offline' ? 'text-orange-600 dark:text-orange-400' : 'text-ch-muted'}`}>{saveLabel[saveState]}</span>
                <span className={`px-3 py-1 font-mono text-lg font-bold tabular-nums ${lowTime ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' : 'bg-ch-surface text-ch-text'}`}>
                    {formatRemaining(remaining)}
                </span>
                <button
                    onClick={() => setConfirmHandIn(true)}
                    disabled={loading || finishing}
                    className="bg-ch-accent px-4 py-2 text-[13px] font-extrabold text-ch-on-accent hover:bg-ch-accent-deep disabled:opacity-50"
                >
                    {finishing ? 'Handing in…' : 'Hand in'}
                </button>
            </div>

            {loading ? (
                <div className="flex flex-1 items-center justify-center text-sm text-ch-muted">Opening your test…</div>
            ) : (
                <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                    {/* Problem */}
                    <div className="custom-scrollbar flex min-h-0 flex-col overflow-y-auto border-b border-ch-divider lg:w-[42%] lg:border-b-0 lg:border-r">
                        <div className="flex flex-none flex-wrap gap-1 border-b border-ch-divider p-2">
                            {problems.map((p, i) => (
                                <button
                                    key={p.id}
                                    onClick={() => switchTo(i)}
                                    className={`px-3 py-1.5 text-xs font-bold ${i === current ? 'bg-ch-accent text-ch-on-accent' : 'bg-ch-surface text-ch-text hover:bg-ch-accent-soft'}`}
                                >
                                    {i + 1}. {p.title} <span className="font-normal opacity-75">({p.points})</span>
                                </button>
                            ))}
                        </div>
                        {problem && (
                            <div className="space-y-4 p-5">
                                <div className="text-sm text-ch-text"><FormattedMessage text={problem.statement} isUser={false} /></div>
                                <p className="text-xs text-ch-muted">
                                    {problem.language === 'javascript' ? 'JavaScript' : 'Python'} · {problem.points} points.
                                    {' '}Your code is also checked against hidden tests after you hand in, and you earn points for each test it passes.
                                </p>
                                {report && <ChallengeTestResults report={report} />}
                            </div>
                        )}
                    </div>

                    {/* Code */}
                    <div className="flex min-h-[320px] flex-1 flex-col">
                        <div className="flex flex-none items-center justify-end gap-2 border-b border-ch-divider px-3 py-2">
                            <button
                                onClick={runSamples}
                                disabled={running || !problem}
                                className="inline-flex items-center gap-1.5 border-2 border-ch-rule px-3 py-1.5 text-xs font-extrabold text-ch-text hover:bg-ch-surface disabled:opacity-50"
                            >
                                <PlayIcon className="h-4 w-4" /> {running ? 'Running…' : 'Run sample tests'}
                            </button>
                        </div>
                        <div className="min-h-0 flex-1">
                            {problem && (
                                <Editor
                                    key={problem.id}
                                    height="100%"
                                    language={problem.language}
                                    theme={splitEditorTheme(theme)}
                                    beforeMount={setupMonaco}
                                    value={codes[problem.id] ?? ''}
                                    onChange={changeCode}
                                    options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 4 }}
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}

            <ConfirmationModal
                isOpen={confirmHandIn}
                onClose={() => setConfirmHandIn(false)}
                onConfirm={() => { setConfirmHandIn(false); void handIn(false); }}
                title="Hand in your test?"
                message={`You still have ${formatRemaining(remaining)} left. Once you hand in, you can't change your answers.`}
                confirmText="Hand in"
                cancelText="Keep working"
            />
        </div>
    );
};

export default CodingTestTaking;
