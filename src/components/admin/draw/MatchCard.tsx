import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  canDecide,
  dependentResults,
  dogById,
  feederMatch,
  RECORDS_PADDLES,
  isPlayable,
  resultNote,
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
        'inline-flex h-11 w-full items-center justify-center gap-2 border-2 text-base font-semibold transition-colors disabled:cursor-not-allowed',
        colour === 'red' &&
          (selected
            ? 'border-show-red bg-show-red text-white'
            : 'border-show-rule bg-white text-show-red hover:border-show-red'),
        colour === 'white' &&
          (selected
            ? 'border-show-ink bg-white text-show-ink shadow-[inset_0_0_0_2px_var(--ink,#111)]'
            : 'border-show-rule bg-white text-show-charcoal hover:border-show-ink'),
        !selected && disabled && 'opacity-40',
      )}
    >
      {selected && <Check className="h-5 w-5" />}
      {colour === 'red' ? 'Red' : 'White'}
    </button>
  );
}

/** "Winner of match 12" for a place that is still waiting on an earlier match. */
export function waitingLabel(bracket: Bracket, match: DrawMatch, side: 'A' | 'B'): string {
  const feeder = feederMatch(bracket, match, side);
  return feeder ? `Winner of match ${feeder.matchNumber}` : 'To be decided';
}

function Corner({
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
    <div className={cn('min-w-0 border-t-4 px-4 py-3', side === 'A' ? 'border-show-red' : 'border-show-ink', won && 'bg-show-wash')}>
      <p className={cn('code text-xs font-semibold uppercase', side === 'A' ? 'text-show-red' : 'text-show-ink')}>
        {side === 'A' ? 'Red paddle' : 'White paddle'}
        {won && <span className="ml-2 text-show-paid">Winner</span>}
      </p>
      {dog ? (
        <>
          <p className="pedigree mt-0.5 text-lg leading-snug text-show-ink">
            {dog.catalogueNumber !== undefined && (
              <span className="code mr-2 font-semibold">No. {dog.catalogueNumber}</span>
            )}
            {dog.pedigreeName}
          </p>
          <p className="text-xs text-show-charcoal">
            {dog.breed}
            {dog.exhibitorName && <> · {dog.exhibitorName}</>}
          </p>
        </>
      ) : (
        <p className="mt-1 text-sm text-show-charcoal">{waitingLabel(bracket, match, side)}</p>
      )}
    </div>
  );
}

/**
 * The full card for one match: both dogs, a button to tick the winner (or a
 * red and a white paddle button for each judge when paddles are recorded), and
 * the button that records the result. The Matches step shows
 * one of these at a time, for the match being judged or corrected.
 */
export function MatchCard({
  bracket,
  match,
  judges,
  readOnly,
  initialCorrecting = false,
  heading,
  onVote,
  onRecord,
  onCorrect,
  onWalkover,
  onClose,
}: {
  bracket: Bracket;
  match: DrawMatch;
  judges: readonly string[];
  readOnly: boolean;
  /** Open a decided match straight into correction. */
  initialCorrecting?: boolean;
  /** Shown at the start of the card's header line, for example "Judging now". */
  heading?: string;
  onVote: (judgeIndex: number, dogId: string | null) => void;
  onRecord: () => void;
  onCorrect: (votes: (string | null)[]) => void;
  /** Sends the named dog through because the other one is absent. */
  onWalkover?: (winnerId: string) => void;
  /** Called when a correction is saved or cancelled. */
  onClose?: () => void;
}) {
  // While correcting a decided match, paddles are edited here and only saved
  // on "Save correction", so a half-made correction never touches the bracket.
  const [draft, setDraft] = useState<(string | null)[] | null>(() =>
    initialCorrecting && match.status === 'decided' ? match.votes.slice() : null,
  );

  const [absentOpen, setAbsentOpen] = useState(false);

  const dogA = dogById(bracket, match.slotA);
  const dogB = dogById(bracket, match.slotB);
  const header = (
    <div className="flex items-center justify-between border-b border-show-rule px-4 py-2">
      <span className="code text-xs text-show-charcoal">
        {heading && <span className="mr-3 font-semibold uppercase text-show-red">{heading}</span>}
        Match {match.matchNumber} · {match.roundLabel}
      </span>
      {match.status === 'decided' && resultNote(match) && (
        <span className="code text-xs font-semibold text-show-ink">{resultNote(match)}</span>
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

  // A unanimous decision in one tap.
  const pickAll = (dogId: string | null) => {
    if (correcting) setDraft(votes.map(() => dogId));
    else votes.forEach((_, judgeIndex) => onVote(judgeIndex, dogId));
  };

  const close = () => {
    setDraft(null);
    onClose?.();
  };

  return (
    <div className={cn('border-2 bg-white', correcting ? 'border-show-red' : 'border-show-ink')}>
      {header}
      {correcting && (
        <p className="border-b border-show-rule bg-show-wash px-4 py-2 text-sm font-medium text-show-red">
          Correcting this result. Nothing changes until you press Save correction.
        </p>
      )}
      <div className="grid grid-cols-2 divide-x divide-show-rule">
        <Corner bracket={bracket} match={match} side="A" dog={dogA} won={!correcting && match.winnerId !== null && match.winnerId === match.slotA} />
        <Corner bracket={bracket} match={match} side="B" dog={dogB} won={!correcting && match.winnerId !== null && match.winnerId === match.slotB} />
      </div>

      {!playable ? (
        <p className="border-t border-show-rule px-4 py-3 text-sm text-show-charcoal">
          Waiting on earlier matches.
        </p>
      ) : (
        <div className="border-t border-show-rule px-4 py-3">
          {RECORDS_PADDLES ? (
            <>
              <div className="space-y-2">
                {judges.map((judge, judgeIndex) => (
                  <div key={judge} className="grid grid-cols-[1fr_9rem_1fr] items-center gap-3 max-sm:grid-cols-[1fr_5.5rem_1fr]">
                    <PaddleButton
                      colour="red"
                      label={`${judge}: red paddle for ${dogA?.pedigreeName ?? 'dog A'}`}
                      selected={votes[judgeIndex] !== null && votes[judgeIndex] === match.slotA}
                      disabled={!paddlesOpen}
                      onClick={() => pick(judgeIndex, match.slotA)}
                    />
                    <p className="text-center text-xs leading-tight text-show-charcoal">
                      Judge {judgeIndex + 1}
                      <span className="block font-medium text-show-ink">{judge}</span>
                    </p>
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

              {paddlesOpen && (
                <div className="mt-1.5 grid grid-cols-[1fr_9rem_1fr] gap-3 max-sm:grid-cols-[1fr_5.5rem_1fr]">
                  <button
                    type="button"
                    onClick={() => pickAll(match.slotA)}
                    className="text-xs text-show-charcoal underline hover:text-show-red"
                  >
                    All three red
                  </button>
                  <span />
                  <button
                    type="button"
                    onClick={() => pickAll(match.slotB)}
                    className="text-xs text-show-charcoal underline hover:text-show-ink"
                  >
                    All three white
                  </button>
                </div>
              )}
            </>
          ) : (
            <div>
              <p className="mb-2 text-sm text-show-charcoal">
                {correcting ? 'Tick the dog that should have won.' : 'Tick the winner.'}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {([['A', dogA, match.slotA], ['B', dogB, match.slotB]] as const).map(([side, dog, id]) => {
                  const selected = id !== null && tally.majorityWinnerId === id;
                  return (
                    <button
                      key={side}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`${side === 'A' ? 'Red' : 'White'} wins: ${dog?.pedigreeName ?? 'dog'}`}
                      disabled={!paddlesOpen}
                      onClick={() => pickAll(selected ? null : id)}
                      className={cn(
                        'flex min-h-20 w-full items-center justify-center gap-3 border-2 px-4 py-3 text-left transition-colors disabled:cursor-not-allowed',
                        side === 'A' &&
                          (selected
                            ? 'border-show-red bg-show-red text-white'
                            : 'border-show-rule bg-white text-show-red hover:border-show-red'),
                        side === 'B' &&
                          (selected
                            ? 'border-show-ink bg-white text-show-ink shadow-[inset_0_0_0_3px_var(--ink,#111)]'
                            : 'border-show-rule bg-white text-show-charcoal hover:border-show-ink'),
                        !selected && !paddlesOpen && 'opacity-40',
                      )}
                    >
                      {selected && <Check className="h-6 w-6 shrink-0" />}
                      <span className="min-w-0">
                        <span className="block text-lg font-semibold">{side === 'A' ? 'Red wins' : 'White wins'}</span>
                        <span className="pedigree block truncate text-sm">
                          {dog?.catalogueNumber !== undefined && <span className="code mr-1.5 font-semibold">{dog.catalogueNumber}</span>}
                          {dog?.pedigreeName}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-show-rule pt-3">
            <p className="code mr-auto text-base font-semibold text-show-ink">
              {RECORDS_PADDLES && `Red ${tally.a} - ${tally.b} White`}
            </p>

            {match.status === 'pending' && !readOnly && (
              <Button variant="primary" className="min-h-12 px-6 text-base" disabled={!canDecide(match)} onClick={onRecord}>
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
                  className="min-h-12 px-6 text-base"
                  disabled={tally.majorityWinnerId === null}
                  onClick={() => {
                    onCorrect(votes);
                    close();
                  }}
                >
                  {majorityDog ? `Save correction: ${majorityDog.pedigreeName}` : 'Save correction'}
                </Button>
                <Button variant="quiet" onClick={close}>
                  Cancel
                </Button>
              </>
            )}
          </div>

          {RECORDS_PADDLES && match.status === 'pending' && !readOnly && tally.majorityWinnerId === null && tally.cast > 0 && (
            <p className="mt-2 text-xs text-show-charcoal">
              Two judges need to agree before a winner can be recorded.
            </p>
          )}
          {match.status === 'pending' && !readOnly && onWalkover && dogA && dogB && (
            <div className="mt-2">
              {!absentOpen ? (
                <button
                  type="button"
                  onClick={() => setAbsentOpen(true)}
                  className="text-xs text-show-charcoal underline hover:text-show-ink"
                >
                  A dog is absent
                </button>
              ) : (
                <div role="alertdialog" className="border border-show-red p-3">
                  <p className="text-sm text-show-ink">
                    Which dog is not here? The other dog goes through without being judged, and the result
                    shows as a walkover.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <Button variant="outline" onClick={() => onWalkover(dogB.id)}>
                      Red is absent: {dogB.pedigreeName} goes through
                    </Button>
                    <Button variant="outline" onClick={() => onWalkover(dogA.id)}>
                      White is absent: {dogA.pedigreeName} goes through
                    </Button>
                    <Button variant="quiet" onClick={() => setAbsentOpen(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
          {match.walkover && !correcting && (
            <p className="mt-2 text-xs text-show-charcoal">Walkover: the other dog was absent.</p>
          )}
          {winnerChanges && (
            <p className="mt-2 text-sm text-show-red">
              This changes the winner.{' '}
              {cleared > 0
                ? `${cleared} later ${cleared === 1 ? 'result depends' : 'results depend'} on this match and will be cleared for re-judging.`
                : 'No later results are affected.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
