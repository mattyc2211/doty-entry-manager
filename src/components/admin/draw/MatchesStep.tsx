import { useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import {
  CATEGORIES,
  FINAL_EIGHT_REDRAW_CATEGORIES,
  canSetManualFinalEight,
  drawFinished,
  canRedrawFinalEight,
  categoryInfo,
  confirmRound,
  correctResult,
  dogById,
  finalEight,
  finalFour,
  finalEightRoundIndex,
  finalFourReached,
  isPlayable,
  judgedMatches,
  judgedProgress,
  judgedRoundCount,
  judgingRoundIndex,
  lastDecidedMatch,
  recordWalkover,
  recordWinner,
  redrawFinalEight,
  roundAwaitingCheck,
  resultNote,
  setFinalEightPairings,
  setVote,
  undoResult,
  validateFinalEightPairings,
  type Bracket,
  type DrawMatch,
} from '@/lib/draw';
import { downloadBackup, lastBackupAt } from '@/lib/drawStore';
import { cn } from '@/lib/utils';
import { BracketView } from './BracketView';
import { MatchCard, waitingLabel } from './MatchCard';
import { Button, ConfirmButton, DogName, Notice, Panel } from './ui';
import type { StepProps } from './types';

/** "55 Joyau Man Of The Moment": the catalogue number in front of the name when there is one. */
function named(dog: { pedigreeName: string; catalogueNumber?: number } | null | undefined): string | undefined {
  if (!dog) return undefined;
  return dog.catalogueNumber !== undefined ? `${dog.catalogueNumber} ${dog.pedigreeName}` : dog.pedigreeName;
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-NZ', { hour: 'numeric', minute: '2-digit' });
}

/** One line for a match that is not the one on the big card. */
function MatchRow({
  bracket,
  match,
  active,
  readOnly,
  onJudge,
  onCorrect,
}: {
  bracket: Bracket;
  match: DrawMatch;
  active: boolean;
  readOnly: boolean;
  onJudge: () => void;
  onCorrect: () => void;
}) {
  const a = dogById(bracket, match.slotA);
  const b = dogById(bracket, match.slotB);
  const winner = dogById(bracket, match.winnerId);
  const loser = match.winnerId === match.slotA ? b : a;

  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-show-rule px-4 py-2.5 last:border-b-0',
        active && 'bg-show-wash',
      )}
    >
      <span className="code w-20 shrink-0 text-xs text-show-charcoal">Match {match.matchNumber}</span>

      {match.status === 'bye' ? (
        <span className="min-w-0 flex-1 text-sm text-show-charcoal">
          {winner ? (
            <>
              <span className="pedigree text-show-ink">{named(winner)}</span> has a bye and goes straight
              through
            </>
          ) : (
            'Empty match, no dog advances'
          )}
        </span>
      ) : match.status === 'decided' ? (
        <span className="min-w-0 flex-1 text-sm text-show-charcoal">
          <span className="pedigree font-medium text-show-ink">{named(winner)}</span> beat{' '}
          <span className="pedigree">{named(loser)}</span>{' '}
          <span className="code text-xs text-show-ink">{resultNote(match)}</span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 text-sm text-show-ink">
          <span className={a ? 'pedigree' : 'text-show-charcoal'}>
            {named(a) ?? waitingLabel(bracket, match, 'A')}
          </span>
          <span className="mx-2 text-xs text-show-charcoal">v</span>
          <span className={b ? 'pedigree' : 'text-show-charcoal'}>
            {named(b) ?? waitingLabel(bracket, match, 'B')}
          </span>
        </span>
      )}

      {active && <span className="shrink-0 text-xs font-semibold text-show-red">On the card above</span>}
      {!active && !readOnly && match.status === 'pending' && isPlayable(match) && (
        <button type="button" onClick={onJudge} className="shrink-0 text-xs text-show-charcoal underline hover:text-show-ink">
          Judge this one now
        </button>
      )}
      {!active && !readOnly && match.status === 'decided' && (
        <button type="button" onClick={onCorrect} className="shrink-0 text-xs text-show-charcoal underline hover:text-show-ink">
          Correct
        </button>
      )}
    </li>
  );
}

export function MatchesStep({ state, code, actions, judges, goTo, openCategory }: StepProps) {
  const category = categoryInfo(code);
  const cat = state.categories[code];
  const bracket = cat.bracket;
  const [openOverride, setOpenOverride] = useState<Record<number, boolean>>({});
  // The match picked by hand to judge out of order, and the decided match being corrected.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [backupAt, setBackupAt] = useState<string | null>(lastBackupAt);
  const [autoBackupNote, setAutoBackupNote] = useState<string | null>(null);
  const [view, setView] = useState<'bracket' | 'list'>('bracket');
  // The 4 pairings typed in from the ball draw, as dog ids, and the
  // quarter-finals they were copied from. The draft follows the live
  // quarter-finals until it is confirmed, so it always starts from what is
  // on screen now.
  const [pairDraft, setPairDraft] = useState<string[][]>([]);
  const [pairDraftKey, setPairDraftKey] = useState('');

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

  const done = judgedProgress(bracket);
  const current = judgingRoundIndex(bracket);
  const roundTotal = judgedRoundCount(bracket);
  const lastRound = roundTotal - 1;
  const four = finalFour(bracket);
  const last = lastDecidedMatch(bracket);
  const readOnly = cat.complete;
  const finished = drawFinished(bracket);
  const matches = judgedMatches(bracket);

  const isOpen = (m: DrawMatch) => m.status === 'pending' && isPlayable(m);
  const correcting = readOnly ? null : (matches.find((m) => m.id === correctingId && m.status === 'decided') ?? null);
  const picked = matches.find((m) => m.id === pickedId && isOpen(m)) ?? null;
  // Next up: the hand-picked match, otherwise the first open match in running order.
  // A finished round is read back and confirmed before the next round opens.
  const awaiting = readOnly ? -1 : roundAwaitingCheck(bracket);
  const next = readOnly || awaiting !== -1 ? null : (picked ?? matches.find(isOpen) ?? null);
  const onCard = correcting ?? next;
  const toCheck = awaiting !== -1 && !correcting ? bracket.rounds[awaiting].filter((m) => m.status === 'decided') : null;
  // The check on the last judged round is the one that settles the final 4.
  const lastCheck = awaiting === lastRound;
  const afterCheckLabel = awaiting !== -1 && !lastCheck ? bracket.rounds[awaiting + 1][0].roundLabel : '';

  // Puppy and Show Dog may draw their final 8 again, until a quarter-final is recorded.
  const redrawAllowed =
    !readOnly && awaiting === -1 && FINAL_EIGHT_REDRAW_CATEGORIES.includes(code) && canRedrawFinalEight(bracket);

  // Every category may set its final 8 by hand from the ball draw, under the
  // same gate: all 8 dogs known, no quarter-final recorded yet.
  const qfRound = finalEightRoundIndex(bracket);
  const qfMatches = qfRound === -1 ? [] : bracket.rounds[qfRound];
  const manualAllowed = !readOnly && awaiting === -1 && canSetManualFinalEight(bracket);
  const eightDogs = manualAllowed ? finalEight(bracket) : [];
  const qfKey = qfMatches.map((m) => `${m.slotA ?? ''}|${m.slotB ?? ''}`).join('/');
  if (manualAllowed && pairDraftKey !== qfKey) {
    setPairDraftKey(qfKey);
    setPairDraft(qfMatches.map((m) => [m.slotA ?? '', m.slotB ?? '']));
  }
  const manualProblem = manualAllowed ? validateFinalEightPairings(bracket, pairDraft) : null;
  const placedIds = pairDraft.flat().filter((id) => id !== '');
  const unplaced = eightDogs.filter((dog) => !placedIds.includes(dog.id));

  const roundOf = (m: DrawMatch) => bracket.rounds[m.roundIndex];
  const leftInRound = next ? roundOf(next).filter((m) => m.status === 'pending').length : 0;

  // The schedule runs every category to its final 4 before any semi-final.
  const laterCategory =
    finished
      ? CATEGORIES.slice(CATEGORIES.findIndex((c) => c.code === code) + 1).find((c) => {
          const other = state.categories[c.code].bracket;
          return !other || !finalFourReached(other);
        })
      : undefined;

  const backup = (snapshot = state) => {
    const at = downloadBackup(snapshot);
    setBackupAt(at);
    return at;
  };

  // One path for a judged result and a walkover, so both get the automatic backup.
  const record = (match: DrawMatch, decide: (b: Bracket) => Bracket = (b) => recordWinner(b, match.id)) => {
    let after: Bracket | null = null;
    try {
      after = decide(bracket);
    } catch {
      // Refused: the update below reports the reason on the page.
    }
    actions.updateBracket(code, decide);
    setPickedId(null);
    setAutoBackupNote(null);
    if (!after) return;
    // A finished round is the natural moment for a backup, so take it without being asked.
    if (after.rounds[match.roundIndex].every((m) => m.status !== 'pending')) {
      const snapshot = {
        ...state,
        updatedAt: new Date().toISOString(),
        categories: {
          ...state.categories,
          [code]: { ...cat, bracket: after, winnerId: null },
        },
      };
      try {
        backup(snapshot);
        setAutoBackupNote(`${match.roundLabel} finished. A backup file was saved to this laptop's Downloads folder.`);
      } catch {
        setAutoBackupNote(`${match.roundLabel} finished. The automatic backup did not save, so press Save backup now.`);
      }
    }
  };

  // Running order: the round being judged now, then the rounds still to
  // come, then the rounds already finished.
  const order =
    current === -1
      ? Array.from({ length: roundTotal }, (_, r) => lastRound - r)
      : [
          ...Array.from({ length: roundTotal }, (_, r) => r).filter((r) => r >= current),
          ...Array.from({ length: roundTotal }, (_, r) => r).filter((r) => r < current),
        ];

  return (
    <div className="space-y-5">
      <div className="sticky top-0 z-10 border border-show-rule bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-2">
          <p className="mr-auto text-sm text-show-ink">
            <span className="code text-lg font-semibold">
              {done.decided} / {done.total}
            </span>{' '}
            matches decided
            {next && (
              <span className="text-show-charcoal">
                {' '}
                · {next.roundLabel}, {leftInRound} left in this round
              </span>
            )}
            {awaiting !== -1 && (
              <span className="text-show-charcoal">
                {' '}
                · {bracket.rounds[awaiting][0].roundLabel} finished, check the results
              </span>
            )}
            {current === -1 && awaiting === -1 && <span className="text-show-charcoal"> · all matches decided</span>}
          </p>
          <span className="text-xs text-show-charcoal">
            {backupAt ? `Last backup ${clock(backupAt)}` : 'No backup saved yet'}
          </span>
          <Button variant="quiet" onClick={() => backup()}>
            <Download className="h-4 w-4" /> Save backup
          </Button>
          {!readOnly && last && (
            <ConfirmButton
              variant="quiet"
              label="Undo last result"
              message={`Undo match ${last.matchNumber} (${last.roundLabel}), won by ${dogById(bracket, last.winnerId)?.pedigreeName ?? 'unknown'}? The paddles stay ticked so you can fix them and record it again.`}
              confirmLabel="Undo it"
              onConfirm={() => {
                setPickedId(last.id);
                setCorrectingId(null);
                actions.updateBracket(code, (b) => undoResult(b, last.id));
              }}
            />
          )}
        </div>
        <div className="h-1 bg-show-rule" aria-hidden="true">
          <div className="h-1 bg-show-red transition-all" style={{ width: `${done.total ? (done.decided / done.total) * 100 : 0}%` }} />
        </div>
      </div>

      {autoBackupNote && <Notice tone="ok">{autoBackupNote}</Notice>}

      {redrawAllowed && (
        <Panel title={`${category.short} final 8`}>
          <ol className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {bracket.rounds[finalEightRoundIndex(bracket)].map((match) => (
              <li key={match.id} className="text-sm text-show-ink">
                <span className="code mr-2 text-xs text-show-charcoal">Match {match.matchNumber}</span>
                <span className="pedigree">{named(dogById(bracket, match.slotA))}</span>
                <span className="mx-2 text-xs text-show-charcoal">v</span>
                <span className="pedigree">{named(dogById(bracket, match.slotB))}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-show-rule pt-4">
            <p className="mr-auto text-sm text-show-charcoal">
              {bracket.redraw
                ? bracket.redraw.kind === 'manual'
                  ? `The quarter-finals were set from the ball draw at ${clock(bracket.redraw.at)}. These are the quarter-finals now.`
                  : `The final 8 was drawn again at ${clock(bracket.redraw.at)}. These are the quarter-finals now.`
                : 'The final 8 is set. You can draw these 8 dogs again at random before the quarter-finals start.'}
            </p>
            <ConfirmButton
              label={bracket.redraw ? 'Draw the final 8 again' : 'Re-draw the final 8'}
              message={`This pairs the 8 remaining ${category.short} dogs again at random for the quarter-finals. Every result so far is kept. It cannot be done once a quarter-final has a result.`}
              confirmLabel="Re-draw the final 8"
              onConfirm={() => {
                setPickedId(null);
                setCorrectingId(null);
                actions.updateBracket(code, (b) => redrawFinalEight(b));
              }}
            />
          </div>
        </Panel>
      )}

      {manualAllowed && (
        <Panel title="Manual final 8 draw">
          <p className="text-sm text-show-charcoal">
            The final 8 is drawn from the ball machine, not by the tool. Enter the 4 pairings the
            balls gave, then press Confirm pairings. Every one of the 8 dogs must be used once.
            {bracket.redraw?.kind === 'manual' &&
              ` The quarter-finals now are the ball draw from ${clock(bracket.redraw.at)}.`}{' '}
            The pairings can be changed again until a quarter-final is judged.
          </p>
          <ol className="mt-4 space-y-3">
            {pairDraft.map((pair, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <span className="code w-24 shrink-0 text-xs text-show-charcoal">Pairing {i + 1}</span>
                {([0, 1] as const).map((side) => (
                  <span key={side} className="flex min-w-0 flex-1 items-center gap-2">
                    <select
                      aria-label={`Pairing ${i + 1}, dog ${side + 1}`}
                      value={pair[side]}
                      onChange={(event) => {
                        const next = pairDraft.map((p, j) => (j === i ? [p[0], p[1]] : p));
                        next[i][side] = event.target.value;
                        setPairDraft(next);
                      }}
                      className="min-w-0 flex-1 border border-show-rule bg-white px-2 py-2 text-sm text-show-ink"
                    >
                      <option value="">Pick a dog</option>
                      {eightDogs.map((dog) => (
                        <option key={dog.id} value={dog.id}>
                          {named(dog)}
                        </option>
                      ))}
                    </select>
                    {side === 0 && <span className="shrink-0 text-xs text-show-charcoal">v</span>}
                  </span>
                ))}
              </li>
            ))}
          </ol>
          {unplaced.length > 0 && (
            <p className="mt-3 text-sm text-show-charcoal">
              Still to place: {unplaced.map((dog) => named(dog)).join('; ')}.
            </p>
          )}
          {manualProblem && placedIds.length > 0 && (
            <p className="mt-3 text-sm text-show-red">{manualProblem}</p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-show-rule pt-4">
            <p className="mr-auto text-sm text-show-charcoal">
              {manualProblem === null
                ? 'All 8 dogs are placed once each. These are the quarter-finals.'
                : 'Pick the 4 pairings from the ball draw first.'}
            </p>
            <ConfirmButton
              label="Confirm pairings"
              disabled={manualProblem !== null}
              message={
                <>
                  Set the {category.short} quarter-finals to the pairings from the ball draw?
                  <ol className="mt-2 space-y-1">
                    {pairDraft.map((pair, i) => (
                      <li key={i} className="text-sm text-show-ink">
                        Match {qfMatches[i]?.matchNumber}: {named(dogById(bracket, pair[0])) ?? 'not picked'} v{' '}
                        {named(dogById(bracket, pair[1])) ?? 'not picked'}
                      </li>
                    ))}
                  </ol>
                  Every result so far is kept. It cannot be changed once a quarter-final has a result.
                </>
              }
              confirmLabel="Confirm pairings"
              onConfirm={() => {
                setPickedId(null);
                setCorrectingId(null);
                actions.updateBracket(code, (b) =>
                  setFinalEightPairings(
                    b,
                    pairDraft as [string, string][],
                  ),
                );
              }}
            />
          </div>
        </Panel>
      )}

      {toCheck && (
        <section aria-label="Round to check" className="border-2 border-show-ink bg-white">
          <div className="border-b border-show-rule px-5 py-3">
            <p className="label text-show-red">Round complete</p>
            <h3 className="mt-1 text-xl font-medium text-show-ink">
              {bracket.rounds[awaiting][0].roundLabel} is finished. Check these results.
            </h3>
            <p className="mt-1 text-sm text-show-charcoal">
              Read each winner back. Press Correct on any that is wrong.{' '}
              {lastCheck
                ? `These winners are the ${category.short} final 4. Judging stops here.`
                : `The ${afterCheckLabel.toLowerCase()} opens when you confirm.`}
            </p>
          </div>
          <ul>
            {toCheck.map((match) => {
              const won = dogById(bracket, match.winnerId);
              const lost = dogById(bracket, match.winnerId === match.slotA ? match.slotB : match.slotA);
              return (
                <li key={match.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-show-rule px-5 py-2.5">
                  <span className="code w-20 shrink-0 text-xs text-show-charcoal">Match {match.matchNumber}</span>
                  <span className="min-w-0 flex-1 text-sm text-show-charcoal">
                    <span className="pedigree text-base font-medium text-show-ink">{named(won)}</span> beat{' '}
                    <span className="pedigree">{named(lost)}</span>{' '}
                    <span className="code text-xs text-show-ink">{resultNote(match)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCorrectingId(match.id);
                      window.scrollTo({ top: 0 });
                    }}
                    className="shrink-0 text-sm text-show-charcoal underline hover:text-show-ink"
                  >
                    Correct
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-end px-5 py-4">
            <Button
              variant="primary"
              onClick={() => {
                setPickedId(null);
                actions.updateBracket(code, (b) => confirmRound(b, awaiting));
              }}
            >
              {lastCheck ? 'These are right. Confirm the final 4' : `These are right. Open the ${afterCheckLabel.toLowerCase()}`}
            </Button>
          </div>
        </section>
      )}

      {four.length === 4 && awaiting === -1 && (
        <Panel title={`${category.short} final 4`}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {four.map((dog) => (
              <li key={dog.id}>
                <DogName dog={dog} />
              </li>
            ))}
          </ul>
          {laterCategory && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-show-rule pt-4">
              <p className="mr-auto text-sm text-show-ink">
                The {category.short} final 4 is set and judging for {category.short} stops here. The running
                order moves to {laterCategory.short} now.
              </p>
              <Button variant="primary" onClick={() => openCategory(laterCategory.code)}>
                Go to {laterCategory.short}
              </Button>
            </div>
          )}
          {!readOnly && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-show-rule pt-4">
              <p className="mr-auto text-sm text-show-charcoal">
                Judging for {category.short} stops at the final 4. There is no semi-final or final.
              </p>
              <Button variant={laterCategory ? 'quiet' : 'primary'} onClick={() => goTo('results')}>
                Go to results to mark {category.short} complete
              </Button>
            </div>
          )}
        </Panel>
      )}

      {readOnly && (
        <Notice tone="ok">
          {category.short} is marked complete, so results are closed. Reopen the category on the Results step
          to change anything.
        </Notice>
      )}

      {onCard && (
        <section aria-label={correcting ? 'Result being corrected' : 'Match to judge now'}>
          <MatchCard
            // A fresh card for each match, and for each switch between judging and correcting.
            key={`${onCard.id}-${correcting ? 'correct' : 'judge'}`}
            bracket={bracket}
            match={onCard}
            judges={judges}
            readOnly={readOnly}
            initialCorrecting={correcting !== null}
            heading={correcting ? 'Correcting' : picked ? 'Judging now, picked by you' : 'Judging now'}
            onVote={(judgeIndex, dogId) => actions.updateBracket(code, (b) => setVote(b, onCard.id, judgeIndex, dogId))}
            onRecord={() => record(onCard)}
            onWalkover={(winnerId) => record(onCard, (b) => recordWalkover(b, onCard.id, winnerId))}
            onCorrect={(votes) => actions.updateBracket(code, (b) => correctResult(b, onCard.id, votes))}
            onClose={() => setCorrectingId(null)}
          />
          {picked && !correcting && (
            <button
              type="button"
              className="mt-2 text-xs text-show-charcoal underline hover:text-show-ink"
              onClick={() => setPickedId(null)}
            >
              Go back to the next match in running order
            </button>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="label mr-2">All matches</span>
        {(
          [
            ['bracket', 'Bracket'],
            ['list', 'List by round'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={cn(
              'border px-4 py-2 text-sm transition-colors',
              view === key
                ? 'border-show-ink bg-show-ink text-white'
                : 'border-show-rule bg-white text-show-charcoal hover:text-show-ink',
            )}
          >
            {label}
          </button>
        ))}
        {!readOnly && view === 'bracket' && (
          <span className="text-xs text-show-charcoal">Tap a match to judge it or to correct its result.</span>
        )}
      </div>

      {view === 'bracket' && (
        <BracketView
          bracket={bracket}
          activeId={onCard?.id ?? null}
          onPick={
            readOnly
              ? undefined
              : (match) => {
                  if (match.status === 'decided') {
                    setCorrectingId(match.id);
                  } else if (awaiting === -1) {
                    setCorrectingId(null);
                    setPickedId(match.id);
                  }
                  window.scrollTo({ top: 0 });
                }
          }
        />
      )}

      {view === 'list' && order.map((r) => {
        const round = bracket.rounds[r];
        const real = round.filter((m) => m.status !== 'bye');
        const byes = round.filter((m) => m.status === 'bye' && m.winnerId !== null);
        const decided = real.filter((m) => m.status === 'decided').length;
        const isCurrent = r === current;
        const open = openOverride[r] ?? isCurrent;
        const toJudge = real.filter((m) => m.status === 'pending');
        const finished = real.filter((m) => m.status === 'decided');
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
                {byes.length > 0 && ` · ${byes.length} ${byes.length === 1 ? 'bye' : 'byes'}`}
              </span>
            </button>
            {open && (
              <div className="border border-t-0 border-show-rule bg-white">
                {toJudge.length > 0 && (
                  <>
                    <p className="label border-b border-show-rule px-4 py-2">Still to judge</p>
                    <ul>
                      {toJudge.map((match) => (
                        <MatchRow
                          key={match.id}
                          bracket={bracket}
                          match={match}
                          active={onCard?.id === match.id}
                          readOnly={readOnly}
                          onJudge={() => {
                            if (awaiting !== -1) return;
                            setCorrectingId(null);
                            setPickedId(match.id);
                            window.scrollTo({ top: 0 });
                          }}
                          onCorrect={() => {}}
                        />
                      ))}
                    </ul>
                  </>
                )}
                {finished.length > 0 && (
                  <>
                    <p className={cn('label border-b border-show-rule px-4 py-2', toJudge.length > 0 && 'border-t')}>
                      Decided
                    </p>
                    <ul>
                      {finished.map((match) => (
                        <MatchRow
                          key={match.id}
                          bracket={bracket}
                          match={match}
                          active={onCard?.id === match.id}
                          readOnly={readOnly}
                          onJudge={() => {}}
                          onCorrect={() => {
                            setCorrectingId(match.id);
                            window.scrollTo({ top: 0 });
                          }}
                        />
                      ))}
                    </ul>
                  </>
                )}
                {byes.length > 0 && (
                  <details className={cn((toJudge.length > 0 || finished.length > 0) && 'border-t border-show-rule')}>
                    <summary className="label cursor-pointer px-4 py-2">
                      {byes.length} {byes.length === 1 ? 'dog has' : 'dogs have'} a bye, nothing to judge
                    </summary>
                    <ul className="border-t border-show-rule">
                      {byes.map((match) => (
                        <MatchRow key={match.id} bracket={bracket} match={match} active={false} readOnly onJudge={() => {}} onCorrect={() => {}} />
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
