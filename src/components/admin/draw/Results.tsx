import { useRef, useState } from 'react';
import { Download, Printer, Upload } from 'lucide-react';
import {
  CATEGORIES,
  bracketWinner,
  categoryInfo,
  dogById,
  finalFour,
  finalMatch,
  finalists,
  progress,
  runnerUp,
  tallyText,
  type CategoryCode,
  type DrawMatch,
  type DrawState,
} from '@/lib/draw';
import { resultsCsv, workbookSheets } from '@/lib/drawExport';
import {
  downloadBackup,
  downloadTextFile,
  fileStamp,
  importDrawJson,
  resetAll,
  resetCategory,
  safetyCopies,
} from '@/lib/drawStore';
import { BracketView } from './BracketView';
import { Button, ConfirmButton, DogName, Notice, Panel } from './ui';
import type { DrawActions, StepProps } from './types';

function paddleLetters(match: DrawMatch): string {
  return match.votes
    .map((vote) => (vote === null ? '-' : vote === match.slotA ? 'R' : 'W'))
    .join(' ');
}

/** Everything known about one category's results. Used on screen and in print. */
export function CategoryResults({ state, code }: { state: DrawState; code: CategoryCode }) {
  const category = categoryInfo(code);
  const cat = state.categories[code];
  const bracket = cat.bracket;

  if (!bracket) {
    return (
      <section className="border border-show-rule bg-white p-5">
        <h3 className="display text-lg text-show-ink">{category.title}</h3>
        <p className="mt-2 text-sm text-show-charcoal">No draw has been run yet.</p>
      </section>
    );
  }

  const winner = bracketWinner(bracket);
  const second = runnerUp(bracket);
  const four = finalFour(bracket);
  const two = finalists(bracket);
  const done = progress(bracket);

  return (
    <section className="border border-show-rule bg-white p-5">
      <h3 className="display text-lg text-show-ink">{category.title}</h3>
      <p className="mt-1 text-xs text-show-charcoal">
        {bracket.dogCount} dogs · bracket of {bracket.size} · {bracket.byes} {bracket.byes === 1 ? 'bye' : 'byes'} ·{' '}
        {done.decided} of {done.total} matches decided · {cat.complete ? 'marked complete' : 'in progress'}
      </p>

      <div className="mt-4 grid gap-5 sm:grid-cols-3">
        <div>
          <p className="label">Winner</p>
          {winner ? (
            <DogName dog={winner} className="mt-2" />
          ) : (
            <p className="mt-2 text-sm text-show-charcoal">Not decided yet</p>
          )}
          {second && (
            <p className="mt-2 text-xs text-show-charcoal">
              Runner-up: <span className="pedigree">{second.pedigreeName}</span>
            </p>
          )}
        </div>
        <div>
          <p className="label">Finalists</p>
          {two.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {two.map((dog) => (
                <li key={dog.id}>
                  <DogName dog={dog} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-show-charcoal">Not reached yet</p>
          )}
        </div>
        <div>
          <p className="label">Final 4 (semi-finalists)</p>
          {four.length === 4 ? (
            <ul className="mt-2 space-y-2">
              {four.map((dog) => (
                <li key={dog.id}>
                  <DogName dog={dog} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-show-charcoal">Not reached yet</p>
          )}
        </div>
      </div>

      <div className="mt-6 print:hidden">
        <p className="label mb-2">Bracket</p>
        <BracketView bracket={bracket} />
      </div>

      {bracket.rounds.map((round) => (
        <div key={round[0].id} className="mt-6 break-inside-avoid">
          <p className="label mb-2">{round[0].roundLabel}</p>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-show-rule text-xs text-show-charcoal">
                <th className="w-12 py-1.5 pr-2 font-medium">Match</th>
                <th className="py-1.5 pr-2 font-medium">Red (first listed)</th>
                <th className="py-1.5 pr-2 font-medium">White (second listed)</th>
                <th className="w-20 py-1.5 pr-2 font-medium">Paddles</th>
                <th className="w-14 py-1.5 pr-2 font-medium">Tally</th>
                <th className="py-1.5 font-medium">Winner</th>
              </tr>
            </thead>
            <tbody>
              {round.map((match) => {
                const a = dogById(bracket, match.slotA);
                const b = dogById(bracket, match.slotB);
                const won = dogById(bracket, match.winnerId);
                return (
                  <tr key={match.id} className="border-b border-show-rule align-top last:border-b-0">
                    <td className="code py-1.5 pr-2 text-show-charcoal">{match.matchNumber}</td>
                    <td className="py-1.5 pr-2 text-show-ink">{a?.pedigreeName ?? (match.status === 'bye' ? 'Bye' : '')}</td>
                    <td className="py-1.5 pr-2 text-show-ink">{b?.pedigreeName ?? (match.status === 'bye' ? 'Bye' : '')}</td>
                    <td className="code py-1.5 pr-2 text-show-charcoal">
                      {match.status === 'decided' ? paddleLetters(match) : ''}
                    </td>
                    <td className="code py-1.5 pr-2 text-show-ink">
                      {match.status === 'decided' ? tallyText(match) : ''}
                    </td>
                    <td className="py-1.5 text-show-ink">
                      {match.status === 'bye'
                        ? won
                          ? `${won.pedigreeName} (bye)`
                          : 'No dog'
                        : (won?.pedigreeName ?? '')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
      <p className="mt-3 text-xs text-show-charcoal">
        Paddles are listed in judge order. R = red paddle, W = white paddle, - = no paddle recorded.
      </p>
    </section>
  );
}

/** One winner per category, for the announcement at the completion of Dog judging. */
export function WinnersPanel({ state }: { state: DrawState }) {
  return (
    <section className="border border-show-rule bg-white p-5">
      <p className="label">Winners, for announcement at the completion of Dog judging</p>
      <div className="mt-4 grid gap-5 sm:grid-cols-3">
        {CATEGORIES.map((category) => {
          const cat = state.categories[category.code];
          const winner = cat.bracket ? bracketWinner(cat.bracket) : null;
          return (
            <div key={category.code}>
              <p className="text-sm font-medium text-show-ink">{category.title}</p>
              {winner && cat.complete && <DogName dog={winner} className="mt-2" />}
              {winner && !cat.complete && (
                <>
                  <DogName dog={winner} className="mt-2" />
                  <p className="mt-1 text-xs text-show-red">
                    Provisional. Mark the category complete to confirm.
                  </p>
                </>
              )}
              {!winner && <p className="mt-2 text-sm text-show-charcoal">Not decided yet</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

async function downloadWorkbook(state: DrawState, judges: readonly string[]): Promise<void> {
  // Loaded on demand so the spreadsheet library stays out of the main bundle.
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  for (const sheet of workbookSheets(state, { judges })) {
    const worksheet = XLSX.utils.aoa_to_sheet(sheet.rows);
    worksheet['!cols'] = sheet.widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
  }
  XLSX.writeFile(workbook, `doty-draw-2026-${fileStamp()}.xlsx`);
}

export function ExportBar({ state, judges }: { state: DrawState; judges: readonly string[] }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Panel title="Export">
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => downloadBackup(state)}>
          <Download className="h-4 w-4" /> JSON (full backup)
        </Button>
        <Button
          onClick={() =>
            downloadTextFile(
              `doty-draw-2026-results-${fileStamp()}.csv`,
              // The BOM makes Excel read accented names correctly.
              '﻿' + resultsCsv(state, judges),
              'text/csv;charset=utf-8',
            )
          }
        >
          <Download className="h-4 w-4" /> CSV (results)
        </Button>
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await downloadWorkbook(state, judges);
            } catch (e) {
              setError(`The spreadsheet could not be made (${(e as Error).message}). Use the CSV export.`);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download className="h-4 w-4" /> {busy ? 'Making spreadsheet…' : 'Spreadsheet (xlsx)'}
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print results
        </Button>
      </div>
      <p className="mt-3 text-xs text-show-charcoal">
        The draw is saved only in this browser on this machine. Export the JSON after each round so the
        results can be restored somewhere else if needed.
      </p>
      {error && <p className="mt-2 text-sm text-show-red">{error}</p>}
    </Panel>
  );
}

/** Step 4 for one category. */
export function ResultsStep({ state, code, actions, judges, goTo }: StepProps) {
  const category = categoryInfo(code);
  const cat = state.categories[code];
  const finalDecided = cat.bracket !== null && finalMatch(cat.bracket).status === 'decided';

  return (
    <div className="space-y-5">
      {cat.bracket && !cat.complete && (
        <Panel title="Complete the category">
          {finalDecided ? (
            <ConfirmButton
              variant="primary"
              label={`Mark ${category.short} complete`}
              message={`This closes ${category.short} and confirms ${bracketWinner(cat.bracket)?.pedigreeName ?? 'the winner'} as the winner. Results can no longer be corrected unless the category is reopened.`}
              confirmLabel="Mark complete"
              onConfirm={() =>
                actions.updateCategory(code, (c) => ({
                  ...c,
                  complete: true,
                  completedAt: new Date().toISOString(),
                }))
              }
            />
          ) : (
            <p className="text-sm text-show-charcoal">
              The final has not been decided yet.{' '}
              <button type="button" className="underline" onClick={() => goTo('matches')}>
                Go to the matches
              </button>
            </p>
          )}
        </Panel>
      )}

      {cat.complete && (
        <Panel title="Category complete">
          <p className="mb-3 text-sm text-show-ink">
            {category.short} was marked complete
            {cat.completedAt && <> at {new Date(cat.completedAt).toLocaleString('en-NZ')}</>}.
          </p>
          <ConfirmButton
            label="Reopen category"
            message="Reopening lets results be corrected again. The winner goes back to provisional until the category is marked complete again."
            confirmLabel="Reopen"
            onConfirm={() => actions.updateCategory(code, (c) => ({ ...c, complete: false, completedAt: null }))}
          />
        </Panel>
      )}

      <CategoryResults state={state} code={code} />
      <ExportBar state={state} judges={judges} />
    </div>
  );
}

/** The Overall tab: winners, every category's results, backup and reset. */
export function OverallResults({
  state,
  actions,
  judges,
}: {
  state: DrawState;
  actions: DrawActions;
  judges: readonly string[];
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<DrawState | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  // Read on each render: a reset on this tab adds a copy and re-renders it.
  const copies = safetyCopies();

  const readFile = async (file: File | undefined) => {
    setImportError(null);
    setPendingImport(null);
    if (!file) return;
    try {
      setPendingImport(importDrawJson(await file.text()));
    } catch (e) {
      setImportError((e as Error).message);
    }
    if (fileInput.current) fileInput.current.value = '';
  };

  return (
    <div className="space-y-5">
      <WinnersPanel state={state} />
      <ExportBar state={state} judges={judges} />

      <Panel title="Restore from a JSON backup">
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => readFile(e.target.files?.[0])}
        />
        <Button onClick={() => fileInput.current?.click()}>
          <Upload className="h-4 w-4" /> Import JSON
        </Button>
        {importError && <p className="mt-3 text-sm text-show-red">{importError}</p>}
        {pendingImport && (
          <div className="mt-3 border border-show-red p-4">
            <p className="text-sm text-show-ink">
              This backup was saved {new Date(pendingImport.updatedAt).toLocaleString('en-NZ')}. Importing
              replaces everything in the draw on this machine:{' '}
              {CATEGORIES.map((c) => {
                const bracket = pendingImport.categories[c.code].bracket;
                if (!bracket) return `${c.short} no draw`;
                const done = progress(bracket);
                return `${c.short} ${done.decided} of ${done.total} decided`;
              }).join(', ')}
              .
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  const incoming = pendingImport;
                  actions.update(() => incoming);
                  setPendingImport(null);
                }}
              >
                Replace with this backup
              </Button>
              <Button variant="quiet" onClick={() => setPendingImport(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Panel>

      {CATEGORIES.map((category) => (
        <CategoryResults key={category.code} state={state} code={category.code} />
      ))}

      {copies.length > 0 && (
        <Panel title="Put the draw back">
          <p className="mb-3 text-sm text-show-charcoal">
            Each time results are thrown away (a reset, a discarded draw, a restore), the tool keeps the draw
            as it was just before. Putting one back replaces what is on screen now.
          </p>
          <ul className="space-y-3">
            {copies.map((copy) => (
              <li key={copy.at} className="flex flex-wrap items-start gap-3">
                <p className="mr-auto text-sm text-show-ink">
                  As it was at {new Date(copy.at).toLocaleTimeString('en-NZ', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
                  <span className="block text-xs text-show-charcoal">Before losing {copy.reason}</span>
                </p>
                <ConfirmButton
                  label="Put this back"
                  message="This replaces the draw on screen with this earlier copy. The draw on screen now is kept as a copy too, so this can be undone."
                  confirmLabel="Put it back"
                  onConfirm={() => actions.update(() => copy.state)}
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Reset">
        <p className="mb-3 text-sm text-show-charcoal">
          A reset clears check-in, the draw and every result. Export the JSON first if there is any chance
          you will want it back.
        </p>
        <div className="flex flex-wrap items-start gap-3">
          {CATEGORIES.map((category) => (
            <ConfirmButton
              key={category.code}
              label={`Reset ${category.short}`}
              message={`Clear check-in, the draw and all results for ${category.title}? The other categories are not touched.`}
              confirmLabel={`Reset ${category.short}`}
              onConfirm={() => actions.update((s) => resetCategory(s, category.code))}
            />
          ))}
          <ConfirmButton
            label="Reset everything"
            message="Clear check-in, draws and results for all three categories? This cannot be undone without a JSON backup."
            confirmLabel="Reset everything"
            onConfirm={() => actions.update((s) => resetAll(s))}
          />
        </div>
      </Panel>
    </div>
  );
}
