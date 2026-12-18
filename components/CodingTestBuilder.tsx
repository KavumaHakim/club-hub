import React, { useEffect, useMemo, useState } from 'react';
import { CodingTest, CodingTestProblem, User } from '../types';
import { useData } from '../DataContext';
import { generateAIChallenge } from '../services/geminiService';
import { CodingTestDraft, getAssignedUserIds, getTestProblems, saveTest, testErrorMessage } from '../services/codingTestService';
import ChallengeTestsEditor, { ChallengeTestsDraft, buildGeneratedTests, emptyTestsDraft } from './ChallengeTestsEditor';
import { XIcon } from './icons/XIcon';
import { PlusCircleIcon } from './icons/PlusCircleIcon';
import { SparklesIcon } from './icons/SparklesIcon';
import { ChevronDownIcon } from './icons/ChevronDownIcon';
import { ChevronUpIcon } from './icons/ChevronUpIcon';

// Patron editor for a timed test: details, who takes it, and its problems. Each
// problem reuses the challenge test editor (cases, hidden flags, reference solution),
// and "Draft with AI" fills one in with the challenge generator, whose expected
// outputs come from running its reference solution. Nothing reaches members until
// the patron publishes the test from the list.

type Level = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

interface ProblemDraft {
    key: string;
    title: string;
    statement: string;
    points: number;
    tests: ChallengeTestsDraft;
    open: boolean;
}

const newKey = () => Math.random().toString(36).slice(2);

const emptyProblem = (n: number): ProblemDraft => ({
    key: newKey(),
    title: `Problem ${n}`,
    statement: '',
    points: 10,
    tests: emptyTestsDraft('python', 'stdio'),
    open: true,
});

/** datetime-local wants local time without a zone. */
const toLocalInput = (iso: string | Date) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const fromProblem = (p: CodingTestProblem): ProblemDraft => ({
    key: newKey(),
    title: p.title,
    statement: p.statement,
    points: p.points,
    tests: {
        language: p.language,
        ioStyle: p.ioStyle,
        starterCode: p.starterCode,
        referenceSolution: p.referenceSolution || '',
        testCases: p.testCases,
    },
    open: false,
});

const fieldClass = 'w-full px-3 py-2 border border-ch-divider bg-ch-bg text-ch-text focus:ring-ch-accent';

const CodingTestBuilder: React.FC<{
    currentUser: User;
    /** The test to edit, or null for a new one. */
    test: CodingTest | null;
    /** Someone has started it: problems can't change, only details and who takes it. */
    hasAttempts: boolean;
    onClose: () => void;
    onSaved: () => void;
}> = ({ currentUser, test, hasAttempts, onClose, onSaved }) => {
    const { allUsers, showToast, showAlert } = useData();
    const [loading, setLoading] = useState(!!test);
    const [saving, setSaving] = useState(false);
    const [title, setTitle] = useState(test?.title || '');
    const [instructions, setInstructions] = useState(test?.instructions || '');
    const [timeLimit, setTimeLimit] = useState(test?.timeLimitMinutes || 45);
    const [opensAt, setOpensAt] = useState(toLocalInput(test?.opensAt || new Date()));
    const [closesAt, setClosesAt] = useState(toLocalInput(test?.closesAt || new Date(Date.now() + 7 * 24 * 3600 * 1000)));
    const [assignToAll, setAssignToAll] = useState(test?.assignToAll ?? false);
    const [assigned, setAssigned] = useState<Set<string>>(new Set());
    const [memberSearch, setMemberSearch] = useState('');
    const [problems, setProblems] = useState<ProblemDraft[]>(test ? [] : [emptyProblem(1)]);
    const [aiFor, setAiFor] = useState<string | null>(null);
    const [aiLevel, setAiLevel] = useState<Level>('BEGINNER');
    const [aiConcepts, setAiConcepts] = useState('');
    const [aiLanguage, setAiLanguage] = useState<'python' | 'javascript'>('python');
    const [aiBusy, setAiBusy] = useState(false);

    useEffect(() => {
        if (!test) return;
        let cancelled = false;
        (async () => {
            try {
                const [ps, ids] = await Promise.all([getTestProblems(test.id, true), getAssignedUserIds(test.id)]);
                if (cancelled) return;
                setProblems(ps.length ? ps.map(fromProblem) : [emptyProblem(1)]);
                setAssigned(new Set(ids));
            } catch (e) {
                showToast(testErrorMessage(e, 'Could not load this test.'), 'error');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [test, showToast]);

    const members = useMemo(
        () => allUsers
            .filter(u => u.status === 'APPROVED' && u.role === 'MEMBER')
            .sort((a, b) => a.name.localeCompare(b.name)),
        [allUsers],
    );
    const shownMembers = useMemo(() => {
        const q = memberSearch.trim().toLowerCase();
        return q ? members.filter(m => `${m.name} ${m.username} ${m.studentClass || ''}`.toLowerCase().includes(q)) : members;
    }, [members, memberSearch]);

    const updateProblem = (key: string, patch: Partial<ProblemDraft>) =>
        setProblems(ps => ps.map(p => (p.key === key ? { ...p, ...patch } : p)));

    const moveProblem = (index: number, dir: -1 | 1) =>
        setProblems(ps => {
            const next = [...ps];
            const j = index + dir;
            if (j < 0 || j >= next.length) return ps;
            [next[index], next[j]] = [next[j], next[index]];
            return next;
        });

    const toggleMember = (uid: string) =>
        setAssigned(prev => {
            const next = new Set(prev);
            if (next.has(uid)) next.delete(uid); else next.add(uid);
            return next;
        });

    const draftWithAi = async (key: string) => {
        if (!aiConcepts.trim()) return;
        setAiBusy(true);
        try {
            const languageLabel = aiLanguage === 'javascript' ? 'JavaScript' : 'Python';
            const result = await generateAIChallenge(aiLevel, aiConcepts, languageLabel);
            const tests = await buildGeneratedTests(aiLanguage, result);
            updateProblem(key, {
                title: result.title,
                statement: result.description,
                tests: tests || emptyTestsDraft(aiLanguage, 'stdio'),
            });
            setAiFor(null);
            if (!tests) {
                showAlert({
                    title: 'Test cases need your help',
                    message: "The problem was drafted, but its answer program didn't produce enough test cases. Add some cases and a reference solution before saving.",
                    type: 'warning',
                });
            }
        } catch (e) {
            console.error(e);
            showAlert({ title: 'Drafting failed', message: 'The AI could not draft a problem just now. Please try again.', type: 'error' });
        } finally {
            setAiBusy(false);
        }
    };

    const validate = (): string | null => {
        if (!title.trim()) return 'Give the test a title.';
        if (!(timeLimit >= 1 && timeLimit <= 600)) return 'The time limit must be between 1 and 600 minutes.';
        if (new Date(closesAt) <= new Date(opensAt)) return 'The test must close after it opens.';
        if (!assignToAll && assigned.size === 0) return 'Choose who takes the test, or assign it to the whole club.';
        if (!hasAttempts) {
            if (problems.length === 0) return 'Add at least one problem.';
            for (const [i, p] of problems.entries()) {
                const cases = p.tests.testCases.filter(c => c.input.trim() !== '' || c.expectedOutput.trim() !== '');
                if (!p.statement.trim()) return `Problem ${i + 1} needs a statement.`;
                if (cases.length === 0) return `Problem ${i + 1} needs at least one test case.`;
            }
        }
        return null;
    };

    const handleSave = async () => {
        const problem = validate();
        if (problem) {
            showAlert({ title: 'Not saved yet', message: problem, type: 'warning' });
            return;
        }
        setSaving(true);
        const draft: CodingTestDraft = {
            id: test?.id,
            title,
            instructions,
            timeLimitMinutes: Math.round(timeLimit),
            opensAt,
            closesAt,
            assignToAll,
            assignedUserIds: assignToAll ? [] : [...assigned],
            problems: problems.map(p => ({
                title: p.title,
                statement: p.statement,
                points: p.points,
                language: p.tests.language,
                ioStyle: p.tests.ioStyle,
                starterCode: p.tests.starterCode,
                referenceSolution: p.tests.referenceSolution,
                testCases: p.tests.testCases,
            })),
        };
        try {
            await saveTest(draft, currentUser.uid, hasAttempts);
            showToast(test ? 'Test saved.' : 'Test saved as a draft. Publish it when you are ready.', 'success');
            onSaved();
        } catch (e) {
            console.error(e);
            showAlert({ title: 'Could not save the test', message: testErrorMessage(e, 'Please check your connection and try again.'), type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col border-2 border-ch-rule bg-ch-bg">
                <div className="flex flex-none items-center justify-between border-b border-ch-divider px-6 py-4">
                    <h3 className="text-[20px] font-extrabold tracking-[-0.02em] text-ch-text">{test ? 'Edit test' : 'New timed test'}</h3>
                    <button onClick={onClose} className="text-ch-muted hover:text-ch-text" title="Close"><XIcon /></button>
                </div>

                {loading ? (
                    <div className="flex h-64 items-center justify-center text-sm text-ch-muted">Loading the test…</div>
                ) : (
                    <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto px-6 py-5">
                        {/* Details */}
                        <section className="space-y-4">
                            <div>
                                <label className="mb-1 block text-sm font-medium text-ch-text">Title</label>
                                <input value={title} onChange={e => setTitle(e.target.value)} className={fieldClass} placeholder="e.g. Term 1 Python test" />
                            </div>
                            <div>
                                <label className="mb-1 block text-sm font-medium text-ch-text">Instructions <span className="font-normal text-ch-muted">(shown before members start)</span></label>
                                <textarea value={instructions} onChange={e => setInstructions(e.target.value)} rows={3} className={fieldClass} placeholder="e.g. Work alone. You can run the sample tests as often as you like." />
                            </div>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-ch-text">Time limit (minutes)</label>
                                    <input type="number" min={1} max={600} value={timeLimit} onChange={e => setTimeLimit(Number(e.target.value))} className={fieldClass} />
                                </div>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-ch-text">Opens</label>
                                    <input type="datetime-local" value={opensAt} onChange={e => setOpensAt(e.target.value)} className={fieldClass} />
                                </div>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-ch-text">Closes</label>
                                    <input type="datetime-local" value={closesAt} onChange={e => setClosesAt(e.target.value)} className={fieldClass} />
                                </div>
                            </div>
                            <p className="text-xs text-ch-muted">
                                Each member's clock starts when they press Start. Anyone who starts close to the closing time gets only the time that's left.
                            </p>
                        </section>

                        {/* Who takes it */}
                        <section className="space-y-3 border-t border-ch-divider pt-5">
                            <h4 className="text-sm font-bold uppercase tracking-[0.08em] text-ch-muted">Who takes it</h4>
                            <label className="flex cursor-pointer items-center gap-2 text-sm text-ch-text">
                                <input type="checkbox" checked={assignToAll} onChange={e => setAssignToAll(e.target.checked)} className="text-ch-accent focus:ring-ch-accent" />
                                The whole club ({members.length} members)
                            </label>
                            {!assignToAll && (
                                <div className="border border-ch-divider">
                                    <div className="flex items-center gap-2 border-b border-ch-divider p-2">
                                        <input value={memberSearch} onChange={e => setMemberSearch(e.target.value)} placeholder="Search members" className="flex-1 bg-transparent px-2 py-1 text-sm text-ch-text outline-none" />
                                        <span className="text-xs text-ch-muted">{assigned.size} chosen</span>
                                        <button type="button" onClick={() => setAssigned(new Set([...assigned, ...shownMembers.map(m => m.uid)]))} className="text-xs font-semibold text-ch-accent hover:underline">Select shown</button>
                                        <button type="button" onClick={() => setAssigned(new Set())} className="text-xs font-semibold text-ch-muted hover:underline">Clear</button>
                                    </div>
                                    <div className="custom-scrollbar max-h-48 overflow-y-auto">
                                        {shownMembers.map(m => (
                                            <label key={m.uid} className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-ch-text hover:bg-ch-surface">
                                                <input type="checkbox" checked={assigned.has(m.uid)} onChange={() => toggleMember(m.uid)} className="text-ch-accent focus:ring-ch-accent" />
                                                <span className="flex-1 truncate">{m.name}</span>
                                                {m.studentClass && <span className="text-xs text-ch-muted">{m.studentClass}</span>}
                                            </label>
                                        ))}
                                        {shownMembers.length === 0 && <p className="px-3 py-3 text-xs text-ch-muted">No members match.</p>}
                                    </div>
                                </div>
                            )}
                        </section>

                        {/* Problems */}
                        <section className="space-y-3 border-t border-ch-divider pt-5">
                            <div className="flex items-center justify-between">
                                <h4 className="text-sm font-bold uppercase tracking-[0.08em] text-ch-muted">Problems</h4>
                                {!hasAttempts && (
                                    <button type="button" onClick={() => setProblems(ps => [...ps.map(p => ({ ...p, open: false })), emptyProblem(ps.length + 1)])} className="flex items-center gap-1 text-xs font-semibold text-ch-accent hover:underline">
                                        <PlusCircleIcon className="h-4 w-4" /> Add problem
                                    </button>
                                )}
                            </div>
                            {hasAttempts && (
                                <p className="border border-orange-300 bg-orange-50 p-3 text-xs text-orange-700 dark:border-orange-800 dark:bg-orange-900/20 dark:text-orange-300">
                                    Members have already started this test, so its problems are locked. You can still change the details, the closing time and who takes it.
                                </p>
                            )}
                            {problems.map((p, i) => (
                                <div key={p.key} className="border border-ch-divider">
                                    <div className="flex items-center gap-2 bg-ch-surface px-3 py-2">
                                        <button type="button" onClick={() => updateProblem(p.key, { open: !p.open })} className="flex flex-1 items-center gap-2 text-left text-sm font-bold text-ch-text">
                                            {p.open ? <ChevronUpIcon className="h-4 w-4" /> : <ChevronDownIcon className="h-4 w-4" />}
                                            {i + 1}. {p.title || 'Untitled problem'}
                                        </button>
                                        <span className="text-xs text-ch-muted">{p.points} pts · {p.tests.testCases.length} cases</span>
                                        {!hasAttempts && (
                                            <>
                                                <button type="button" onClick={() => moveProblem(i, -1)} disabled={i === 0} className="px-1 text-ch-muted hover:text-ch-text disabled:opacity-30" title="Move up"><ChevronUpIcon className="h-4 w-4" /></button>
                                                <button type="button" onClick={() => moveProblem(i, 1)} disabled={i === problems.length - 1} className="px-1 text-ch-muted hover:text-ch-text disabled:opacity-30" title="Move down"><ChevronDownIcon className="h-4 w-4" /></button>
                                                <button type="button" onClick={() => setProblems(ps => ps.filter(x => x.key !== p.key))} className="px-1 text-ch-muted hover:text-red-500" title="Remove problem"><XIcon className="h-4 w-4" /></button>
                                            </>
                                        )}
                                    </div>
                                    {p.open && (
                                        <fieldset disabled={hasAttempts} className="space-y-4 p-4 disabled:opacity-70">
                                            {!hasAttempts && (
                                                aiFor === p.key ? (
                                                    <div className="space-y-3 border border-ch-accent bg-ch-accent-soft p-3">
                                                        <p className="text-xs text-ch-text">The AI drafts the statement, starter code and test cases. Expected outputs come from running its answer program, so check the statement and choose which cases stay hidden.</p>
                                                        <textarea value={aiConcepts} onChange={e => setAiConcepts(e.target.value)} rows={2} className={fieldClass} placeholder="Concepts, e.g. loops, lists, string slicing" />
                                                        <div className="grid grid-cols-2 gap-3">
                                                            <select value={aiLevel} onChange={e => setAiLevel(e.target.value as Level)} className={fieldClass}>
                                                                <option value="BEGINNER">Beginner</option>
                                                                <option value="INTERMEDIATE">Intermediate</option>
                                                                <option value="ADVANCED">Advanced</option>
                                                            </select>
                                                            <select value={aiLanguage} onChange={e => setAiLanguage(e.target.value as 'python' | 'javascript')} className={fieldClass}>
                                                                <option value="python">Python</option>
                                                                <option value="javascript">JavaScript</option>
                                                            </select>
                                                        </div>
                                                        <div className="flex gap-2">
                                                            <button type="button" onClick={() => draftWithAi(p.key)} disabled={aiBusy || !aiConcepts.trim()} className="flex items-center gap-1.5 bg-ch-accent px-3 py-1.5 text-xs font-bold text-ch-on-accent hover:bg-ch-accent-deep disabled:opacity-50">
                                                                {aiBusy ? <span className="h-3 w-3 animate-spin border-2 border-white/30 border-t-white" /> : <SparklesIcon className="h-4 w-4" />}
                                                                {aiBusy ? 'Drafting…' : 'Draft this problem'}
                                                            </button>
                                                            <button type="button" onClick={() => setAiFor(null)} className="px-3 py-1.5 text-xs font-semibold text-ch-muted hover:text-ch-text">Cancel</button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <button type="button" onClick={() => setAiFor(p.key)} className="flex items-center gap-1.5 text-xs font-semibold text-ch-accent hover:underline">
                                                        <SparklesIcon className="h-4 w-4" /> Draft with AI
                                                    </button>
                                                )
                                            )}
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
                                                <div>
                                                    <label className="mb-1 block text-sm font-medium text-ch-text">Problem title</label>
                                                    <input value={p.title} onChange={e => updateProblem(p.key, { title: e.target.value })} className={fieldClass} />
                                                </div>
                                                <div>
                                                    <label className="mb-1 block text-sm font-medium text-ch-text">Points</label>
                                                    <input type="number" min={1} max={1000} value={p.points} onChange={e => updateProblem(p.key, { points: Number(e.target.value) })} className={fieldClass} />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-sm font-medium text-ch-text">Statement <span className="font-normal text-ch-muted">(Markdown)</span></label>
                                                <textarea value={p.statement} onChange={e => updateProblem(p.key, { statement: e.target.value })} rows={6} className={fieldClass} placeholder="What the program reads, what it prints, and an example." />
                                            </div>
                                            <ChallengeTestsEditor value={p.tests} onChange={tests => updateProblem(p.key, { tests })} />
                                            <p className="text-xs text-ch-muted">Points are shared across this problem's cases, so passing half the cases earns half the points.</p>
                                        </fieldset>
                                    )}
                                </div>
                            ))}
                        </section>
                    </div>
                )}

                <div className="flex flex-none items-center justify-end gap-3 border-t border-ch-divider px-6 py-4">
                    <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-ch-muted hover:text-ch-text">Cancel</button>
                    <button onClick={handleSave} disabled={saving || loading} className="bg-ch-accent px-5 py-2 text-sm font-bold text-ch-on-accent hover:bg-ch-accent-deep disabled:opacity-50">
                        {saving ? 'Saving…' : 'Save test'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CodingTestBuilder;
