import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { fetchEntries } from '@/lib/admin';
import { JUDGES_2026 } from '@/data/judges';
import { applyCatalogue } from '@/data/catalogue2026';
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
import { DRAW_STORAGE_KEY, describeLoss, keepSafetyCopy, loadDrawState, saveDrawState } from '@/lib/drawStore';
import { cn } from '@/lib/utils';
import { CheckInStep } from './draw/CheckInStep';
import { DrawStep } from './draw/DrawStep';
import { MatchesStep } from './draw/MatchesStep';
import { CategoryResults, OverallResults, ResultsStep, WinnersPanel } from './draw/Results';
import { Notice } from './draw/ui';
import type { DrawActions, DrawStep as Step } from './draw/types';

type Tab = CategoryCode | 'overall';

const STEPS: { key: Step; label: string }[] = [
  { key: 'checkin', label: 'Check-in' },
  { key: 'draw', label: 'Draw' },
  { key: 'matches', label: 'Matches' },
  { key: 'results', label: 'Results' },
];

/** Whether a step's work is finished for a category, for the tick on the step bar. */
function stepDone(cat: CategoryState, step: Step): boolean {
  if (step === 'checkin') return cat.checkInConfirmed;
  if (step === 'draw') return cat.locked;
  if (step === 'matches') return cat.bracket !== null && cat.locked && bracketWinner(cat.bracket) !== null;
  return cat.complete;
}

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

/**
 * The saved entry list, lined up with the catalogue. Done every time the draw
 * is read, as well as when entries are fetched, because another tab still
 * running an older copy of this page can save the list without it.
 */
function withCatalogue(state: DrawState): DrawState {
  if (!state.roster) return state;
  const dogs = applyCatalogue(state.roster.dogs).dogs;
  if (JSON.stringify(dogs) === JSON.stringify(state.roster.dogs)) return state;
  return { ...state, roster: { ...state.roster, dogs } };
}

export function AdminDraw() {
  const [state, setState] = useState<DrawState>(() => withCatalogue(loadDrawState()));
  const stateRef = useRef(state);
  const [problem, setProblem] = useState<string | null>(null);

  const [tab, setTabOnly] = useState<Tab>(() => upNow(state) ?? 'overall');
  const [steps, setSteps] = useState<Partial<Record<CategoryCode, Step>>>(() => {
    const first = upNow(state);
    return first ? { [first]: suggestedStep(state.categories[first]) } : {};
  });
  // Opening a category lands on the step it is up to. After that the step only
  // changes when a button says so, never by itself in the middle of judging.
  const setTab = useCallback((next: Tab) => {
    if (next !== 'overall') {
      setSteps((cur) => ({ ...cur, [next]: suggestedStep(stateRef.current.categories[next]) }));
    }
    setTabOnly(next);
    window.scrollTo({ top: 0 });
  }, []);

  // Every change goes through here: apply it, save it, then show it. If the
  // change is refused (a rule in draw.ts) nothing is saved and the reason is shown.
  const update = useCallback((change: (current: DrawState) => DrawState) => {
    let next: DrawState;
    try {
      next = withCatalogue(change(stateRef.current));
    } catch (e) {
      setProblem((e as Error).message);
      return;
    }
    // Anything that throws results away leaves a copy behind, so a slip of the
    // finger on Reset can be put right from the Overall tab.
    const loss = describeLoss(stateRef.current, next);
    if (loss) keepSafetyCopy(stateRef.current, loss);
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
      const fresh = withCatalogue(loadDrawState());
      stateRef.current = fresh;
      setState(fresh);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Save a copy of the app on this machine so the page still opens if the
  // venue connection is down. Only on the built site, and only from this page.
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    const appFiles = () => [
      '/index.html',
      ...new Set(
        [
          ...Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]'), (el) => el.src),
          ...Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"],link[rel="modulepreload"]'), (el) => el.href),
          ...performance.getEntriesByType('resource').map((entry) => entry.name),
        ]
          .filter((url) => url.startsWith(window.location.origin + '/assets/'))
          .map((url) => new URL(url).pathname),
      ),
    ];
    (async () => {
      try {
        await navigator.serviceWorker.register('/admin/draw-sw.js', { scope: '/admin/' });
        const registration = await navigator.serviceWorker.ready;
        // The spreadsheet code loads on demand. Fetch it now so the export works offline too.
        await import('xlsx').catch(() => undefined);
        if (!cancelled) registration.active?.postMessage({ type: 'save', urls: appFiles() });
      } catch {
        // No offline copy. The page works as before while the connection holds.
      }
    })();
    return () => {
      cancelled = true;
    };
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
    const { dogs } = applyCatalogue(rosterFromEntries(entries));
    // An empty answer after a good one means the sign-in lapsed or the venue
    // connection hiccupped. Keep the list already saved on this machine.
    const saved = stateRef.current.roster;
    const savedCount = saved ? CATEGORIES.reduce((n, c) => n + saved.dogs[c.code].length, 0) : 0;
    const freshCount = CATEGORIES.reduce((n, c) => n + dogs[c.code].length, 0);
    if ((entries.length === 0 || freshCount === 0) && savedCount > 0) return;
    if (JSON.stringify(dogs) === JSON.stringify(stateRef.current.roster?.dogs ?? null)) return;
    update((s) => ({ ...s, roster: { fetchedAt: new Date().toISOString(), dogs } }));
  }, [entries, update]);

  // What lining the entry list up with the committee's sheet changed, shown so nothing is hidden.
  const catalogue = useMemo(() => (entries ? applyCatalogue(rosterFromEntries(entries)).report : null), [entries]);
  const numbered = state.roster
    ? CATEGORIES.some((c) => state.roster!.dogs[c.code].some((dog) => dog.catalogueNumber !== undefined))
    : false;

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

      <div className="mx-auto max-w-6xl px-5 py-5 lg:px-8 print:hidden">
        <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="display text-2xl text-show-ink">Draw</h1>
          <p className="text-sm text-show-charcoal">
            Puppy first, then Neuter, then Show Dog. Each runs to its final 4 before the next one starts.
          </p>
        </div>

        {liveMismatch && (
          <div className="mb-4">
            <Notice tone="warn">
              The entry list does not match the committee count of {EXPECTED_TOTAL}
              {liveTotal !== null && <> (the entry list has {liveTotal})</>}:{' '}
              {CATEGORIES.filter((c) => state.roster!.dogs[c.code].length !== c.expected)
                .map((c) => `${c.short} has ${state.roster!.dogs[c.code].length}, expected ${c.expected}`)
                .join('; ')}
              . Check-in still works. Confirm the right number with the committee before running a draw.
            </Notice>
          </div>
        )}

        {problem && (
          <div className="mb-4">
            <Notice tone="warn">{problem}</Notice>
          </div>
        )}

        {catalogue && numbered && catalogue.unnumbered.length > 0 && (
          <div className="mb-4">
            <Notice tone="warn">
              In the entry system but not on the committee's sheet, so with no catalogue number:{' '}
              {catalogue.unnumbered.map((d) => d.pedigreeName).join('; ')}. They are still in the check-in
              list. Ask the committee before ticking them.
            </Notice>
          </div>
        )}


        {/* The category tabs double as the status board for the night. */}
        <div role="tablist" className="grid gap-px border border-show-rule bg-show-rule sm:grid-cols-4">
          {CATEGORIES.map((category, i) => (
            <button
              key={category.code}
              type="button"
              role="tab"
              aria-selected={tab === category.code}
              onClick={() => setTab(category.code)}
              className={cn(
                'px-4 py-3 text-left transition-colors',
                tab === category.code ? 'bg-show-ink text-white' : 'bg-white text-show-ink hover:bg-show-wash',
              )}
            >
              <span className="block text-sm font-medium">
                {i + 1}. {category.short}
                {suggested === category.code && (
                  <span
                    className={cn(
                      'ml-2 px-1.5 py-0.5 text-[11px] font-semibold',
                      tab === category.code ? 'bg-white text-show-red' : 'bg-show-red text-white',
                    )}
                  >
                    Up now
                  </span>
                )}
              </span>
              <span className={cn('mt-0.5 block text-xs', tab === category.code ? 'text-white/80' : 'text-show-charcoal')}>
                {categoryStatus(state.categories[category.code])}
              </span>
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overall'}
            onClick={() => setTab('overall')}
            className={cn(
              'px-4 py-3 text-left transition-colors',
              tab === 'overall' ? 'bg-show-ink text-white' : 'bg-white text-show-ink hover:bg-show-wash',
            )}
          >
            <span className="block text-sm font-medium">Overall</span>
            <span className={cn('mt-0.5 block text-xs', tab === 'overall' ? 'text-white/80' : 'text-show-charcoal')}>
              Winners, backup, reset
            </span>
          </button>
        </div>

        {activeCategory ? (
          <div className="mt-4 space-y-4">
            {outOfOrder.length > 0 && !state.categories[activeCategory.code].complete && (
              <Notice>
                Running order: {outOfOrder.map((c) => c.short).join(' and ')}{' '}
                {outOfOrder.length === 1 ? 'has' : 'have'} not reached the final 4 yet. The usual order is to
                finish {outOfOrder.length === 1 ? 'that' : 'those'} first. You can carry on here if you need to.
              </Notice>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <h2 className="display mr-auto text-xl text-show-ink">{activeCategory.title}</h2>
              <ol className="flex flex-wrap gap-2">
                {STEPS.map((item, i) => {
                  const done = stepDone(state.categories[activeCategory.code], item.key);
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        aria-current={step === item.key ? 'step' : undefined}
                        onClick={() => goTo(item.key)}
                        className={cn(
                          'inline-flex items-center gap-2 border px-3 py-2 text-sm transition-colors',
                          step === item.key
                            ? 'border-show-ink bg-show-ink font-medium text-white'
                            : 'border-show-rule bg-white text-show-charcoal hover:text-show-ink',
                        )}
                      >
                        {done ? (
                          <Check className={cn('h-4 w-4', step === item.key ? 'text-white' : 'text-show-paid')} aria-label="done" />
                        ) : (
                          <span className="code text-xs">{i + 1}</span>
                        )}
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            {step === 'checkin' && (
              <CheckInStep
                key={activeCategory.code}
                state={state}
                code={activeCategory.code}
                actions={actions}
                judges={JUDGE_NAMES}
                goTo={goTo}
                openCategory={setTab}
                entriesLoading={isLoading}
                entriesError={error ? (error as Error).message : null}
              />
            )}
            {step === 'draw' && (
              <DrawStep key={activeCategory.code} state={state} code={activeCategory.code} actions={actions} judges={JUDGE_NAMES} goTo={goTo} openCategory={setTab} />
            )}
            {step === 'matches' && (
              <MatchesStep key={activeCategory.code} state={state} code={activeCategory.code} actions={actions} judges={JUDGE_NAMES} goTo={goTo} openCategory={setTab} />
            )}
            {step === 'results' && (
              <ResultsStep key={activeCategory.code} state={state} code={activeCategory.code} actions={actions} judges={JUDGE_NAMES} goTo={goTo} openCategory={setTab} />
            )}
          </div>
        ) : (
          <div className="mt-5">
            <OverallResults state={state} actions={actions} judges={JUDGE_NAMES} />
          </div>
        )}

        {catalogue && (catalogue.leftOut.length > 0 || catalogue.added.length > 0) && (
          <details className="mt-6 border border-show-rule bg-white px-4 py-2 text-sm text-show-charcoal">
            <summary className="cursor-pointer">
              The check-in lists match the committee's sheet of {EXPECTED_TOTAL} dogs
              {catalogue.leftOut.length > 0 && <>. {catalogue.leftOut.length} entries left out</>}
              {catalogue.added.length > 0 && <>. {catalogue.added.length} late entry added</>}. Tap to see which.
            </summary>
            <ul className="mt-2 space-y-1">
              {catalogue.leftOut.map((d, i) => (
                <li key={`out-${i}`}>
                  Left out ({d.reason}): <span className="pedigree text-show-ink">{d.pedigreeName}</span>
                </li>
              ))}
              {catalogue.added.map((d, i) => (
                <li key={`in-${i}`}>
                  Added (taken by hand, not in the entry system):{' '}
                  <span className="pedigree text-show-ink">{d.pedigreeName}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <details className="mt-3 border border-show-rule bg-white px-4 py-2 text-sm text-show-charcoal">
          <summary className="cursor-pointer">If something goes wrong</summary>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <span className="text-show-ink">The internet drops.</span> Keep going. Everything is saved on this
              laptop and the page still opens. If a sign-in screen appears, press "Open the saved draw".
            </li>
            <li>
              <span className="text-show-ink">A dog is not in the ring.</span> On the judging card, press "A dog
              is absent" and send the other dog through.
            </li>
            <li>
              <span className="text-show-ink">A wrong result was recorded.</span> "Undo last result" at the top of
              Matches, or tap the match in the bracket to correct it.
            </li>
            <li>
              <span className="text-show-ink">Something was reset by mistake.</span> Overall tab, "Put the draw
              back". The tool keeps a copy every time results are thrown away.
            </li>
            <li>
              <span className="text-show-ink">The laptop dies.</span> On another laptop, sign in, open Draw, go to
              Overall and import the newest "doty-draw-2026" file from the first laptop's Downloads folder.
            </li>
            <li>
              <span className="text-show-ink">The page looks stuck.</span> Reload it. Nothing is lost by a reload.
              Stay in the same browser, in a normal window, all night.
            </li>
            <li>
              <span className="text-show-ink">Nothing works.</span> Use the printed spreadsheet and paper slips.
              Results can be typed in afterwards.
            </li>
          </ul>
        </details>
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
