import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  canDecide,
  dependentResults,
  dogById,
  isPlayable,
  tallyText,
  tallyVotes,
  type Bracket,
  type DrawMatch,
  type SeededDog,
} from '@/lib/draw';
import { cn } from '@/lib/utils';
import { Button, DogName } from './ui';

function PaddleButton({
  colour,
  selected,
  disabled,
  onClick,
  label,
}: {
  colour: 'red' | 'white';
  selected: boolean;
  disabled: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 w-20 items-center justify-center gap-1 border-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed',
        colour === 'red' &&
          (selected ? 'border-show-red bg-show-red text-white' : 'border-show-rule bg-white text-show-red'),
        colour === 'white' &&
          (selected ? 'border-show-ink bg-white text-show-ink' : 'border-show-rule bg-white text-show-charcoal'),
        !selected && disabled && 'opacity-40',
      )}
    >
      {selected && <Check className="h-4 w-4" />}
      {colour === 'red' ? 'Red' : 'White'}
    </button>
  );
}

function waitingLabel(bracket: Bracket, match: DrawMatch, side: 'A' | 'B'): string {
  const index = bracket.rounds[match.roundIndex].indexOf(match);
  const feeder = bracket.rounds[match.roundIndex - 1]?.[2 * index + (side === 'A' ? 0 : 1)];
  return feeder ? `Winner of match ${feeder.matchNumber}` : 'To be decided';
}

function Side({
  bracket,
  match,
  side,
  dog,
  won,
}: {
  bracket: Bracket;
  match: DrawMatch;
  side: 'A' | 'B';
  dog: SeededDog | null;
  won: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-3 px-4 py-2.5', won && 'bg-show-wash')}>
      <span
        className={cn(
          'code inline-flex h-6 w-14 shrink-0 items-center justify-center border text-[11px] font-semibold uppercase',
          side === 'A' ? 'border-show-red bg-show-red text-white' : 'border-show-ink bg-white text-show-ink',
        )}
      >
        {side === 'A' ? 'Red' : 'White'}
      </span>
      {dog ? (
        <DogName dog={dog} className="flex-1" />
      ) : (
        <span className="flex-1 text-sm text-show-charcoal">{waitingLabel(bracket, match, side)}</span>
      )}
      {won && <span className="shrink-0 text-xs font-semibold text-show-paid">Winner</span>}
    </div>
  );
}

export function MatchCard({
  bracket,
  match,
  judges,
  readOnly,
  onVote,
  onRecord,
  onCorrect,
}: {
  bracket: Bracket;
  match: DrawMatch;
  judges: readonly string[];
  readOnly: boolean;
  onVote: (judgeIndex: number, dogId: string | null) => void;
  onRecord: () => void;
  onCorrect: (votes: (string | null)[]) => void;
}) {
  // While correcting a decided match, paddles are edited here and only saved
  // on "Save correction", so a half-made correction never touches the bracket.
  const [draft, setDraft] = useState<(string | null)[] | null>(null);

  const dogA = dogById(bracket, match.slotA);
  const dogB = dogById(bracket, match.slotB);
  const header = (
    <div className="flex items-center justify-between border-b border-show-rule px-4 py-2">
      <span className="code text-xs text-show-charcoal">
        Match {match.matchNumber} · {match.roundLabel}
      </span>
      {match.status === 'decided' && (
        <span className="code text-xs font-semibold text-show-ink">{tallyText(match)}</span>
      )}
    </div>
  );

  if (match.status === 'bye') {
    const through = dogA ?? dogB;
    return (
      <div className="border border-show-rule bg-white">
        {header}
        <div className="px-4 py-3">
          {through ? (
            <>
              <DogName dog={through} />
              <p className="mt-1 text-xs text-show-charcoal">Bye, advances automatically</p>
            </>
          ) : (
            <p className="text-sm text-show-charcoal">Empty match. No dog advances from here.</p>
          )}
        </div>
      </div>
    );
  }

  const correcting = draft !== null;
  const votes = draft ?? match.votes;
  const tally = tallyVotes(match.slotA, match.slotB, votes);
  const playable = isPlayable(match);
  const paddlesOpen = playable && !readOnly && (match.status === 'pending' || correcting);
  const majorityDog = dogById(bracket, tally.majorityWinnerId);
  const winnerChanges = correcting && tally.majorityWinnerId !== null && tally.majorityWinnerId !== match.winnerId;
  const cleared = winnerChanges ? dependentResults(bracket, match.id).length : 0;

  const pick = (judgeIndex: number, dogId: string | null) => {
    const next = votes[judgeIndex] === dogId ? null : dogId;
    if (correcting) setDraft(votes.map((v, i) => (i === judgeIndex ? next : v)));
    else onVote(judgeIndex, next);
  };

  return (
    <div className={cn('border bg-white', correcting ? 'border-show-red' : 'border-show-rule')}>
      {header}
      <div className="divide-y divide-show-rule">
        <Side bracket={bracket} match={match} side="A" dog={dogA} won={!correcting && match.winnerId !== null && match.winnerId === match.slotA} />
        <Side bracket={bracket} match={match} side="B" dog={dogB} won={!correcting && match.winnerId !== null && match.winnerId === match.slotB} />
      </div>

      {!playable ? (
        <p className="border-t border-show-rule px-4 py-3 text-xs text-show-charcoal">
          Waiting on earlier matches.
        </p>
      ) : (
        <div className="border-t border-show-rule px-4 py-3">
          <div className="space-y-2">
            {judges.map((judge, judgeIndex) => (
              <div key={judge} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-sm text-show-ink">{judge}</span>
                <PaddleButton
                  colour="red"
                  label={`${judge}: red paddle for ${dogA?.pedigreeName ?? 'dog A'}`}
                  selected={votes[judgeIndex] !== null && votes[judgeIndex] === match.slotA}
                  disabled={!paddlesOpen}
                  onClick={() => pick(judgeIndex, match.slotA)}
                />
                <PaddleButton
                  colour="white"
                  label={`${judge}: white paddle for ${dogB?.pedigreeName ?? 'dog B'}`}
                  selected={votes[judgeIndex] !== null && votes[judgeIndex] === match.slotB}
                  disabled={!paddlesOpen}
                  onClick={() => pick(judgeIndex, match.slotB)}
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="code mr-auto text-sm text-show-ink">
              Red {tally.a} - {tally.b} White
            </p>

            {match.status === 'pending' && !readOnly && (
              <Button variant="primary" disabled={!canDecide(match)} onClick={onRecord}>
                {majorityDog ? `Record winner: ${majorityDog.pedigreeName}` : 'Record winner'}
              </Button>
            )}

            {match.status === 'decided' && !readOnly && !correcting && (
              <Button variant="quiet" onClick={() => setDraft(match.votes.slice())}>
                Correct result
              </Button>
            )}

            {correcting && (
              <>
                <Button
                  variant="primary"
                  disabled={tally.majorityWinnerId === null}
                  onClick={() => {
                    onCorrect(votes);
                    setDraft(null);
                  }}
                >
                  {majorityDog ? `Save correction: ${majorityDog.pedigreeName}` : 'Save correction'}
                </Button>
                <Button variant="quiet" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
              </>
            )}
          </div>

          {match.status === 'pending' && !readOnly && tally.majorityWinnerId === null && tally.cast > 0 && (
            <p className="mt-2 text-xs text-show-charcoal">
              Two judges need to agree before a winner can be recorded.
            </p>
          )}
          {winnerChanges && (
            <p className="mt-2 text-xs text-show-red">
              This changes the winner.{' '}
              {cleared > 0
                ? `${cleared} later ${cleared === 1 ? 'result depends' : 'results depend'} on this match and may be cleared for re-judging.`
                : 'No later results are affected.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
