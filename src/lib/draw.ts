/**
 * Bracket logic for the DOTY knockout draw.
 *
 * This file is pure: no React, no Supabase, no localStorage, no imports. That
 * keeps it testable with plain node (see scripts/test-draw.mjs) and lets the
 * spreadsheet script reuse it outside the app.
 *
 * Every function that changes a bracket returns a new bracket and leaves the
 * one it was given untouched.
 */

export type CategoryCode = 'puppy' | 'neuter' | 'show_dog';

export interface DrawCategory {
  code: CategoryCode;
  /** The show event title in the database. */
  title: string;
  short: string;
  /** Count from the printed catalogue, 12 Nov 2026. The check-in target. */
  expected: number;
}

/**
 * Running order on the night: Puppy first, then Neuter, then Show Dog. Each
 * category runs through to its final 4 before the next category starts.
 * Winners are announced at the completion of Dog judging.
 */
export const CATEGORIES: readonly DrawCategory[] = [
  { code: 'puppy', title: 'Puppy of the Year', short: 'Puppy', expected: 48 },
  { code: 'neuter', title: 'Neuter of the Year', short: 'Neuter', expected: 11 },
  { code: 'show_dog', title: 'Show Dog of the Year', short: 'Show Dog', expected: 63 },
];

export const CATEGORY_CODES: readonly CategoryCode[] = CATEGORIES.map((c) => c.code);

export const EXPECTED_TOTAL = CATEGORIES.reduce((n, c) => n + c.expected, 0);

export const SHOW_YEAR = 2026;

export const JUDGE_COUNT = 3;

export function categoryInfo(code: CategoryCode): DrawCategory {
  const found = CATEGORIES.find((c) => c.code === code);
  if (!found) throw new Error(`Unknown category: ${code}`);
  return found;
}

export interface DrawDog {
  id: string;
  pedigreeName: string;
  breed: string;
  dogsNzRegistration: string;
  exhibitorName: string;
  /** True for a dog typed in on the night because it was missing from entries. */
  manual?: boolean;
  /** Entrant number in the printed catalogue, when the dog is on the committee's sheet. */
  catalogueNumber?: number;
}

export interface SeededDog extends DrawDog {
  /** 1..n from the shuffle. Stays with the dog even if a tweak moves it. */
  seed: number;
}

export type MatchStatus = 'pending' | 'bye' | 'decided';

export type SlotSide = 'A' | 'B';

export interface DrawMatch {
  id: string;
  category: CategoryCode;
  roundIndex: number;
  roundLabel: string;
  /** Runs 1..(size - 1) across the whole bracket, in running order. */
  matchNumber: number;
  /** First-listed dog. A judge picks this dog with the red paddle. */
  slotA: string | null;
  /** Second-listed dog. A judge picks this dog with the white paddle. */
  slotB: string | null;
  status: MatchStatus;
  /** One entry per judge: the id of the dog that judge picked, or null. */
  votes: (string | null)[];
  winnerId: string | null;
  decidedAt: string | null;
  /** True when the match was not judged because the other dog was absent. */
  walkover?: boolean;
}

export interface DrawTweak {
  at: string;
  kind: 'swap' | 'move' | 'redraw-pair' | 'redraw-eight' | 'manual-eight';
  detail: string;
}

export interface Bracket {
  category: CategoryCode;
  size: number;
  byes: number;
  dogCount: number;
  /** Hex string that reproduces the shuffle. See shuffleWithSeed. */
  shuffleSeed: string;
  drawnAt: string;
  dogs: SeededDog[];
  /** rounds[0] is the first round. The last round holds the final. */
  rounds: DrawMatch[][];
  /** Manual changes made after the shuffle and before the lock, plus any final 8 re-draw. */
  tweaks: DrawTweak[];
  /**
   * Set when the final 8 pairings were changed after the draw: drawn again at
   * random, or set by hand from the ball draw. `order` lists the matches of
   * the round before, in the order their winners now fill the quarter-final
   * places: order[0] v order[1], order[2] v order[3], and so on.
   */
  redraw?: FinalEightRedraw;
  /**
   * Rounds whose results the organiser has checked, keyed by round index. The
   * value is the round's winners at the time, so a later correction that
   * changes a winner asks for the check again.
   */
  checkedRounds?: Record<string, string>;
}

export interface FinalEightRedraw {
  roundIndex: number;
  order: number[];
  /** The shuffle seed for a random re-draw. Empty when set by hand from the balls. */
  seed: string;
  at: string;
  /** How the pairings were set. Old saves have no kind; they were random. */
  kind?: 'random' | 'manual';
  /** The pairings as entered, dog ids in match order. Only for a manual set. */
  pairings?: [string, string][];
}

/** The categories whose final 8 may be drawn again: Puppy and Show Dog. */
export const FINAL_EIGHT_REDRAW_CATEGORIES: readonly CategoryCode[] = ['puppy', 'show_dog'];

export interface CategoryState {
  checkedIds: string[];
  manualDogs: DrawDog[];
  checkInConfirmed: boolean;
  bracket: Bracket | null;
  locked: boolean;
  lockedAt: string | null;
  complete: boolean;
  completedAt: string | null;
  winnerId: string | null;
}

export interface DrawRoster {
  fetchedAt: string;
  dogs: Record<CategoryCode, DrawDog[]>;
}

export interface DrawState {
  version: 1;
  showYear: number;
  updatedAt: string;
  /** Last entry list seen, kept so check-in still works if the venue wifi drops. */
  roster: DrawRoster | null;
  categories: Record<CategoryCode, CategoryState>;
}

export function emptyCategoryState(): CategoryState {
  return {
    checkedIds: [],
    manualDogs: [],
    checkInConfirmed: false,
    bracket: null,
    locked: false,
    lockedAt: null,
    complete: false,
    completedAt: null,
    winnerId: null,
  };
}

export function emptyDrawState(now: Date = new Date()): DrawState {
  return {
    version: 1,
    showYear: SHOW_YEAR,
    updatedAt: now.toISOString(),
    roster: null,
    categories: {
      puppy: emptyCategoryState(),
      neuter: emptyCategoryState(),
      show_dog: emptyCategoryState(),
    },
  };
}

// ---------------------------------------------------------------------------
// Sizes and labels
// ---------------------------------------------------------------------------

/** Next power of two at or above n. 48 -> 64, 63 -> 64, 11 -> 16. */
export function bracketSize(n: number): number {
  if (!Number.isInteger(n) || n < 2) {
    throw new Error('A bracket needs at least 2 dogs.');
  }
  let size = 2;
  while (size < n) size *= 2;
  return size;
}

/** Empty places in the bracket. Each one gives a top seed a free pass. */
export function byeCount(n: number): number {
  return bracketSize(n) - n;
}

/** Real matches in a full knockout of n dogs: always n - 1. */
export function matchCount(n: number): number {
  return n - 1;
}

export function roundCount(size: number): number {
  return Math.round(Math.log2(size));
}

export function roundLabel(size: number, roundIndex: number): string {
  const dogsInRound = size / 2 ** roundIndex;
  if (dogsInRound === 2) return 'Final';
  if (dogsInRound === 4) return 'Semi-final';
  if (dogsInRound === 8) return 'Quarter-final';
  return `Round of ${dogsInRound}`;
}

export function roundLabels(size: number): string[] {
  return Array.from({ length: roundCount(size) }, (_, r) => roundLabel(size, r));
}

/**
 * Standard seeded bracket order. For 8 this is [1, 8, 4, 5, 2, 7, 3, 6]:
 * pairs are (1 v 8), (4 v 5), (2 v 7), (3 v 6), and seeds 1 and 2 can only
 * meet in the final.
 */
export function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const next = order.length * 2;
    order = order.flatMap((seed) => [seed, next + 1 - seed]);
  }
  return size === 1 ? [1] : order;
}

// ---------------------------------------------------------------------------
// Shuffle
// ---------------------------------------------------------------------------

/** 128 bits from crypto.getRandomValues, as 32 hex characters. */
export function newShuffleSeed(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** sfc32, seeded from the four 32-bit words of the hex seed. */
function seededUint32(seedHex: string): () => number {
  if (!/^[0-9a-f]{32}$/i.test(seedHex)) {
    throw new Error('A shuffle seed is 32 hex characters.');
  }
  let a = parseInt(seedHex.slice(0, 8), 16) | 0;
  let b = parseInt(seedHex.slice(8, 16), 16) | 0;
  let c = parseInt(seedHex.slice(16, 24), 16) | 0;
  let d = parseInt(seedHex.slice(24, 32), 16) | 0;
  const next = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 16; i++) next();
  return next;
}

/**
 * Fisher-Yates shuffle. The randomness comes from crypto.getRandomValues (via
 * newShuffleSeed); the seed is expanded by a small generator so that anyone
 * holding the seed and the same starting list can reproduce the order.
 */
export function shuffleWithSeed<T>(items: readonly T[], seedHex: string): T[] {
  const next = seededUint32(seedHex);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    // Rejection sampling keeps every position equally likely.
    const range = i + 1;
    const limit = Math.floor(0x100000000 / range) * range;
    let roll = next();
    while (roll >= limit) roll = next();
    const j = roll % range;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Building a bracket
// ---------------------------------------------------------------------------

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function emptyVotes(): (string | null)[] {
  return Array.from({ length: JUDGE_COUNT }, () => null);
}

function clearResult(match: DrawMatch): void {
  match.status = 'pending';
  match.votes = emptyVotes();
  match.winnerId = null;
  match.decidedAt = null;
  delete match.walkover;
}

function isSettled(match: DrawMatch): boolean {
  return match.status === 'bye' || match.status === 'decided';
}

/**
 * Places already-seeded dogs into a bracket: seed 1 v the lowest seed, 2 v the
 * next lowest, and so on. Where the opposing seed number is above the number
 * of dogs, the slot is empty and the higher seed has a bye.
 */
export function buildBracketFromSeeds(
  category: CategoryCode,
  dogs: readonly SeededDog[],
  shuffleSeed: string,
  drawnAt: string,
): Bracket {
  const n = dogs.length;
  const size = bracketSize(n);
  const bySeed = new Map(dogs.map((dog) => [dog.seed, dog.id]));
  const order = seedOrder(size);
  const rounds: DrawMatch[][] = [];
  let matchNumber = 1;

  for (let r = 0; r < roundCount(size); r++) {
    const matchesInRound = size / 2 ** (r + 1);
    const round: DrawMatch[] = [];
    for (let i = 0; i < matchesInRound; i++) {
      round.push({
        id: `${category}-r${r + 1}-m${i + 1}`,
        category,
        roundIndex: r,
        roundLabel: roundLabel(size, r),
        matchNumber: matchNumber++,
        slotA: r === 0 ? (bySeed.get(order[2 * i]) ?? null) : null,
        slotB: r === 0 ? (bySeed.get(order[2 * i + 1]) ?? null) : null,
        status: 'pending',
        votes: emptyVotes(),
        winnerId: null,
        decidedAt: null,
      });
    }
    rounds.push(round);
  }

  return resolveBracket({
    category,
    size,
    byes: size - n,
    dogCount: n,
    shuffleSeed,
    drawnAt,
    dogs: dogs.map((dog) => ({ ...dog })),
    rounds,
    tweaks: [],
  });
}

/**
 * Runs the draw. Dogs are sorted by id first so the starting list is the same
 * whatever order they were ticked in, then shuffled with the seed. The first
 * dog out of the shuffle is seed 1.
 */
export function buildBracket(
  category: CategoryCode,
  dogs: readonly DrawDog[],
  shuffleSeed: string = newShuffleSeed(),
  now: Date = new Date(),
): Bracket {
  if (new Set(dogs.map((d) => d.id)).size !== dogs.length) {
    throw new Error('The same dog is in the list twice.');
  }
  const sorted = dogs.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shuffled = shuffleWithSeed(sorted, shuffleSeed);
  const seeded = shuffled.map((dog, i) => ({ ...dog, seed: i + 1 }));
  return buildBracketFromSeeds(category, seeded, shuffleSeed, now.toISOString());
}

/**
 * Brings every match in line with the matches that feed it. This is the one
 * place winners advance, byes are worked out, and stale results are cleared.
 *
 * A later-round match takes its dogs from the winners of the two matches
 * before it. If either dog changes, that match's votes and result are cleared,
 * which is how a correction flows forward.
 */
export function resolveBracket(input: Bracket): Bracket {
  const bracket = clone(input);

  for (let r = 0; r < bracket.rounds.length; r++) {
    const round = bracket.rounds[r];
    for (let i = 0; i < round.length; i++) {
      const match = round[i];
      let slotsFinal = true;

      if (r > 0) {
        const feederA = bracket.rounds[r - 1][feederIndex(bracket, r, i, 'A')];
        const feederB = bracket.rounds[r - 1][feederIndex(bracket, r, i, 'B')];
        const a = isSettled(feederA) ? feederA.winnerId : null;
        const b = isSettled(feederB) ? feederB.winnerId : null;
        slotsFinal = isSettled(feederA) && isSettled(feederB);
        if (match.slotA !== a || match.slotB !== b) {
          match.slotA = a;
          match.slotB = b;
          clearResult(match);
        }
      }

      const present = [match.slotA, match.slotB].filter((id): id is string => id !== null);

      if (!slotsFinal) {
        if (match.status !== 'pending') clearResult(match);
      } else if (present.length === 2) {
        if (match.status === 'bye') clearResult(match);
        if (match.status === 'decided' && !present.includes(match.winnerId ?? '')) {
          clearResult(match);
        }
      } else {
        // One dog: it advances without a match. No dogs: nothing advances.
        match.status = 'bye';
        match.votes = emptyVotes();
        match.winnerId = present[0] ?? null;
        match.decidedAt = null;
      }
    }
  }

  return bracket;
}

// ---------------------------------------------------------------------------
// Looking things up
// ---------------------------------------------------------------------------

/**
 * Which match of the round before fills one side of a match. Normally match i
 * takes the winners of matches 2i and 2i + 1. A final 8 re-draw replaces that
 * for the quarter-final round only.
 */
export function feederIndex(bracket: Bracket, roundIndex: number, matchIndex: number, side: SlotSide): number {
  const place = 2 * matchIndex + (side === 'A' ? 0 : 1);
  const redraw = bracket.redraw;
  return redraw && redraw.roundIndex === roundIndex ? redraw.order[place] : place;
}

/** The match that feeds one side of a later-round match, or null in the first round. */
export function feederMatch(bracket: Bracket, match: DrawMatch, side: SlotSide): DrawMatch | null {
  if (match.roundIndex === 0) return null;
  const matchIndex = bracket.rounds[match.roundIndex].indexOf(match);
  return bracket.rounds[match.roundIndex - 1][feederIndex(bracket, match.roundIndex, matchIndex, side)] ?? null;
}

export function allMatches(bracket: Bracket): DrawMatch[] {
  return bracket.rounds.flat();
}

export function findMatch(bracket: Bracket, matchId: string): DrawMatch {
  const match = allMatches(bracket).find((m) => m.id === matchId);
  if (!match) throw new Error(`No such match: ${matchId}`);
  return match;
}

export function dogById(bracket: Bracket, id: string | null): SeededDog | null {
  if (id === null) return null;
  return bracket.dogs.find((dog) => dog.id === id) ?? null;
}

/** Matches that are actually contested. Byes are left out. */
export function realMatches(bracket: Bracket): DrawMatch[] {
  return allMatches(bracket).filter((m) => m.status !== 'bye');
}

export function byeMatches(bracket: Bracket): DrawMatch[] {
  return allMatches(bracket).filter((m) => m.status === 'bye' && m.winnerId !== null);
}

export function progress(bracket: Bracket): { decided: number; total: number } {
  const real = realMatches(bracket);
  return { decided: real.filter((m) => m.status === 'decided').length, total: real.length };
}

/** The earliest round that still has a match to decide, or -1 when all done. */
export function currentRoundIndex(bracket: Bracket): number {
  return bracket.rounds.findIndex((round) => round.some((m) => m.status === 'pending'));
}

// ---------------------------------------------------------------------------
// Paddle votes and results
// ---------------------------------------------------------------------------

export interface VoteTally {
  /** Red paddles: votes for the first-listed dog. */
  a: number;
  /** White paddles: votes for the second-listed dog. */
  b: number;
  cast: number;
  majorityWinnerId: string | null;
}

export function tallyVotes(
  slotA: string | null,
  slotB: string | null,
  votes: readonly (string | null)[],
): VoteTally {
  const a = slotA === null ? 0 : votes.filter((v) => v === slotA).length;
  const b = slotB === null ? 0 : votes.filter((v) => v === slotB).length;
  const needed = Math.floor(JUDGE_COUNT / 2) + 1;
  const majorityWinnerId = a >= needed ? slotA : b >= needed ? slotB : null;
  return { a, b, cast: a + b, majorityWinnerId };
}

export function voteTally(match: DrawMatch): VoteTally {
  return tallyVotes(match.slotA, match.slotB, match.votes);
}

/** "2-1", winner's count first when there is a winner, otherwise red-white. */
export function tallyText(match: DrawMatch): string {
  if (match.walkover) return 'w/o';
  const { a, b } = voteTally(match);
  if (match.winnerId !== null && match.winnerId === match.slotB) return `${b}-${a}`;
  return `${a}-${b}`;
}

/**
 * Whether each judge's paddle is entered. In 2026 it is not: the organiser
 * ticks the winning dog and the paddles are left out of every screen and
 * export. A ticked winner is stored as all three votes for that dog, so the
 * 2-of-3 rule and the rest of the bracket logic are unchanged.
 */
export const RECORDS_PADDLES = false;

/** What to print beside a decided match: the tally when paddles are kept, "w/o" for a walkover. */
export function resultNote(match: DrawMatch): string {
  if (match.walkover) return 'w/o';
  return RECORDS_PADDLES ? tallyText(match) : '';
}

/** Both dogs are known and it is not a bye. */
export function isPlayable(match: DrawMatch): boolean {
  return match.status !== 'bye' && match.slotA !== null && match.slotB !== null;
}

/** At least 2 of the 3 judges agree. A 1-1 split with one judge to come does not count. */
export function canDecide(match: DrawMatch): boolean {
  return match.status === 'pending' && isPlayable(match) && voteTally(match).majorityWinnerId !== null;
}

/** Records one judge's paddle on a match that is still open. Pass null to clear it. */
export function setVote(
  bracket: Bracket,
  matchId: string,
  judgeIndex: number,
  dogId: string | null,
): Bracket {
  const next = clone(bracket);
  const match = findMatch(next, matchId);
  if (match.status !== 'pending' || !isPlayable(match)) {
    throw new Error('Paddles can only be recorded on an open match with both dogs known.');
  }
  if (judgeIndex < 0 || judgeIndex >= JUDGE_COUNT) throw new Error('No such judge.');
  if (dogId !== null && dogId !== match.slotA && dogId !== match.slotB) {
    throw new Error('That dog is not in this match.');
  }
  match.votes[judgeIndex] = dogId;
  return next;
}

/** Decides an open match from its paddles and advances the winner. */
export function recordWinner(bracket: Bracket, matchId: string, now: Date = new Date()): Bracket {
  const next = clone(bracket);
  const match = findMatch(next, matchId);
  if (!canDecide(match)) {
    throw new Error('A match needs a majority of the judges before it can be decided.');
  }
  match.winnerId = voteTally(match).majorityWinnerId;
  match.status = 'decided';
  match.decidedAt = now.toISOString();
  return resolveBracket(next);
}

/**
 * Sends a dog through without judging because the other dog is absent. No
 * paddles are recorded and the result shows as a walkover.
 */
export function recordWalkover(
  bracket: Bracket,
  matchId: string,
  winnerId: string,
  now: Date = new Date(),
): Bracket {
  const next = clone(bracket);
  const match = findMatch(next, matchId);
  if (match.status !== 'pending' || !isPlayable(match)) {
    throw new Error('A walkover can only be given on an open match with both dogs known.');
  }
  if (winnerId !== match.slotA && winnerId !== match.slotB) throw new Error('That dog is not in this match.');
  match.votes = emptyVotes();
  match.winnerId = winnerId;
  match.status = 'decided';
  match.decidedAt = now.toISOString();
  match.walkover = true;
  return resolveBracket(next);
}

/**
 * Replaces the paddles on a match that was already decided. If the winner
 * changes, every later result that depended on the old winner is cleared.
 * If the winner stays the same, later results are kept.
 */
export function correctResult(
  bracket: Bracket,
  matchId: string,
  votes: readonly (string | null)[],
  now: Date = new Date(),
): Bracket {
  const next = clone(bracket);
  const match = findMatch(next, matchId);
  if (match.status !== 'decided') throw new Error('Only a decided match can be corrected.');
  if (votes.length !== JUDGE_COUNT) throw new Error('One paddle per judge.');
  const winner = tallyVotes(match.slotA, match.slotB, votes).majorityWinnerId;
  if (winner === null) {
    throw new Error('A match needs a majority of the judges before it can be decided.');
  }
  match.votes = votes.slice();
  match.winnerId = winner;
  match.decidedAt = now.toISOString();
  delete match.walkover;
  return resolveBracket(next);
}

/** Reopens a decided match. Its paddles are kept; later results that depended on it are cleared. */
export function undoResult(bracket: Bracket, matchId: string): Bracket {
  const next = clone(bracket);
  const match = findMatch(next, matchId);
  if (match.status !== 'decided') throw new Error('Only a decided match can be undone.');
  match.status = 'pending';
  match.winnerId = null;
  match.decidedAt = null;
  delete match.walkover;
  return resolveBracket(next);
}

/** The most recently decided match, or null if nothing has been decided. */
export function lastDecidedMatch(bracket: Bracket): DrawMatch | null {
  const decided = allMatches(bracket).filter((m) => m.status === 'decided');
  if (decided.length === 0) return null;
  return decided.reduce((latest, m) => {
    if ((m.decidedAt ?? '') > (latest.decidedAt ?? '')) return m;
    if (m.decidedAt === latest.decidedAt && m.matchNumber > latest.matchNumber) return m;
    return latest;
  });
}

/** Decided matches that would be cleared if this match's winner changed. */
export function dependentResults(bracket: Bracket, matchId: string): DrawMatch[] {
  const match = findMatch(bracket, matchId);
  const out: DrawMatch[] = [];
  let index = bracket.rounds[match.roundIndex].indexOf(match);
  for (let r = match.roundIndex + 1; r < bracket.rounds.length; r++) {
    const place = bracket.redraw?.roundIndex === r ? bracket.redraw.order.indexOf(index) : index;
    index = Math.floor(place / 2);
    const later = bracket.rounds[r][index];
    if (later.status === 'decided') out.push(later);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tweaks before the draw is locked
// ---------------------------------------------------------------------------

export interface SlotRef {
  /** Index into the first round, 0-based. */
  matchIndex: number;
  side: SlotSide;
}

function readSlot(match: DrawMatch, side: SlotSide): string | null {
  return side === 'A' ? match.slotA : match.slotB;
}

function writeSlot(match: DrawMatch, side: SlotSide, id: string | null): void {
  if (side === 'A') match.slotA = id;
  else match.slotB = id;
}

function describeDog(bracket: Bracket, id: string | null): string {
  const dog = dogById(bracket, id);
  return dog ? `${dog.pedigreeName} (seed ${dog.seed})` : 'empty slot';
}

function withFirstRoundChange(
  bracket: Bracket,
  tweak: Omit<DrawTweak, 'at'>,
  now: Date,
  change: (firstRound: DrawMatch[]) => void,
): Bracket {
  const next = clone(bracket);
  if (allMatches(next).some((m) => m.status === 'decided')) {
    throw new Error('The bracket cannot be rearranged once results are recorded.');
  }
  change(next.rounds[0]);
  for (const match of allMatches(next)) clearResult(match);
  next.tweaks.push({ ...tweak, at: now.toISOString() });
  return resolveBracket(next);
}

/**
 * Exchanges the contents of two first-round slots. With a dog in each it is a
 * swap; with one slot empty it moves the dog into the empty slot.
 */
export function swapSlots(bracket: Bracket, from: SlotRef, to: SlotRef, now: Date = new Date()): Bracket {
  const first = bracket.rounds[0];
  const a = readSlot(first[from.matchIndex], from.side);
  const b = readSlot(first[to.matchIndex], to.side);
  if (a === null && b === null) throw new Error('Both slots are empty.');
  if (from.matchIndex === to.matchIndex && from.side === to.side) {
    throw new Error('Pick two different slots.');
  }
  const kind = a !== null && b !== null ? 'swap' : 'move';
  const detail =
    kind === 'swap'
      ? `Swapped ${describeDog(bracket, a)} with ${describeDog(bracket, b)}`
      : `Moved ${describeDog(bracket, a ?? b)} to match ${first[(a === null ? from : to).matchIndex].matchNumber}`;
  return withFirstRoundChange(bracket, { kind, detail }, now, (round) => {
    writeSlot(round[from.matchIndex], from.side, b);
    writeSlot(round[to.matchIndex], to.side, a);
  });
}

/** Moves a dog into an empty first-round slot. */
export function moveDogToSlot(bracket: Bracket, from: SlotRef, to: SlotRef, now: Date = new Date()): Bracket {
  const first = bracket.rounds[0];
  if (readSlot(first[from.matchIndex], from.side) === null) throw new Error('There is no dog in that slot.');
  if (readSlot(first[to.matchIndex], to.side) !== null) throw new Error('That slot already has a dog. Use a swap.');
  return swapSlots(bracket, from, to, now);
}

function pairingKey(match: DrawMatch): string {
  return [match.slotA ?? '', match.slotB ?? ''].sort().join('|');
}

/**
 * Re-draws one first-round match by pooling its dogs with the dogs of another
 * first-round match and dealing them back out at random. Empty slots stay
 * where they were. Tries again until the pairing actually changes.
 */
export function redrawMatchPair(
  bracket: Bracket,
  matchIndexA: number,
  matchIndexB: number,
  now: Date = new Date(),
  seeds?: readonly string[],
): Bracket {
  if (matchIndexA === matchIndexB) throw new Error('Pick two different matches.');
  const first = bracket.rounds[0];
  const refs: SlotRef[] = [];
  for (const matchIndex of [matchIndexA, matchIndexB]) {
    for (const side of ['A', 'B'] as const) {
      if (readSlot(first[matchIndex], side) !== null) refs.push({ matchIndex, side });
    }
  }
  const pool = refs.map((ref) => readSlot(first[ref.matchIndex], ref.side) as string);
  const before = pairingKey(first[matchIndexA]);

  let dealt = pool;
  let usedSeed = '';
  for (let attempt = 0; attempt < 50; attempt++) {
    usedSeed = seeds?.[attempt] ?? newShuffleSeed();
    dealt = shuffleWithSeed(pool, usedSeed);
    const trial = clone(first[matchIndexA]);
    refs.forEach((ref, i) => {
      if (ref.matchIndex === matchIndexA) writeSlot(trial, ref.side, dealt[i]);
    });
    if (pairingKey(trial) !== before) break;
  }

  const detail = `Re-drew matches ${first[matchIndexA].matchNumber} and ${first[matchIndexB].matchNumber} (seed ${usedSeed})`;
  return withFirstRoundChange(bracket, { kind: 'redraw-pair', detail }, now, (round) => {
    refs.forEach((ref, i) => writeSlot(round[ref.matchIndex], ref.side, dealt[i]));
  });
}

// ---------------------------------------------------------------------------
// Drawing the final 8 again
// ---------------------------------------------------------------------------

/** The quarter-final round, or -1 for a bracket too small to have one fed by an earlier round. */
export function finalEightRoundIndex(bracket: Bracket): number {
  const r = bracket.rounds.length - 3;
  return r >= 1 ? r : -1;
}

/** The 8 dogs in the quarter-finals, or an empty list until all 8 places are filled. */
export function finalEight(bracket: Bracket): SeededDog[] {
  const r = finalEightRoundIndex(bracket);
  if (r === -1) return [];
  const dogs = slotDogs(bracket, bracket.rounds[r]);
  return dogs.length === 8 ? dogs : [];
}

/**
 * The final 8 can be drawn again once all 8 dogs are known and before any
 * quarter-final has a recorded result.
 */
export function canRedrawFinalEight(bracket: Bracket): boolean {
  const r = finalEightRoundIndex(bracket);
  if (r === -1) return false;
  return bracket.rounds[r].every((m) => m.slotA !== null && m.slotB !== null && m.status === 'pending');
}

function quarterFinalPairings(round: readonly DrawMatch[]): string {
  return round.map(pairingKey).sort().join('/');
}

/**
 * Pairs the 8 remaining dogs again at random for the quarter-finals. Every
 * result before the quarter-finals is kept. Paddles already tapped on a
 * quarter-final are cleared. Tries again until the pairings actually change.
 */
export function redrawFinalEight(bracket: Bracket, now: Date = new Date(), seeds?: readonly string[]): Bracket {
  if (!canRedrawFinalEight(bracket)) {
    throw new Error(
      'The final 8 can only be drawn again when all 8 dogs are known and no quarter-final has a result.',
    );
  }
  const r = finalEightRoundIndex(bracket);
  const before = quarterFinalPairings(bracket.rounds[r]);
  const places = Array.from({ length: bracket.rounds[r - 1].length }, (_, i) => i);

  let next = bracket;
  let usedSeed = '';
  for (let attempt = 0; attempt < 50; attempt++) {
    usedSeed = seeds?.[attempt] ?? newShuffleSeed();
    const trial = clone(bracket);
    trial.redraw = { roundIndex: r, order: shuffleWithSeed(places, usedSeed), seed: usedSeed, at: now.toISOString(), kind: 'random' };
    for (const match of trial.rounds[r]) clearResult(match);
    next = resolveBracket(trial);
    if (quarterFinalPairings(next.rounds[r]) !== before) break;
  }

  const pairs = next.rounds[r]
    .map((m) => `${dogById(next, m.slotA)?.pedigreeName} v ${dogById(next, m.slotB)?.pedigreeName}`)
    .join('; ');
  next.tweaks.push({
    at: now.toISOString(),
    kind: 'redraw-eight',
    detail: `Final 8 drawn again (seed ${usedSeed}): ${pairs}`,
  });
  return next;
}

// ---------------------------------------------------------------------------
// Setting the final 8 by hand, from the ball draw
// ---------------------------------------------------------------------------

/**
 * The final 8 pairings can be set by hand under the same gate as the random
 * re-draw: once all 8 dogs are known and before any quarter-final has a
 * recorded result. All three categories qualify, Neuter included.
 */
export function canSetManualFinalEight(bracket: Bracket): boolean {
  return canRedrawFinalEight(bracket);
}

/**
 * Checks 4 pairings against the 8 dogs in the quarter-finals. Returns the
 * reason they cannot be used, or null when they are exactly those 8 dogs,
 * each used once. A set that matches the pairings already on screen is fine:
 * the balls are allowed to agree with the tool.
 */
export function validateFinalEightPairings(
  bracket: Bracket,
  pairings: readonly (readonly string[])[],
): string | null {
  const r = finalEightRoundIndex(bracket);
  if (r === -1) return 'This bracket has no quarter-final round.';
  if (!canRedrawFinalEight(bracket)) {
    return 'The final 8 pairings can only be set when all 8 dogs are known and no quarter-final has a result.';
  }
  if (pairings.length !== 4) return 'Four pairings are needed.';
  const picked: string[] = [];
  for (const pair of pairings) {
    if (pair.length !== 2) return 'Each pairing needs two dogs.';
    if (pair[0] === '' || pair[1] === '') return 'Every pairing needs two dogs picked.';
    if (pair[0] === pair[1]) return 'A dog cannot be paired with itself.';
    picked.push(pair[0], pair[1]);
  }
  if (new Set(picked).size !== 8) return 'Each of the 8 dogs must be used once, and no dog twice.';
  const eight = new Set(finalEight(bracket).map((d) => d.id));
  if (!picked.every((id) => eight.has(id))) {
    return 'The pairings must use exactly the 8 dogs in the final 8.';
  }
  return null;
}

/**
 * Builds the quarter-finals from 4 pairings entered by hand, from the ball
 * draw. Each pairing names two dogs; the first pairing is the first
 * quarter-final, and so on. Every result before the quarter-finals is kept.
 * Paddles already tapped on a quarter-final are cleared. The pairings can be
 * entered again while the gate still holds.
 */
export function setFinalEightPairings(
  bracket: Bracket,
  pairings: readonly (readonly string[])[],
  now: Date = new Date(),
): Bracket {
  const problem = validateFinalEightPairings(bracket, pairings);
  if (problem) throw new Error(problem);
  const r = finalEightRoundIndex(bracket);
  // Each final 8 dog won one match in the round before. The pairings are
  // stored as those feeder matches, which is the same shape the random
  // re-draw uses, so corrections to an earlier result still land in the
  // right quarter-final.
  const feederOf = (dogId: string): number => {
    const i = bracket.rounds[r - 1].findIndex((m) => m.winnerId === dogId);
    if (i === -1) throw new Error('That dog did not reach the final 8.');
    return i;
  };
  const order = pairings.flatMap(([a, b]) => [feederOf(a), feederOf(b)]);
  const next = clone(bracket);
  next.redraw = {
    roundIndex: r,
    order,
    seed: '',
    at: now.toISOString(),
    kind: 'manual',
    pairings: pairings.map(([a, b]) => [a, b] as [string, string]),
  };
  for (const match of next.rounds[r]) clearResult(match);
  const resolved = resolveBracket(next);
  const pairs = resolved.rounds[r]
    .map((m) => `${dogById(resolved, m.slotA)?.pedigreeName} v ${dogById(resolved, m.slotB)?.pedigreeName}`)
    .join('; ');
  resolved.tweaks.push({
    at: now.toISOString(),
    kind: 'manual-eight',
    detail: `Final 8 set from the ball draw: ${pairs}`,
  });
  return resolved;
}

// ---------------------------------------------------------------------------
// Placings, all derived from the bracket
// ---------------------------------------------------------------------------

function slotDogs(bracket: Bracket, round: DrawMatch[] | undefined): SeededDog[] {
  if (!round) return [];
  return round
    .flatMap((m) => [m.slotA, m.slotB])
    .map((id) => dogById(bracket, id))
    .filter((dog): dog is SeededDog => dog !== null);
}

/** The dogs in the semi-finals so far. Four of them means the final 4 is set. */
// ---------------------------------------------------------------------------
// Where the knockout stops
// ---------------------------------------------------------------------------

/**
 * The 2026 knockout stops at the final 4 in every category. There are no
 * semi-finals and no final. The bracket is still built whole, so the four
 * places it fills in the semi-final round are the final 4, and the last two
 * rounds are never judged or shown.
 */
export const STOPS_AT_FINAL_FOUR = true;

/** How many rounds are judged: all of them, less the semi-final and final. */
export function judgedRoundCount(bracket: Bracket): number {
  return STOPS_AT_FINAL_FOUR ? Math.max(0, bracket.rounds.length - 2) : bracket.rounds.length;
}

export function judgedRounds(bracket: Bracket): DrawMatch[][] {
  return bracket.rounds.slice(0, judgedRoundCount(bracket));
}

/** Every match in a judged round, byes included. */
export function judgedMatches(bracket: Bracket): DrawMatch[] {
  return judgedRounds(bracket).flat();
}

export function judgedProgress(bracket: Bracket): { decided: number; total: number } {
  const real = judgedMatches(bracket).filter((m) => m.status !== 'bye');
  return { decided: real.filter((m) => m.status === 'decided').length, total: real.length };
}

/** The earliest judged round that still has a match to decide, or -1 when all done. */
export function judgingRoundIndex(bracket: Bracket): number {
  return judgedRounds(bracket).findIndex((round) => round.some((m) => m.status === 'pending'));
}

/** Matches to judge for n dogs, which is n - 4 when the knockout stops at the final 4. */
export function judgedMatchCount(n: number): number {
  return STOPS_AT_FINAL_FOUR ? Math.max(0, matchCount(n) - 3) : matchCount(n);
}

export function judgedRoundLabels(size: number): string[] {
  const labels = roundLabels(size);
  return STOPS_AT_FINAL_FOUR ? labels.slice(0, Math.max(0, labels.length - 2)) : labels;
}

/** True when the last judged round is finished and its results have been checked. */
export function drawFinished(bracket: Bracket): boolean {
  if (!STOPS_AT_FINAL_FOUR) return bracketWinner(bracket) !== null;
  return finalFourReached(bracket) && roundAwaitingCheck(bracket) === -1;
}

// ---------------------------------------------------------------------------
// Round check: a finished round is read back before the next one opens
// ---------------------------------------------------------------------------

function roundSignature(bracket: Bracket, roundIndex: number): string {
  return bracket.rounds[roundIndex].map((m) => m.winnerId ?? '').join('|');
}

/**
 * The earliest finished round whose results have not been checked, or -1.
 * Only judged rounds are held, so the last check confirms the final 4.
 */
export function roundAwaitingCheck(bracket: Bracket): number {
  const last = STOPS_AT_FINAL_FOUR ? judgedRoundCount(bracket) : bracket.rounds.length - 1;
  for (let r = 0; r < last; r++) {
    const judged = bracket.rounds[r].filter((m) => m.status !== 'bye');
    if (judged.length === 0 || judged.some((m) => m.status === 'pending')) continue;
    if (bracket.checkedRounds?.[r] === roundSignature(bracket, r)) continue;
    return r;
  }
  return -1;
}

/** Marks a finished round as checked, which opens the next round for judging. */
export function confirmRound(bracket: Bracket, roundIndex: number): Bracket {
  if (roundAwaitingCheck(bracket) !== roundIndex) throw new Error('That round is not waiting to be checked.');
  const next = clone(bracket);
  next.checkedRounds = { ...(next.checkedRounds ?? {}), [roundIndex]: roundSignature(next, roundIndex) };
  return next;
}

export function semiFinalists(bracket: Bracket): SeededDog[] {
  return slotDogs(bracket, bracket.rounds[bracket.rounds.length - 2]);
}

/** The final 4, or an empty list until all four places are filled. */
export function finalFour(bracket: Bracket): SeededDog[] {
  const dogs = semiFinalists(bracket);
  return dogs.length === 4 ? dogs : [];
}

export function finalFourReached(bracket: Bracket): boolean {
  return finalFour(bracket).length === 4;
}

/** The dogs in the final so far. */
export function finalists(bracket: Bracket): SeededDog[] {
  return slotDogs(bracket, bracket.rounds[bracket.rounds.length - 1]);
}

export function finalMatch(bracket: Bracket): DrawMatch {
  return bracket.rounds[bracket.rounds.length - 1][0];
}

export function bracketWinner(bracket: Bracket): SeededDog | null {
  const final = finalMatch(bracket);
  return isSettled(final) ? dogById(bracket, final.winnerId) : null;
}

export function runnerUp(bracket: Bracket): SeededDog | null {
  const final = finalMatch(bracket);
  if (final.status !== 'decided') return null;
  return dogById(bracket, final.winnerId === final.slotA ? final.slotB : final.slotA);
}

// ---------------------------------------------------------------------------
// Entry list to check-in roster
// ---------------------------------------------------------------------------

/** The part of an admin entry the draw needs. Matches AdminEntry in admin.ts. */
export interface RosterSourceEntry {
  exhibitorName: string;
  dogs: {
    id: string;
    pedigreeName: string;
    dogsNzRegistration: string;
    breed: string;
    events: { title: string }[];
  }[];
}

function categoryForTitle(title: string): CategoryCode | null {
  const t = title.trim().toLowerCase();
  const exact = CATEGORIES.find((c) => c.title.toLowerCase() === t);
  if (exact) return exact.code;
  if (t.includes('puppy')) return 'puppy';
  if (t.includes('neuter')) return 'neuter';
  if (t.includes('show dog')) return 'show_dog';
  return null;
}

/**
 * Groups entered dogs by category. A dog entered in two categories appears in
 * both lists with the same id, which is correct.
 */
export function rosterFromEntries(entries: readonly RosterSourceEntry[]): Record<CategoryCode, DrawDog[]> {
  const roster: Record<CategoryCode, DrawDog[]> = { puppy: [], neuter: [], show_dog: [] };
  for (const entry of entries) {
    for (const dog of entry.dogs) {
      const codes = new Set(
        dog.events.map((e) => categoryForTitle(e.title)).filter((c): c is CategoryCode => c !== null),
      );
      for (const code of codes) {
        roster[code].push({
          id: dog.id,
          pedigreeName: dog.pedigreeName,
          breed: dog.breed,
          dogsNzRegistration: dog.dogsNzRegistration,
          exhibitorName: entry.exhibitorName,
        });
      }
    }
  }
  for (const code of CATEGORY_CODES) {
    roster[code].sort((a, b) => a.pedigreeName.localeCompare(b.pedigreeName));
  }
  return roster;
}

/** Entered dogs plus manually added dogs for one category. */
export function categoryDogs(state: DrawState, code: CategoryCode): DrawDog[] {
  return [...(state.roster?.dogs[code] ?? []), ...state.categories[code].manualDogs];
}

/** The dogs ticked as present for one category. */
export function checkedInDogs(state: DrawState, code: CategoryCode): DrawDog[] {
  const checked = new Set(state.categories[code].checkedIds);
  return categoryDogs(state, code).filter((dog) => checked.has(dog.id));
}
