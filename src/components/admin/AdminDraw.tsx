import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchEntries } from '@/lib/admin';
import { JUDGES_2026 } from '@/data/judges';
import {
  CATEGORIES,
  EXPECTED_TOTAL,
  bracketWinner,
  finalFourReached,
  progress,
  rosterFromEntries,
  type Bracket,
  type CategoryCode,
  type CategoryState,
  type DrawState,
} from '@/lib/draw';
import { DRAW_STORAGE_KEY, loadDrawState, saveDrawState } from '@/lib/drawStore';
import { cn } from '@/lib/utils';
import { CheckInStep } from './draw/CheckInStep';
import { DrawStep } from './draw/DrawStep';
import { MatchesStep } from './draw/MatchesStep';
import { CategoryResults, OverallResults, ResultsStep, WinnersPanel } from './draw/Results';
import { Notice } from './draw/ui';
import type { DrawActions, DrawStep as Step } from './draw/types';

type Tab = CategoryCode | 'overall';

const STEPS: { key: Step; label: string }[] = [
  { key: 'checkin', label: '1. Check-in' },
  { key: 'draw', label: '2. Draw' },
  { key: 'matches', label: '3. Matches' },
  { key: 'results', label: '4. Results' },
];

const JUDGE_NAMES = JUDGES_2026.map((judge) => judge.name);

function categoryStatus(cat: CategoryState): string {
  if (cat.complete) return 'Complete';
  if (!cat.bracket) return cat.checkInConfirmed ? 'Ready to draw' : 'Check-in';
  if (!cat.locked) return 'Draw not locked';
  if (bracketWinner(cat.bracket)) return 'Winner decided';
  const done = progress(cat.bracket);
  if (finalFourReached(cat.bracket)) return `Final 4 reached · ${done.decided}/${done.total}`;
  return `Judging · ${done.decided}/${done.total}`;
}

/** The step a category is up to, used when its tab is first opened. */
function suggestedStep(cat: CategoryState): Step {
  if (!cat.checkInConfirmed) return 'checkin';
  if (!cat.bracket || !cat.locked) return 'draw';
  if (!bracketWinner(cat.bracket)) return 'matches';
  return 'results';
}

/**
 * The category the running order says to work on: the first one that has not
 * reached its final 4, then the first one without a winner.
 */
function upNow(state: DrawState): CategoryCode | null {
  const beforeFinalFour = CATEGORIES.find((c) => {
    const bracket = state.categories[c.code].bracket;
    return !bracket || !finalFourReached(bracket);
  });
  if (beforeFinalFour) return beforeFinalFour.code;
  const withoutWinner = CATEGORIES.find((c) => {
    const bracket = state.categories[c.code].bracket;
    return !bracket || !bracketWinner(bracket);
  });
  return withoutWinner?.code ?? null;
}

export function AdminDraw() {
  const [state, setState] = useState<DrawState>(loadDrawState);
  const stateRef = useRef(state);
  const [problem, setProblem] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>(() => upNow(state) ?? 'overall');
  const [steps, setSteps] = useState<Partial<Record<CategoryCode, Step>>>({});

  // Every change goes through here: apply it, save it, then show it. If the
  // change is refused (a rule in draw.ts) nothing is saved and the reason is shown.
  const update = useCallback((change: (current: DrawState) => DrawState) => {
    let next: DrawState;
    try {
      next = change(stateRef.current);
    } catch (e) {
      setProblem((e as Error).message);
      return;
    }
    try {
      next = saveDrawState(next);
      setProblem(null);
    } catch {
      setProblem(
        'This browser refused to save the draw. Keep this tab open and export the JSON now so nothing is lost.',
      );
    }
    stateRef.current = next;
    setState(next);
  }, []);

  const actions: DrawActions = useMemo(() => {
    const updateCategory: DrawActions['updateCategory'] = (code, change) =>
      update((s) => ({ ...s, categories: { ...s.categories, [code]: change(s.categories[code]) } }));
    const updateBracket: DrawActions['updateBracket'] = (code, change) =>
      updateCategory(code, (cat) => {
        if (!cat.bracket) throw new Error('No draw has been run for this category.');
        if (cat.complete) throw new Error('This category is marked complete. Reopen it to make changes.');
        const bracket: Bracket = change(cat.bracket);
        return { ...cat, bracket, winnerId: bracketWinner(bracket)?.id ?? null };
      });
    return { update, updateCategory, updateBracket };
  }, [update]);

  // If the draw is open in a second tab on this machine, follow its changes
  // so the two tabs never overwrite each other with stale results.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== DRAW_STORAGE_KEY) return;
      const fresh = loadDrawState();
      stateRef.current = fresh;
      setState(fresh);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Same query the Entries page uses, so the list is shared and read-only.
  const { data: entries, isLoading, error } = useQuery({
    queryKey: ['admin-entries'],
    queryFn: fetchEntries,
  });

  // Keep a copy of the entry list with the draw so check-in survives a
  // dropped connection and travels with the JSON export.
  useEffect(() => {
    if (!entries) return;
    const dogs = rosterFromEntries(entries);
    if (JSON.stringify(dogs) === JSON.stringify(stateRef.current.roster?.dogs ?? null)) return;
    update((s) => ({ ...s, roster: { fetchedAt: new Date().toISOString(), dogs } }));
  }, [entries, update]);

  const suggested = upNow(state);
  const liveTotal = state.roster ? CATEGORIES.reduce((n, c) => n + state.roster!.dogs[c.code].length, 0) : null;
  const liveMismatch =
    state.roster !== null && CATEGORIES.some((c) => state.roster!.dogs[c.code].length !== c.expected);

  const activeCategory = tab === 'overall' ? null : CATEGORIES.find((c) => c.code === tab)!;
  const step: Step = activeCategory
    ? (steps[activeCategory.code] ?? suggestedStep(state.categories[activeCategory.code]))
    : 'checkin';
  const goTo = (next: Step) => {
    if (activeCategory) setSteps((cur) => ({ ...cur, [activeCategory.code]: next }));
    window.scrollTo({ top: 0 });
  };

  // Earlier categories that have not reached their final 4 while this one is being worked on.
  const outOfOrder = activeCategory
    ? CATEGORIES.slice(0, CATEGORIES.indexOf(activeCategory)).filter((c) => {
        const bracket = state.categories[c.code].bracket;
        return !bracket || !finalFourReached(bracket);
      })
    : [];

  return (
    <>
      {/* Printing shows only the results block at the bottom of this file. */}
      <style>{`@media print {
        header { display: none !important; }
        .bg-wash { background: #fff !important; }
        @page { margin: 12mm; }
      }`}</style>

      <div className="mx-auto max-w-6xl px-5 py-10 lg:px-8 print:hidden">
        <section className="mb-6 border border-show-rule bg-white p-6">
          <h1 className="display text-2xl text-show-ink">Draw</h1>
          <p className="mt-2 text-sm text-show-charcoal">
            Running order: Puppy first, then Neuter, then Show Dog. Run one category at a time through to its
            final 4, then start the next category. Winners are announced at the completion of Dog judging.
          </p>
          <ol className="mt-5 grid gap-px border border-show-rule bg-show-rule sm:grid-cols-3">
            {CATEGORIES.map((category, i) => (
              <li key={category.code} className="bg-white p-4">
                <p className="label">
                  {i + 1}. {category.short}
                  {suggested === category.code && <span className="ml-2 text-show-red">Up now</span>}
                </p>
                <p className="mt-1 text-sm text-show-ink">{categoryStatus(state.categories[category.code])}</p>
                <p className="mt-1 text-xs text-show-charcoal">
                  Expected {category.expected}
                  {state.roster && <> · entry list {state.roster.dogs[category.code].length}</>}
                </p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-show-charcoal">
            Committee count, 9 Nov 2026: {EXPECTED_TOTAL} dogs across the three categories (a dog in two
            categories counts in both).
            {liveTotal !== null && <> The entry list has {liveTotal}.</>}
          </p>
        </section>

        {liveMismatch && (
          <div className="mb-6">
            <Notice tone="warn">
              The entry list does not match the committee count:{' '}
              {CATEGORIES.filter((c) => state.roster!.dogs[c.code].length !== c.expected)
                .map((c) => `${c.short} has ${state.roster!.dogs[c.code].length}, expected ${c.expected}`)
                .join('; ')}
              . Check-in still works. Confirm the right number with the committee before running a draw.
            </Notice>
          </div>
        )}

        {problem && (
          <div className="mb-6">
            <Notice tone="warn">{problem}</Notice>
          </div>
        )}

        <div className="flex flex-wrap border border-show-rule bg-white">
          {[...CATEGORIES.map((c) => ({ key: c.code as Tab, label: c.short })), { key: 'overall' as Tab, label: 'Overall' }].map(
            (item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  'px-5 py-3 text-sm transition-colors',
                  tab === item.key ? 'bg-show-ink text-white' : 'text-show-charcoal hover:text-show-ink',
                )}
              >
                {item.label}
              </button>
            ),
          )}
        </div>

        {activeCategory ? (
          <div className="mt-5 space-y-5">
            {outOfOrder.length > 0 && !state.categories[activeCategory.code].complete && (
              <Notice>
                Running order: {outOfOrder.map((c) => c.short).join(' and ')}{' '}
                {outOfOrder.length === 1 ? 'has' : 'have'} not reached the final 4 yet. The usual order is to
                finish {outOfOrder.length === 1 ? 'that' : 'those'} first. You can carry on here if you need to.
              </Notice>
            )}

            <div className="flex flex-wrap gap-2">
              {STEPS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => goTo(item.key)}
                  className={cn(
                    'border px-4 py-2 text-sm transition-colors',
                    step === item.key
                      ? 'border-show-ink bg-white font-medium text-show-ink'
                      : 'border-show-rule bg-white text-show-charcoal hover:text-show-ink',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <h2 className="display text-xl text-show-ink">{activeCategory.title}</h2>

            {step === 'checkin' && (
              <CheckInStep
                key={activeCategory.code}
                state={state}
                code={activeCategory.code}
                actions={actions}
                judges={JUDGE_NAMES}
                goTo={goTo}
                entriesLoading={isLoading}
                entriesError={error ? (error as Error).message : null}
              />
            )}
            {step === 'draw' && (
              <DrawStep key={activeCategory.code} state={state} code={activeCategory.code} actions={actions} judges={JUDGE_NAMES} goTo={goTo} />
            )}
            {step === 'matches' && (
              <MatchesStep key={activeCategory.code} state={state} code={activeCategory.code} actions={actions} judges={JUDGE_NAMES} goTo={goTo} />
            )}
            {step === 'results' && (
              <ResultsStep key={activeCategory.code} state={state} code={activeCategory.code} actions={actions} judges={JUDGE_NAMES} goTo={goTo} />
            )}
          </div>
        ) : (
          <div className="mt-5">
            <OverallResults state={state} actions={actions} judges={JUDGE_NAMES} />
          </div>
        )}
      </div>

      {/* Print-friendly results: hidden on screen, the only thing on paper. */}
      <div className="hidden space-y-6 p-2 print:block">
        <h1 className="display text-2xl text-show-ink">DOTY 2026 draw results</h1>
        <p className="text-xs text-show-charcoal">
          Printed {new Date().toLocaleString('en-NZ')} · Judges: {JUDGE_NAMES.join(', ')}
        </p>
        <WinnersPanel state={state} />
        {CATEGORIES.map((category) => (
          <CategoryResults key={category.code} state={state} code={category.code} />
        ))}
      </div>
    </>
  );
}
