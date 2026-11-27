/**
 * Turns draw state into rows for CSV and for the spreadsheet.
 *
 * Pure, like draw.ts: it only builds arrays of cells. The app and
 * scripts/make-draw-spreadsheet.mjs both hand these rows to the xlsx package,
 * so the in-app export and the fallback file always have the same structure.
 */
import {
  CATEGORIES,
  EXPECTED_TOTAL,
  SHOW_YEAR,
  RECORDS_PADDLES,
  judgedMatchCount,
  resultNote,
  judgedMatches,
  judgedProgress,
  judgedRoundLabels,
  bracketSize,
  buildBracketFromSeeds,
  byeCount,
  categoryDogs,
  dogById,
  feederMatch,
  finalFour,
  finalists,
} from './draw.ts';
import type { Bracket, DrawCategory, DrawMatch, DrawState, SeededDog } from './draw.ts';

export type Cell = string | number;

export interface Sheet {
  name: string;
  rows: Cell[][];
  /** Column widths in characters. */
  widths: number[];
}

export interface ExportOptions {
  /** Judge names in paddle order. */
  judges: readonly string[];
  /** Extra lines for the Instructions sheet, for example where the names came from. */
  notes?: readonly string[];
  generatedAt?: Date;
}

function dogLabel(dog: SeededDog | null): string {
  if (!dog) return '';
  return dog.catalogueNumber ? `${dog.catalogueNumber}. ${dog.pedigreeName}` : dog.pedigreeName;
}

function slotLabel(bracket: Bracket, match: DrawMatch, side: 'A' | 'B'): string {
  const id = side === 'A' ? match.slotA : match.slotB;
  if (id !== null) return dogLabel(dogById(bracket, id));
  if (match.status === 'bye') return 'BYE';
  // A later-round slot still waiting on an earlier match.
  const feeder = feederMatch(bracket, match, side);
  return feeder ? `Winner of match ${feeder.matchNumber}` : '';
}

function paddle(match: DrawMatch, judgeIndex: number): string {
  if (!RECORDS_PADDLES) return '';
  const vote = match.votes[judgeIndex] ?? null;
  if (vote === null) return '';
  return vote === match.slotA ? 'Red' : 'White';
}

function winnerLabel(bracket: Bracket, match: DrawMatch): string {
  if (match.status === 'bye') {
    return match.winnerId ? `${dogLabel(dogById(bracket, match.winnerId))} (bye)` : 'No dog';
  }
  return dogLabel(dogById(bracket, match.winnerId));
}

function statusLabel(match: DrawMatch): string {
  if (match.status === 'bye') return 'Bye';
  return match.status === 'decided' ? 'Decided' : 'Pending';
}

/**
 * A bracket with "Seed 1", "Seed 2" in place of names, for the paper fallback
 * before any draw has been run.
 */
function templateBracket(category: DrawCategory): Bracket {
  const seeds: SeededDog[] = Array.from({ length: category.expected }, (_, i) => ({
    id: `seed-${i + 1}`,
    pedigreeName: `Seed ${i + 1}`,
    breed: '',
    dogsNzRegistration: '',
    exhibitorName: '',
    seed: i + 1,
  }));
  return buildBracketFromSeeds(category.code, seeds, '', '');
}

function judgeHeading(judges: readonly string[], index: number): string {
  return judges[index] ? `Judge ${index + 1} paddle (${judges[index]})` : `Judge ${index + 1} paddle`;
}

function checklistSheet(state: DrawState, category: DrawCategory): Sheet {
  const cat = state.categories[category.code];
  const dogs = categoryDogs(state, category.code);
  const checked = new Set(cat.checkedIds);
  const seeds = new Map((cat.bracket?.dogs ?? []).map((d) => [d.id, d.seed]));
  const present = dogs.filter((d) => checked.has(d.id)).length;

  const rows: Cell[][] = [
    [`${category.title} check-in`],
    ['Expected (printed catalogue, 12 Nov 2026)', category.expected],
    ['Dogs listed', dogs.length],
    ['Checked in', dogs.length > 0 ? present : ''],
    [],
    ['Checked', 'Pedigree name', 'Breed', 'Dogs NZ reg', 'Exhibitor', 'Seed (draw number)'],
  ];

  if (dogs.length > 0) {
    for (const dog of dogs) {
      rows.push([
        checked.has(dog.id) ? 'Y' : '',
        dog.pedigreeName + (dog.manual ? ' (added on the night)' : ''),
        dog.breed,
        dog.dogsNzRegistration,
        dog.exhibitorName,
        seeds.get(dog.id) ?? '',
      ]);
    }
  } else {
    // No names available: one blank row per expected dog, to fill in by hand.
    for (let i = 0; i < category.expected; i++) rows.push(['', '', '', '', '', '']);
  }

  return { name: `${category.short} checklist`, rows, widths: [9, 46, 28, 16, 28, 18] };
}

function bracketSheet(state: DrawState, category: DrawCategory, judges: readonly string[]): Sheet {
  const cat = state.categories[category.code];
  const bracket = cat.bracket ?? templateBracket(category);
  const isTemplate = cat.bracket === null;

  const rows: Cell[][] = [
    [`${category.title} bracket`],
    [
      isTemplate
        ? `Blank template for ${category.expected} dogs: bracket of ${bracket.size}, ${bracket.byes} ${bracket.byes === 1 ? 'bye' : 'byes'}, ${judgedMatchCount(category.expected)} matches. Replace each seed number with the dog that drew it.`
        : `${bracket.dogCount} dogs: bracket of ${bracket.size}, ${bracket.byes} ${bracket.byes === 1 ? 'bye' : 'byes'}. Drawn ${bracket.drawnAt}. Shuffle seed ${bracket.shuffleSeed}. ${cat.locked ? 'Draw locked.' : 'Draw not locked yet.'}`,
    ],
    ['Red paddle = dog A (first listed). White paddle = dog B (second listed).'],
    [],
    [
      'Match number',
      'Round',
      'Dog A (red)',
      'Dog B (white)',
      judgeHeading(judges, 0),
      judgeHeading(judges, 1),
      judgeHeading(judges, 2),
      'Winner',
      'Status',
    ],
  ];

  for (const match of judgedMatches(bracket)) {
    rows.push([
      match.matchNumber,
      match.roundLabel,
      slotLabel(bracket, match, 'A'),
      slotLabel(bracket, match, 'B'),
      paddle(match, 0),
      paddle(match, 1),
      paddle(match, 2),
      isTemplate && match.status !== 'bye' ? '' : winnerLabel(bracket, match),
      isTemplate && match.status !== 'bye' ? '' : statusLabel(match),
    ]);
  }

  if (!isTemplate && bracket.tweaks.length > 0) {
    rows.push([], ['Changes made after the shuffle']);
    for (const tweak of bracket.tweaks) rows.push([tweak.at, tweak.detail]);
  }

  return { name: `${category.short} bracket`, rows, widths: [14, 16, 44, 44, 26, 26, 26, 44, 10] };
}

function resultsSheet(state: DrawState, judges: readonly string[]): Sheet {
  const rows: Cell[][] = [
    [`DOTY ${SHOW_YEAR} draw results`],
    ['Each category stops at its final 4. There are no semi-finals and no final.'],
    [],
    ['Category', 'Final 4', 'Matches decided', 'Marked complete'],
  ];

  for (const category of CATEGORIES) {
    const cat = state.categories[category.code];
    const bracket = cat.bracket;
    if (!bracket) {
      rows.push([category.title, '', '', '']);
      continue;
    }
    const done = judgedProgress(bracket);
    rows.push([
      category.title,
      finalFour(bracket).map(dogLabel).join('; '),
      `${done.decided} of ${done.total}`,
      cat.complete ? 'Yes' : 'No',
    ]);
  }

  rows.push([], ['Every match']);
  rows.push(resultsHeader(judges));
  rows.push(...resultsRows(state));

  return { name: 'Results', rows, widths: [22, 40, 40, 44, 26, 26, 26, 10, 40, 10, 24] };
}

function resultsHeader(judges: readonly string[]): Cell[] {
  return [
    'Category',
    'Round',
    'Match number',
    'Dog A (red)',
    'Dog B (white)',
    judgeHeading(judges, 0),
    judgeHeading(judges, 1),
    judgeHeading(judges, 2),
    'Tally',
    'Winner',
    'Status',
    'Decided at',
  ];
}

function resultsRows(state: DrawState): Cell[][] {
  const rows: Cell[][] = [];
  for (const category of CATEGORIES) {
    const bracket = state.categories[category.code].bracket;
    if (!bracket) continue;
    for (const match of judgedMatches(bracket)) {
      rows.push([
        category.title,
        match.roundLabel,
        match.matchNumber,
        slotLabel(bracket, match, 'A'),
        slotLabel(bracket, match, 'B'),
        paddle(match, 0),
        paddle(match, 1),
        paddle(match, 2),
        match.status === 'decided' ? resultNote(match) : '',
        winnerLabel(bracket, match),
        statusLabel(match),
        match.decidedAt ?? '',
      ]);
    }
  }
  return rows;
}

function instructionsSheet(state: DrawState, options: ExportOptions): Sheet {
  const generated = (options.generatedAt ?? new Date()).toISOString();
  const lines: string[] = [
    `DOTY ${SHOW_YEAR} draw`,
    `Generated ${generated}`,
    '',
    'RUNNING ORDER',
    'Puppy first, then Neuter, then Show Dog.',
    'Run one category at a time through to its final 4, then start the next category.',
    'Every category stops at its final 4. There are no semi-finals and no final.',
    '',
    'EXPECTED DOGS (printed catalogue, 12 Nov 2026)',
    ...CATEGORIES.map(
      (c) =>
        `${c.title}: ${c.expected} dogs, bracket of ${bracketSize(c.expected)}, ${byeCount(c.expected)} ${byeCount(c.expected) === 1 ? 'bye' : 'byes'}, ${judgedMatchCount(c.expected)} matches. Rounds: ${judgedRoundLabels(bracketSize(c.expected)).join(', ')}.`,
    ),
    `Total: ${EXPECTED_TOTAL} dogs across the three categories. A dog entered in two categories counts in both.`,
    '',
    'JUDGES AND PADDLES',
    ...options.judges.map((name, i) => `Judge ${i + 1}: ${name}`),
    'Each judge holds up one paddle per match. Red paddle = dog A, the first-listed dog. White paddle = dog B, the second-listed dog. Only the winner is written down.',
    'A match is decided when at least 2 of the 3 judges agree (2-1, 2-0 or 3-0). The winner moves to the next round.',
    '',
    'USING THIS FILE IF THE APP IS UNAVAILABLE',
    '1. Check-in: on each checklist sheet put Y in the Checked column for every dog present. Add missing dogs at the bottom. Count the Y rows and compare with the expected count.',
    '2. Draw: write the numbers 1 to N on slips (N = dogs checked in for that category) and draw one slip per dog. Write the number in the Seed column of the checklist.',
    '3. Bracket: on the bracket sheet replace "Seed 7" with the dog that drew 7, and so on. Rows marked BYE need no match: that dog goes straight to the next round.',
    '4. If fewer dogs are present than expected, the highest seed numbers are unused. A match against an unused seed number becomes a bye. The bracket size only changes if the number present drops to half the bracket or below, or rises above the bracket size.',
    '5. Matches: for each match write the winner. Copy the winner into the "Winner of match N" cell in the next round.',
    'Final 8: the quarter-final pairings are drawn from the ball machine, not the app. Write the 4 pairings the balls give into the Quarter-final rows before any quarter-final is judged. Every one of the 8 dogs is used once.',
    '6. Results: the final 4 are the four quarter-final winners. Judging stops there. Fill in the Results sheet.',
    '',
    'WHERE THE APP KEEPS RESULTS',
    'In the browser on the machine running the draw, under the localStorage key doty-draw-2026. Nothing is written to the database.',
    'Use Export JSON in the app often. Import JSON on another machine restores everything.',
  ];
  if (options.notes && options.notes.length > 0) {
    lines.push('', 'NOTES FOR THIS FILE', ...options.notes);
  }

  const status = CATEGORIES.map((c) => {
    const cat = state.categories[c.code];
    if (!cat.bracket) return `${c.short}: no draw run in the app yet. The bracket sheet is a blank template.`;
    const done = judgedProgress(cat.bracket);
    return `${c.short}: ${cat.bracket.dogCount} dogs drawn, ${done.decided} of ${done.total} matches decided${cat.complete ? ', complete' : ''}.`;
  });
  lines.push('', 'STATE WHEN THIS FILE WAS MADE', ...status);

  return { name: 'Instructions', rows: lines.map((line) => [line]), widths: [140] };
}

/** The eight sheets, in order. */
export function workbookSheets(state: DrawState, options: ExportOptions): Sheet[] {
  return [
    instructionsSheet(state, options),
    ...CATEGORIES.map((c) => checklistSheet(state, c)),
    ...CATEGORIES.map((c) => bracketSheet(state, c, options.judges)),
    resultsSheet(state, options.judges),
  ];
}

function csvCell(value: Cell): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One row per match across all categories, byes included. */
export function resultsCsv(state: DrawState, judges: readonly string[]): string {
  const rows = [resultsHeader(judges), ...resultsRows(state)];
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Finalists, for callers that want names only. */
export function finalistNames(bracket: Bracket): string[] {
  return finalists(bracket).map(dogLabel);
}
