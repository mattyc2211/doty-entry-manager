import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  RECORDS_PADDLES,
  dogById,
  judgedRounds,
  judgingRoundIndex,
  isPlayable,
  type Bracket,
  type DrawMatch,
} from '@/lib/draw';
import { cn } from '@/lib/utils';
import { waitingLabel } from './MatchCard';

const ROW = 70; // height of one first-column match, in px
const COLUMN = 232;
const GAP = 28;

function Line({
  bracket,
  match,
  side,
}: {
  bracket: Bracket;
  match: DrawMatch;
  side: 'A' | 'B';
}) {
  const id = side === 'A' ? match.slotA : match.slotB;
  const dog = dogById(bracket, id);
  const settled = match.status === 'decided' || match.status === 'bye';
  const won = settled && id !== null && match.winnerId === id;
  const lost = match.status === 'decided' && id !== null && match.winnerId !== id;
  const votes = id === null ? 0 : match.votes.filter((v) => v === id).length;
  const empty =
    match.roundIndex === 0 || match.status === 'bye' ? 'Bye' : waitingLabel(bracket, match, side);

  return (
    <span className={cn('flex h-6 items-center gap-1.5 px-2', side === 'A' && 'border-b border-show-rule')}>
      <span
        aria-hidden="true"
        className={cn('h-2.5 w-2.5 shrink-0 border', side === 'A' ? 'border-show-red bg-show-red' : 'border-show-ink bg-white')}
      />
      <span
        title={dog?.pedigreeName}
        className={cn(
          'min-w-0 flex-1 truncate text-xs',
          dog ? 'pedigree text-show-ink' : 'text-show-charcoal',
          won && 'font-semibold',
          lost && 'text-show-charcoal line-through decoration-show-rule',
        )}
      >
        {dog?.catalogueNumber !== undefined && <span className="code mr-1 font-semibold">{dog.catalogueNumber}</span>}
        {dog?.pedigreeName ?? empty}
      </span>
      {RECORDS_PADDLES && match.status === 'decided' && !match.walkover && (
        <span className="code shrink-0 text-xs text-show-ink">{votes}</span>
      )}
      {won && match.walkover && <span className="code shrink-0 text-[10px] text-show-charcoal">w/o</span>}
      {won && <Check className="h-3.5 w-3.5 shrink-0 text-show-paid" aria-label="winner" />}
    </span>
  );
}

/**
 * The whole knockout drawn as a sports bracket: one column per round, each
 * match joined to the two matches that feed it, winners moving left to right.
 * Red square = first-listed dog (red paddle), white square = second-listed.
 */
export function BracketView({
  bracket,
  activeId,
  onPick,
}: {
  bracket: Bracket;
  /** The match on the judging card, outlined in red. */
  activeId?: string | null;
  /** When given, matches that can be judged or corrected are clickable. */
  onPick?: (match: DrawMatch) => void;
}) {
  const rounds = judgedRounds(bracket);
  const current = judgingRoundIndex(bracket);
  // Finished rounds are folded away by default so the bracket shrinks as the night goes on.
  const [chosenStart, setChosenStart] = useState<number | null>(null);
  const autoStart = current === -1 ? 0 : current;
  const start = Math.min(chosenStart ?? autoStart, rounds.length - 1);

  const shown = rounds.slice(start);
  const rows = shown[0].length;
  const lastShown = shown[shown.length - 1];

  return (
    <div>
      {rounds.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
          <span className="text-xs text-show-charcoal">Show from</span>
          {rounds.map((round, r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === start}
              onClick={() => setChosenStart(r)}
              className={cn(
                'border px-2.5 py-1 text-xs transition-colors',
                r === start
                  ? 'border-show-ink bg-show-ink text-white'
                  : 'border-show-rule bg-white text-show-charcoal hover:text-show-ink',
              )}
            >
              {round[0].roundLabel}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto border border-show-rule bg-white p-4">
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${shown.length + 1}, ${COLUMN}px)`,
            gridTemplateRows: `auto repeat(${rows}, ${ROW}px)`,
            columnGap: GAP,
            width: (shown.length + 1) * COLUMN + shown.length * GAP,
          }}
        >
          {shown.map((round, c) => (
            <p
              key={`head-${c}`}
              className={cn('label pb-2', start + c === current && 'text-show-red')}
              style={{ gridColumn: c + 1, gridRow: 1 }}
            >
              {round[0].roundLabel}
              {bracket.redraw?.roundIndex === start + c &&
                (bracket.redraw.kind === 'manual' ? ' · set from the ball draw' : ' · drawn again')}
              {start + c === current && ' · judging now'}
            </p>
          ))}
          <p className="label pb-2" style={{ gridColumn: shown.length + 1, gridRow: 1 }}>
            Final 4
          </p>

          {shown.map((round, c) => {
            const span = 2 ** c;
            return round.map((match, i) => {
              const clickable =
                onPick !== undefined &&
                ((match.status === 'pending' && isPlayable(match)) || match.status === 'decided');
              const body = (
                <>
                  <Line bracket={bracket} match={match} side="A" />
                  <Line bracket={bracket} match={match} side="B" />
                </>
              );
              const boxClass = cn(
                'block w-full border bg-white text-left',
                match.id === activeId ? 'border-2 border-show-red' : 'border-show-rule',
                match.status === 'bye' && 'bg-show-wash',
              );
              return (
                <div
                  key={match.id}
                  className="relative flex items-center"
                  style={{ gridColumn: c + 1, gridRow: `${i * span + 2} / span ${span}` }}
                >
                  {c > 0 && bracket.redraw?.roundIndex !== start + c && (
                    <>
                      {/* Joins the two feeding matches, then runs into this one. */}
                      <span
                        aria-hidden="true"
                        className="absolute border-y border-r border-show-charcoal/50"
                        style={{ left: -GAP, width: GAP / 2, top: '25%', bottom: '25%' }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute border-t border-show-charcoal/50"
                        style={{ left: -GAP / 2, width: GAP / 2, top: '50%' }}
                      />
                    </>
                  )}
                  <div className="w-full">
                    <span className="code block text-[10px] leading-3 text-show-charcoal">
                      Match {match.matchNumber}
                    </span>
                    {clickable ? (
                      <button
                        type="button"
                        onClick={() => onPick(match)}
                        aria-label={`Match ${match.matchNumber}: ${match.status === 'decided' ? 'correct the result' : 'judge now'}`}
                        className={cn(boxClass, 'hover:border-show-ink')}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={boxClass}>{body}</div>
                    )}
                  </div>
                </div>
              );
            });
          })}

          {lastShown.map((match, i) => {
            // One place in the final 4 for the winner of each match in the last judged round.
            const span = 2 ** (shown.length - 1);
            const dog = match.status === 'pending' ? null : dogById(bracket, match.winnerId);
            return (
              <div
                key={`four-${match.id}`}
                className="relative flex items-center"
                style={{ gridColumn: shown.length + 1, gridRow: `${i * span + 2} / span ${span}` }}
              >
                <span
                  aria-hidden="true"
                  className="absolute border-t border-show-charcoal/50"
                  style={{ left: -GAP, width: GAP, top: '50%' }}
                />
                <div className={cn('w-full border-2 px-3 py-1.5', dog ? 'border-show-red' : 'border-show-rule')}>
                  {dog ? (
                    <>
                      <p className="pedigree truncate text-sm font-semibold text-show-ink" title={dog.pedigreeName}>
                        {dog.catalogueNumber !== undefined && <span className="code mr-1">{dog.catalogueNumber}</span>}
                        {dog.pedigreeName}
                      </p>
                      <p className="truncate text-xs text-show-charcoal">{dog.breed}</p>
                    </>
                  ) : (
                    <p className="text-xs text-show-charcoal">Winner of match {match.matchNumber}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs text-show-charcoal print:hidden">
        Red square = red paddle (first listed). White square = white paddle (second listed). The green tick
        marks the winner. Scroll sideways to follow the bracket to the final 4. Judging stops there.
        {bracket.redraw &&
          (bracket.redraw.kind === 'manual'
            ? ' The quarter-finals were set from the ball draw, so they are not joined by lines to the round before.'
            : ' The final 8 was drawn again, so the quarter-finals are not joined by lines to the round before.')}
      </p>
    </div>
  );
}
