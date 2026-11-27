import { useState } from 'react';
import {
  bracketSize,
  buildBracket,
  byeCount,
  categoryInfo,
  checkedInDogs,
  dogById,
  judgedMatchCount,
  redrawMatchPair,
  judgedRoundLabels,
  swapSlots,
  type Bracket,
  type DrawMatch,
  type SlotRef,
  type SlotSide,
} from '@/lib/draw';
import { cn } from '@/lib/utils';
import { BracketView } from './BracketView';
import { Button, ConfirmButton, DogName, Notice, Panel } from './ui';
import { plural } from './format';
import type { StepProps } from './types';

function sameSlot(a: SlotRef, b: SlotRef): boolean {
  return a.matchIndex === b.matchIndex && a.side === b.side;
}

function slotId(match: DrawMatch, side: SlotSide): string | null {
  return side === 'A' ? match.slotA : match.slotB;
}

export function DrawStep({ state, code, actions, goTo }: StepProps) {
  const category = categoryInfo(code);
  const cat = state.categories[code];
  const dogs = checkedInDogs(state, code);
  const bracket = cat.bracket;

  const [selected, setSelected] = useState<SlotRef[]>([]);
  const [redrawFrom, setRedrawFrom] = useState<number | null>(null);
  const [redrawWith, setRedrawWith] = useState<number | null>(null);

  if (!cat.checkInConfirmed) {
    return (
      <Notice>
        Confirm the check-in count for {category.short} first. The draw only uses dogs that are checked in.{' '}
        <button type="button" className="underline" onClick={() => goTo('checkin')}>
          Go to check-in
        </button>
      </Notice>
    );
  }

  const n = dogs.length;
  const sizeLine =
    n >= 2
      ? `${plural(n, 'dog', 'dogs')}: bracket of ${bracketSize(n)} with ${plural(byeCount(n), 'bye', 'byes')}, ${plural(judgedMatchCount(n), 'match', 'matches')} to judge. Rounds: ${judgedRoundLabels(bracketSize(n)).join(', ')}.`
      : 'A draw needs at least 2 dogs checked in.';

  const runDraw = () => {
    setSelected([]);
    setRedrawFrom(null);
    actions.updateCategory(code, (c) => ({
      ...c,
      bracket: buildBracket(code, checkedInDogs(state, code)),
      winnerId: null,
    }));
  };

  if (!bracket) {
    return (
      <Panel title="Run the draw">
        <p className="text-sm text-show-ink">{sizeLine}</p>
        <p className="mt-2 text-sm text-show-charcoal">
          The draw shuffles the checked-in dogs at random and gives each a seed number. Byes go to the top
          seeds. You can adjust the bracket afterwards, then lock it.
        </p>
        <Button variant="primary" className="mt-4" disabled={n < 2} onClick={runDraw}>
          Run draw
        </Button>
      </Panel>
    );
  }

  const first = bracket.rounds[0];

  const toggleSlot = (ref: SlotRef) =>
    setSelected((cur) => {
      if (cur.some((s) => sameSlot(s, ref))) return cur.filter((s) => !sameSlot(s, ref));
      return [...cur.slice(-1), ref];
    });

  const selectedIds = selected.map((ref) => slotId(first[ref.matchIndex], ref.side));
  const canApply = selected.length === 2 && selectedIds.some((id) => id !== null);
  const isMove = canApply && selectedIds.some((id) => id === null);

  const applySelection = () => {
    actions.updateBracket(code, (b) => swapSlots(b, selected[0], selected[1]));
    setSelected([]);
  };

  const applyRedraw = () => {
    if (redrawFrom === null || redrawWith === null) return;
    actions.updateBracket(code, (b) => redrawMatchPair(b, redrawFrom, redrawWith));
    setRedrawFrom(null);
    setRedrawWith(null);
  };

  const matchLine = (b: Bracket, match: DrawMatch) =>
    `Match ${match.matchNumber}: ${dogById(b, match.slotA)?.pedigreeName ?? 'Bye'} v ${dogById(b, match.slotB)?.pedigreeName ?? 'Bye'}`;

  return (
    <div className="space-y-5">
      <Panel title={cat.locked ? 'Draw locked' : 'Draw run, not locked yet'}>
        <p className="text-sm text-show-ink">{sizeLine}</p>
        <p className="mt-2 text-xs text-show-charcoal">
          Drawn {new Date(bracket.drawnAt).toLocaleString('en-NZ')} · shuffle seed{' '}
          <span className="code">{bracket.shuffleSeed}</span>
          {cat.lockedAt && <> · locked {new Date(cat.lockedAt).toLocaleString('en-NZ')}</>}
        </p>

        {!cat.locked && (
          <div className="mt-4 flex flex-wrap items-start gap-3">
            <ConfirmButton
              variant="primary"
              label="Lock draw"
              message="Locking freezes the seeding. After this there are no more swaps, moves or re-draws, only results."
              confirmLabel="Lock the draw"
              onConfirm={() => {
                actions.updateCategory(code, (c) => ({
                  ...c,
                  locked: true,
                  lockedAt: new Date().toISOString(),
                }));
                goTo('matches');
              }}
            />
            <ConfirmButton
              label="Full re-draw"
              message="This throws away the current bracket, including any swaps, and shuffles every dog again."
              confirmLabel="Shuffle again"
              onConfirm={runDraw}
            />
          </div>
        )}
        {cat.locked && (
          <Button variant="primary" className="mt-4" onClick={() => goTo('matches')}>
            Go to the matches
          </Button>
        )}
      </Panel>

      {!cat.locked && (
        <Panel title="Adjust before locking">
          <ul className="space-y-1 text-sm text-show-charcoal">
            <li>Swap two dogs: tap one dog, tap another, then Swap.</li>
            <li>Move a dog: tap the dog, tap an empty bye slot, then Move.</li>
            <li>Re-draw one match: use Re-draw on that match and pick a second match to re-pair it with.</li>
          </ul>

          {selected.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border border-show-ink p-3">
              <p className="mr-auto text-sm text-show-ink">
                {selected.length === 1
                  ? 'One slot picked. Tap a second slot.'
                  : canApply
                    ? isMove
                      ? 'A dog and an empty slot are picked.'
                      : 'Two dogs are picked.'
                    : 'Both picked slots are empty. Pick at least one dog.'}
              </p>
              <Button variant="primary" disabled={!canApply} onClick={applySelection}>
                {isMove ? 'Move dog to the empty slot' : 'Swap these two dogs'}
              </Button>
              <Button variant="quiet" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          )}

          {redrawFrom !== null && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border border-show-ink p-3">
              <p className="text-sm text-show-ink">Re-draw match {first[redrawFrom].matchNumber} together with</p>
              <select
                value={redrawWith ?? ''}
                onChange={(e) => setRedrawWith(e.target.value === '' ? null : Number(e.target.value))}
                aria-label="Second match to re-pair with"
                className="h-10 min-w-0 flex-1 border border-show-rule bg-white px-2 text-sm"
              >
                <option value="">Pick a match</option>
                {first.map((match, i) =>
                  i !== redrawFrom && (match.slotA !== null || match.slotB !== null) ? (
                    <option key={match.id} value={i}>
                      {matchLine(bracket, match)}
                    </option>
                  ) : null,
                )}
              </select>
              <Button variant="primary" disabled={redrawWith === null} onClick={applyRedraw}>
                Re-draw these two matches
              </Button>
              <Button variant="quiet" onClick={() => setRedrawFrom(null)}>
                Cancel
              </Button>
            </div>
          )}
        </Panel>
      )}

      <div>
        <p className="label mb-3">{first[0].roundLabel}: first-round pairings</p>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {first.map((match, matchIndex) => (
            <div key={match.id} className="border border-show-rule bg-white">
              <div className="flex items-center justify-between border-b border-show-rule px-3 py-2">
                <span className="code text-xs text-show-charcoal">
                  Match {match.matchNumber}
                  {match.status === 'bye' && ' · bye'}
                </span>
                {!cat.locked && (match.slotA !== null || match.slotB !== null) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelected([]);
                      setRedrawWith(null);
                      setRedrawFrom(matchIndex);
                    }}
                    className="text-xs text-show-charcoal underline hover:text-show-ink"
                  >
                    Re-draw
                  </button>
                )}
              </div>
              {(['A', 'B'] as const).map((side) => {
                const dog = dogById(bracket, slotId(match, side));
                const ref = { matchIndex, side };
                const isSelected = selected.some((s) => sameSlot(s, ref));
                const body = dog ? (
                  <DogName dog={dog} />
                ) : (
                  <span className="text-sm text-show-charcoal">Empty slot (bye)</span>
                );
                return cat.locked ? (
                  <div key={side} className="border-b border-show-rule px-3 py-2 last:border-b-0">
                    {body}
                  </div>
                ) : (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setRedrawFrom(null);
                      toggleSlot(ref);
                    }}
                    className={cn(
                      'block w-full border-b border-show-rule px-3 py-2 text-left last:border-b-0 hover:bg-show-wash',
                      isSelected && 'bg-show-wash outline outline-2 -outline-offset-2 outline-show-ink',
                    )}
                  >
                    {body}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="label mb-3">The full bracket</p>
        <BracketView key={bracket.drawnAt} bracket={bracket} />
      </div>

      <details className="border border-show-rule bg-white p-5">
        <summary className="label cursor-pointer">Seed list ({bracket.dogs.length} dogs)</summary>
        <ol className="mt-3 grid gap-x-6 gap-y-1 text-sm text-show-ink sm:grid-cols-2">
          {bracket.dogs.map((dog) => (
            <li key={dog.id}>
              <span className="code text-show-charcoal">{dog.seed}.</span>{' '}
              <span className="pedigree">{dog.pedigreeName}</span>
            </li>
          ))}
        </ol>
      </details>

      {bracket.tweaks.length > 0 && (
        <Panel title="Changes made after the shuffle">
          <ul className="space-y-1 text-sm text-show-charcoal">
            {bracket.tweaks.map((tweak, i) => (
              <li key={i}>
                <span className="code text-xs">{new Date(tweak.at).toLocaleTimeString('en-NZ')}</span> {tweak.detail}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
