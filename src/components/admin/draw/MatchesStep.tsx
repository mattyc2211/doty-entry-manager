import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  categoryInfo,
  correctResult,
  currentRoundIndex,
  dogById,
  finalFour,
  lastDecidedMatch,
  progress,
  recordWinner,
  setVote,
  undoResult,
} from '@/lib/draw';
import { cn } from '@/lib/utils';
import { MatchCard } from './MatchCard';
import { Button, ConfirmButton, DogName, Notice, Panel } from './ui';
import type { StepProps } from './types';

export function MatchesStep({ state, code, actions, judges, goTo }: StepProps) {
  const category = categoryInfo(code);
  const cat = state.categories[code];
  const bracket = cat.bracket;
  const [openOverride, setOpenOverride] = useState<Record<number, boolean>>({});

  if (!bracket || !cat.locked) {
    return (
      <Notice>
        Run and lock the draw for {category.short} before recording results.{' '}
        <button type="button" className="underline" onClick={() => goTo('draw')}>
          Go to the draw
        </button>
      </Notice>
    );
  }

  const done = progress(bracket);
  const current = currentRoundIndex(bracket);
  const lastRound = bracket.rounds.length - 1;
  const four = finalFour(bracket);
  const last = lastDecidedMatch(bracket);
  const readOnly = cat.complete;

  // Running order: the round being judged now, then the rounds still to
  // come, then the rounds already finished.
  const order =
    current === -1
      ? bracket.rounds.map((_, r) => lastRound - r)
      : [
          ...bracket.rounds.map((_, r) => r).filter((r) => r >= current),
          ...bracket.rounds.map((_, r) => r).filter((r) => r < current),
        ];

  return (
    <div className="space-y-5">
      <div className="grid gap-px border border-show-rule bg-show-rule sm:grid-cols-2">
        <div className="bg-white p-5">
          <p className="label">Progress</p>
          <p className="code mt-2 text-2xl font-semibold text-show-ink">
            {done.decided} / {done.total}
          </p>
          <p className="mt-1 text-xs text-show-charcoal">
            matches decided
            {current >= 0 && <> · now judging {bracket.rounds[current][0].roundLabel}</>}
            {current === -1 && ' · all matches decided'}
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="label">Paddles</p>
          <p className="mt-2 text-sm text-show-ink">
            Red paddle = the first-listed dog. White paddle = the second-listed dog.
          </p>
          <p className="mt-1 text-xs text-show-charcoal">
            Tap each judge's paddle, then Record winner. Two of the three judges must agree. Tap a paddle
            again to clear it.
          </p>
        </div>
      </div>

      {four.length === 4 && (
        <Panel title={`${category.short} final 4`}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {four.map((dog) => (
              <li key={dog.id}>
                <DogName dog={dog} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-show-charcoal">
            The final 4 is set, so the next category in the running order can start.
          </p>
        </Panel>
      )}

      {readOnly ? (
        <Notice tone="ok">
          {category.short} is marked complete, so results are closed. Reopen the category on the Results step
          to change anything.
        </Notice>
      ) : (
        last && (
          <div className="flex flex-wrap items-start gap-3">
            <ConfirmButton
              label="Undo last result"
              message={`Undo match ${last.matchNumber} (${last.roundLabel}), won by ${dogById(bracket, last.winnerId)?.pedigreeName ?? 'unknown'}? The paddles stay ticked so you can fix them and record it again.`}
              confirmLabel="Undo it"
              onConfirm={() => actions.updateBracket(code, (b) => undoResult(b, last.id))}
            />
          </div>
        )
      )}

      {order.map((r) => {
        const round = bracket.rounds[r];
        const real = round.filter((m) => m.status !== 'bye');
        const decided = real.filter((m) => m.status === 'decided').length;
        const isCurrent = r === current;
        const open = openOverride[r] ?? (current === -1 || r >= current);
        return (
          <section key={r}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenOverride((cur) => ({ ...cur, [r]: !open }))}
              className="flex w-full items-center gap-3 border border-show-rule bg-white px-5 py-3 text-left"
            >
              <ChevronDown className={cn('h-4 w-4 text-show-charcoal transition-transform', open && 'rotate-180')} />
              <span className="text-base font-medium text-show-ink">{round[0].roundLabel}</span>
              {isCurrent && (
                <span className="bg-show-red px-2 py-0.5 text-xs font-semibold text-white">Judging now</span>
              )}
              <span className="code ml-auto text-xs text-show-charcoal">
                {decided} of {real.length} decided
                {round.length - real.length > 0 && ` · ${round.length - real.length} byes`}
              </span>
            </button>
            {open && (
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {round.map((match) => (
                  <MatchCard
                    key={match.id}
                    bracket={bracket}
                    match={match}
                    judges={judges}
                    readOnly={readOnly}
                    onVote={(judgeIndex, dogId) =>
                      actions.updateBracket(code, (b) => setVote(b, match.id, judgeIndex, dogId))
                    }
                    onRecord={() => actions.updateBracket(code, (b) => recordWinner(b, match.id))}
                    onCorrect={(votes) => actions.updateBracket(code, (b) => correctResult(b, match.id, votes))}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}

      {current === -1 && (
        <Button variant="primary" onClick={() => goTo('results')}>
          Go to results
        </Button>
      )}
    </div>
  );
}
