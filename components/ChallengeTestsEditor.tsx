import React, { useState } from 'react';
import { ChallengeIoStyle, ChallengeLanguage, ChallengeTestCase } from '../types';
import { starterFor, runChallengeReference } from '../services/challengeRunner';
import { PlusCircleIcon } from './icons/PlusCircleIcon';
import { XIcon } from './icons/XIcon';
import { PlayIcon } from './icons/PlayIcon';

export interface ChallengeTestsDraft {
    language: ChallengeLanguage;
    /** stdio: tests are what the program reads and prints. function: solve(input_text) returns the answer. */
    ioStyle: ChallengeIoStyle;
    starterCode: string;
    referenceSolution: string;
    testCases: ChallengeTestCase[];
}

export const emptyTestsDraft = (language: ChallengeLanguage = 'python', ioStyle: ChallengeIoStyle = 'stdio'): ChallengeTestsDraft => ({
    language,
    ioStyle,
    starterCode: starterFor(language, ioStyle),
    referenceSolution: '',
    testCases: [],
});

/** Renumber ids and drop blank rows before saving. */
export const finalizeTestCases = (cases: ChallengeTestCase[]): ChallengeTestCase[] =>
    cases
        .filter(c => c.input.trim() !== '' || c.expectedOutput.trim() !== '')
        .map((c, i) => ({ ...c, id: `tc-${i + 1}` }));

// Expected outputs come from actually running the AI's reference solution, so a
// generated case can never mark a correct member solution wrong. Returns null if
// the reference couldn't produce at least two usable cases.
export const buildGeneratedTests = async (
    language: ChallengeLanguage,
    generated: { starterCode?: string, referenceSolution?: string, inputs?: string[] }
): Promise<ChallengeTestsDraft | null> => {
    const inputs = generated.inputs || [];
    if (!generated.referenceSolution || inputs.length < 2) return null;
    let outputs: (string | null)[];
    try {
        outputs = await runChallengeReference(language, generated.referenceSolution, inputs);
    } catch (e) {
        console.warn('Could not run generated reference solution:', e);
        return null;
    }
    const testCases: ChallengeTestCase[] = [];
    inputs.forEach((input, i) => {
        if (outputs[i] === null) return;
        testCases.push({ id: `tc-${testCases.length + 1}`, input, expectedOutput: outputs[i] as string, hidden: testCases.length >= 2 });
    });
    if (testCases.length < 2) return null;
    // Generated challenges are print-style: the program reads the input and prints the answer.
    return {
        ...emptyTestsDraft(language, 'stdio'),
        starterCode: generated.starterCode || emptyTestsDraft(language, 'stdio').starterCode,
        referenceSolution: generated.referenceSolution,
        testCases,
    };
};

const inputClass = "w-full px-3 py-2 border border-ch-divider focus:ring-ch-accent font-mono text-xs";

const ChallengeTestsEditor: React.FC<{
    value: ChallengeTestsDraft;
    onChange: (next: ChallengeTestsDraft) => void;
}> = ({ value, onChange }) => {
    const [isComputing, setIsComputing] = useState(false);
    const [status, setStatus] = useState<{ tone: 'ok' | 'warn', text: string } | null>(null);

    const update = (patch: Partial<ChallengeTestsDraft>) => onChange({ ...value, ...patch });

    const updateCase = (index: number, patch: Partial<ChallengeTestCase>) =>
        update({ testCases: value.testCases.map((c, i) => i === index ? { ...c, ...patch } : c) });

    const addCase = () => update({
        testCases: [...value.testCases, {
            id: `tc-${value.testCases.length + 1}`,
            input: '',
            expectedOutput: '',
            // The first couple of cases act as visible samples; the rest guard edge cases.
            hidden: value.testCases.length >= 2,
        }],
    });

    const removeCase = (index: number) => update({ testCases: value.testCases.filter((_, i) => i !== index) });

    // The starter code follows the language and style unless the patron has edited it.
    const untouchedStarter = value.starterCode.trim() === '' || value.starterCode === starterFor(value.language, value.ioStyle);

    const switchLanguage = (language: ChallengeLanguage) => {
        if (language === value.language) return;
        update({ language, starterCode: untouchedStarter ? starterFor(language, value.ioStyle) : value.starterCode });
    };

    const switchStyle = (ioStyle: ChallengeIoStyle) => {
        if (ioStyle === value.ioStyle) return;
        update({ ioStyle, starterCode: untouchedStarter ? starterFor(value.language, ioStyle) : value.starterCode });
    };

    const stdio = value.ioStyle === 'stdio';

    const computeExpected = async () => {
        if (!value.referenceSolution.trim() || value.testCases.length === 0) return;
        setIsComputing(true);
        setStatus(null);
        try {
            const outputs = await runChallengeReference(value.language, value.referenceSolution, value.testCases.map(c => c.input));
            const failed = outputs.filter(o => o === null).length;
            update({ testCases: value.testCases.map((c, i) => outputs[i] !== null ? { ...c, expectedOutput: outputs[i] as string } : c) });
            setStatus(failed === 0
                ? { tone: 'ok', text: `Expected outputs computed for all ${outputs.length} cases.` }
                : { tone: 'warn', text: `The reference solution raised an error on ${failed} case${failed === 1 ? '' : 's'} — those were left unchanged.` });
        } catch (e: any) {
            setStatus({ tone: 'warn', text: e?.message || 'Could not run the reference solution.' });
        } finally {
            setIsComputing(false);
        }
    };

    const visibleCount = value.testCases.filter(c => !c.hidden).length;

    return (
        <div className="space-y-4">
            <div className="bg-ch-surface border border-ch-divider p-3 text-xs text-ch-muted">
                {stdio ? (
                    <>Members write an ordinary program. Each test's <strong>input</strong> is what it reads, one line per <code className="font-mono text-ch-accent">input()</code> / <code className="font-mono text-ch-accent">readline()</code>, and the <strong>expected output</strong> is exactly what it should print. Spaces at the end of lines are ignored.</>
                ) : (
                    <>Members write <code className="font-mono text-ch-accent">solve(input_text)</code>, which receives each test's input as one string and must <strong>return</strong> the output as a string.</>
                )}{' '}
                A submission earns the badge only if every test passes.
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-medium text-ch-text mb-1">Answer style</label>
                    <select
                        value={value.ioStyle}
                        onChange={e => switchStyle(e.target.value as ChallengeIoStyle)}
                        className="w-full px-3 py-2 border border-ch-divider focus:ring-ch-accent"
                    >
                        <option value="stdio">Read input, print the answer</option>
                        <option value="function">solve(input_text) returns it</option>
                    </select>
                </div>
                <div>
                    <label className="block text-sm font-medium text-ch-text mb-1">Language</label>
                    <select
                        value={value.language}
                        onChange={e => switchLanguage(e.target.value as ChallengeLanguage)}
                        className="w-full px-3 py-2 border border-ch-divider focus:ring-ch-accent"
                    >
                        <option value="python">Python</option>
                        <option value="javascript">JavaScript</option>
                    </select>
                </div>
            </div>

            <div>
                <label className="block text-sm font-medium text-ch-text mb-1">Starter code</label>
                <textarea value={value.starterCode} onChange={e => update({ starterCode: e.target.value })} rows={4} spellCheck={false} className={inputClass} />
            </div>

            <div>
                <label className="block text-sm font-medium text-ch-text mb-1">
                    Reference solution <span className="text-ch-muted font-normal">(optional, never shown to members)</span>
                </label>
                <textarea
                    value={value.referenceSolution}
                    onChange={e => update({ referenceSolution: e.target.value })}
                    rows={4}
                    spellCheck={false}
                    className={inputClass}
                    placeholder={stdio
                        ? 'A correct program that reads the input and prints the answer. Used to fill in expected outputs.'
                        : 'A correct solve(). Used to fill in expected outputs.'}
                />
                <button
                    type="button"
                    onClick={computeExpected}
                    disabled={isComputing || !value.referenceSolution.trim() || value.testCases.length === 0}
                    className="mt-2 px-3 py-1.5 text-xs font-semibold bg-ch-accent-soft text-ch-violet hover:bg-ch-accent-soft disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                    {isComputing
                        ? <span className="animate-spin h-3 w-3 border-2 border-ch-divider border-t-purple-700"></span>
                        : <PlayIcon className="w-3.5 h-3.5" />}
                    Compute expected outputs
                </button>
                {status && (
                    <p className={`mt-1.5 text-xs ${status.tone === 'ok' ? 'text-green-600 dark:text-green-400' : 'text-orange-600 dark:text-orange-400'}`}>{status.text}</p>
                )}
            </div>

            <div>
                <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-ch-text">Test cases ({value.testCases.length})</label>
                    <button type="button" onClick={addCase} className="text-xs font-semibold text-ch-accent hover:underline flex items-center gap-1">
                        <PlusCircleIcon className="w-4 h-4" /> Add test case
                    </button>
                </div>

                {value.testCases.length === 0 ? (
                    <p className="text-xs text-ch-muted text-center py-4 border-2 border-dashed border-ch-divider">
                        No test cases yet — add at least one.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {value.testCases.map((tc, i) => (
                            <div key={i} className="p-3 border border-ch-divider bg-ch-bg">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-bold text-ch-muted">Case {i + 1}</span>
                                    <div className="flex items-center gap-3">
                                        <label className="flex items-center gap-1.5 text-xs text-ch-muted cursor-pointer">
                                            <input type="checkbox" checked={tc.hidden} onChange={e => updateCase(i, { hidden: e.target.checked })} className="text-ch-accent focus:ring-ch-accent" />
                                            Hidden
                                        </label>
                                        <button type="button" onClick={() => removeCase(i)} className="text-ch-muted hover:text-red-500" title="Remove test case">
                                            <XIcon className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <textarea value={tc.input} onChange={e => updateCase(i, { input: e.target.value })} rows={3} spellCheck={false} className={inputClass} placeholder={stdio ? "Input: what the program reads, line by line" : "Input"} />
                                    <textarea value={tc.expectedOutput} onChange={e => updateCase(i, { expectedOutput: e.target.value })} rows={3} spellCheck={false} className={inputClass} placeholder={stdio ? "Expected output: exactly what it prints" : "Expected output"} />
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                {value.testCases.length > 0 && visibleCount === 0 && (
                    <p className="mt-2 text-xs text-orange-600 dark:text-orange-400">Every case is hidden — consider leaving one visible so members can see the input format.</p>
                )}
            </div>
        </div>
    );
};

export default ChallengeTestsEditor;
