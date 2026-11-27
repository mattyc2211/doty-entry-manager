/**
 * Checks the bracket logic in src/lib/draw.ts with plain node. No test runner.
 *
 *   node scripts/test-draw.mjs
 *
 * Needs Node 22.18 or newer (it imports the TypeScript file directly).
 */
import assert from 'node:assert/strict';
import * as draw from '../src/lib/draw.ts';
import * as await_catalogue from '../src/data/catalogue2026.ts';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok   ${name}`);
}

function dogs(n, prefix = 'dog') {
  return Array.from({ length: n }, (_, i) => ({
    id: `${prefix}-${String(i + 1).padStart(3, '0')}`,
    pedigreeName: `${prefix} ${i + 1}`,
    breed: 'Breed',
    dogsNzRegistration: `REG${i + 1}`,
    exhibitorName: `Exhibitor ${i + 1}`,
  }));
}

const SEED = '0123456789abcdef0123456789abcdef';

/** Plays every open match, judges voting 2-1 for the first-listed dog. */
function playAll(bracket) {
  let b = bracket;
  for (;;) {
    const open = draw.allMatches(b).find((m) => m.status === 'pending' && draw.isPlayable(m));
    if (!open) return b;
    b = draw.setVote(b, open.id, 0, open.slotA);
    b = draw.setVote(b, open.id, 1, open.slotB);
    b = draw.setVote(b, open.id, 2, open.slotA);
    b = draw.recordWinner(b, open.id);
  }
}

check('bracket sizes and byes: 48, 63, 11', () => {
  assert.equal(draw.bracketSize(48), 64);
  assert.equal(draw.byeCount(48), 16);
  assert.equal(draw.bracketSize(63), 64);
  assert.equal(draw.byeCount(63), 1);
  assert.equal(draw.bracketSize(11), 16);
  assert.equal(draw.byeCount(11), 5);
  assert.equal(draw.bracketSize(64), 64);
  assert.equal(draw.bracketSize(65), 128);
  assert.throws(() => draw.bracketSize(1));
});

check('round labels', () => {
  assert.deepEqual(draw.roundLabels(64), [
    'Round of 64', 'Round of 32', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final',
  ]);
  assert.deepEqual(draw.roundLabels(16), ['Round of 16', 'Quarter-final', 'Semi-final', 'Final']);
});

check('standard seed order', () => {
  assert.deepEqual(draw.seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  const order = draw.seedOrder(64);
  assert.equal(new Set(order).size, 64);
  for (let i = 0; i < 64; i += 2) assert.equal(order[i] + order[i + 1], 65);
});

for (const [n, size, byes] of [[63, 64, 1], [48, 64, 16], [11, 16, 5]]) {
  check(`${n} dogs: ${size} bracket, ${n - 1} matches, ${byes} byes advancing`, () => {
    const b = draw.buildBracket('puppy', dogs(n), SEED);
    assert.equal(b.size, size);
    assert.equal(b.byes, byes);
    assert.equal(b.dogs.length, n);
    assert.deepEqual(b.dogs.map((d) => d.seed), Array.from({ length: n }, (_, i) => i + 1));

    const firstRoundByes = b.rounds[0].filter((m) => m.status === 'bye');
    assert.equal(firstRoundByes.length, byes);
    // Byes go to the highest seeds, and each one is already through.
    const byeSeeds = firstRoundByes.map((m) => draw.dogById(b, m.winnerId).seed).sort((x, y) => x - y);
    assert.deepEqual(byeSeeds, Array.from({ length: byes }, (_, i) => i + 1));
    for (const m of firstRoundByes) {
      const later = b.rounds[1][Math.floor(b.rounds[0].indexOf(m) / 2)];
      assert.ok(later.slotA === m.winnerId || later.slotB === m.winnerId);
    }

    // Seed 1 meets the lowest seed that has no bye, and so on.
    for (const m of b.rounds[0].filter((x) => x.status !== 'bye')) {
      assert.equal(draw.dogById(b, m.slotA).seed + draw.dogById(b, m.slotB).seed, size + 1);
    }

    const done = playAll(b);
    assert.equal(draw.realMatches(done).length, n - 1);
    assert.equal(draw.byeMatches(done).length, byes);
    assert.deepEqual(draw.progress(done), { decided: n - 1, total: n - 1 });
    assert.equal(draw.finalFour(done).length, 4);
    assert.equal(draw.finalists(done).length, 2);
    assert.ok(draw.bracketWinner(done));
    assert.equal(draw.currentRoundIndex(done), -1);
  });
}

check('the shuffle is reproducible from its seed and differs between seeds', () => {
  const a = draw.buildBracket('neuter', dogs(11), SEED);
  const b = draw.buildBracket('neuter', dogs(11).reverse(), SEED);
  assert.deepEqual(a.dogs.map((d) => d.id), b.dogs.map((d) => d.id));
  const c = draw.buildBracket('neuter', dogs(11), 'ffffffffffffffffffffffffffffffff');
  assert.notDeepEqual(a.dogs.map((d) => d.id), c.dogs.map((d) => d.id));
  assert.match(draw.newShuffleSeed(), /^[0-9a-f]{32}$/);
  assert.notEqual(draw.newShuffleSeed(), draw.newShuffleSeed());
});

check('the shuffle is not obviously biased', () => {
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < 4000; i++) {
    counts[draw.shuffleWithSeed([0, 1, 2, 3], draw.newShuffleSeed())[0]]++;
  }
  for (const c of counts) assert.ok(c > 850 && c < 1150, `first-place counts ${counts}`);
});

check('a 2-1 paddle vote decides a match; a 1-1 split with one judge unvoted does not', () => {
  let b = draw.buildBracket('show_dog', dogs(63), SEED);
  const m = b.rounds[0].find((x) => x.status === 'pending');
  assert.equal(draw.canDecide(m), false);

  b = draw.setVote(b, m.id, 0, m.slotA);
  assert.equal(draw.canDecide(draw.findMatch(b, m.id)), false);
  b = draw.setVote(b, m.id, 1, m.slotB);
  assert.equal(draw.canDecide(draw.findMatch(b, m.id)), false, '1-1 with one judge to come');
  assert.throws(() => draw.recordWinner(b, m.id));

  b = draw.setVote(b, m.id, 2, m.slotB);
  assert.equal(draw.canDecide(draw.findMatch(b, m.id)), true, '2-1');
  b = draw.recordWinner(b, m.id);
  const decided = draw.findMatch(b, m.id);
  assert.equal(decided.status, 'decided');
  assert.equal(decided.winnerId, m.slotB);
  assert.equal(draw.tallyText(decided), '2-1');
  assert.ok(decided.decidedAt);
});

check('2-0 with one judge unvoted decides; 3-0 decides', () => {
  let b = draw.buildBracket('show_dog', dogs(63), SEED);
  const [m1, m2] = b.rounds[0].filter((x) => x.status === 'pending');
  b = draw.setVote(b, m1.id, 0, m1.slotA);
  b = draw.setVote(b, m1.id, 2, m1.slotA);
  assert.equal(draw.canDecide(draw.findMatch(b, m1.id)), true);
  for (const j of [0, 1, 2]) b = draw.setVote(b, m2.id, j, m2.slotB);
  b = draw.recordWinner(b, m2.id);
  assert.equal(draw.tallyText(draw.findMatch(b, m2.id)), '3-0');
  assert.throws(() => draw.setVote(b, m1.id, 0, 'someone-else'));
});

check('a winner advances to the next round slot', () => {
  let b = draw.buildBracket('show_dog', dogs(63), SEED);
  const index = b.rounds[0].findIndex((x) => x.status === 'pending');
  const m = b.rounds[0][index];
  b = draw.setVote(b, m.id, 0, m.slotB);
  b = draw.setVote(b, m.id, 1, m.slotB);
  b = draw.recordWinner(b, m.id);
  const next = b.rounds[1][Math.floor(index / 2)];
  assert.equal(index % 2 === 0 ? next.slotA : next.slotB, m.slotB);
});

check('a correction flows forward and clears results that depended on the old winner', () => {
  const full = playAll(draw.buildBracket('neuter', dogs(11), SEED));
  const first = full.rounds[0].find((m) => m.status === 'decided');
  const oldWinner = first.winnerId;
  const loser = first.slotA === oldWinner ? first.slotB : first.slotA;
  const depended = draw.dependentResults(full, first.id).filter(
    (m) => m.slotA === oldWinner || m.slotB === oldWinner,
  );
  assert.ok(depended.length >= 1);

  // Same winner again: nothing downstream is touched.
  const same = draw.correctResult(full, first.id, [oldWinner, oldWinner, oldWinner]);
  assert.deepEqual(draw.progress(same), draw.progress(full));

  const fixed = draw.correctResult(full, first.id, [loser, loser, oldWinner]);
  assert.equal(draw.findMatch(fixed, first.id).winnerId, loser);
  for (const m of depended) {
    const now = draw.findMatch(fixed, m.id);
    assert.equal(now.status, 'pending');
    assert.equal(now.winnerId, null);
    assert.deepEqual(now.votes, [null, null, null]);
    assert.ok(now.slotA !== oldWinner && now.slotB !== oldWinner);
  }
  assert.ok(draw.allMatches(fixed).every((m) => m.winnerId !== oldWinner));
  assert.throws(() => draw.correctResult(full, first.id, [loser, oldWinner, null]));
});

check('undo reopens the most recent result', () => {
  let b = draw.buildBracket('neuter', dogs(11), SEED);
  assert.equal(draw.lastDecidedMatch(b), null);
  const m = b.rounds[0].find((x) => x.status === 'pending');
  b = draw.setVote(b, m.id, 0, m.slotA);
  b = draw.setVote(b, m.id, 1, m.slotA);
  b = draw.recordWinner(b, m.id, new Date('2026-11-28T05:00:00Z'));
  assert.equal(draw.lastDecidedMatch(b).id, m.id);
  b = draw.undoResult(b, m.id);
  const reopened = draw.findMatch(b, m.id);
  assert.equal(reopened.status, 'pending');
  assert.equal(reopened.winnerId, null);
  assert.deepEqual(reopened.votes, [m.slotA, m.slotA, null]);
  assert.deepEqual(draw.progress(b), { decided: 0, total: 10 });
});

check('tweaks: swap, move and re-draw keep every dog in the bracket exactly once', () => {
  const b = draw.buildBracket('neuter', dogs(11), SEED);
  const ids = (x) => x.rounds[0].flatMap((m) => [m.slotA, m.slotB]).filter(Boolean).sort();

  const swapped = draw.swapSlots(b, { matchIndex: 0, side: 'A' }, { matchIndex: 1, side: 'A' });
  assert.equal(swapped.rounds[0][0].slotA, b.rounds[0][1].slotA);
  assert.equal(swapped.rounds[0][1].slotA, b.rounds[0][0].slotA);
  assert.deepEqual(ids(swapped), ids(b));
  assert.equal(swapped.tweaks.length, 1);
  assert.equal(b.tweaks.length, 0, 'the original bracket is untouched');

  // Move a dog out of a full match into the empty slot of a bye match.
  const fullIndex = b.rounds[0].findIndex((m) => m.status === 'pending');
  const byeIndex = b.rounds[0].findIndex((m) => m.status === 'bye');
  const moved = draw.moveDogToSlot(b, { matchIndex: fullIndex, side: 'B' }, { matchIndex: byeIndex, side: 'B' });
  assert.equal(moved.rounds[0][fullIndex].status, 'bye');
  assert.equal(moved.rounds[0][byeIndex].status, 'pending');
  assert.deepEqual(ids(moved), ids(b));
  assert.equal(draw.realMatches(playAll(moved)).length, 10);
  assert.throws(() => draw.moveDogToSlot(b, { matchIndex: fullIndex, side: 'A' }, { matchIndex: fullIndex, side: 'B' }));

  const pending = b.rounds[0].map((m, i) => (m.status === 'pending' ? i : -1)).filter((i) => i >= 0);
  const redrawn = draw.redrawMatchPair(b, pending[0], pending[1]);
  assert.deepEqual(ids(redrawn), ids(b));
  const pair = (m) => [m.slotA, m.slotB].sort().join('|');
  assert.notEqual(pair(redrawn.rounds[0][pending[0]]), pair(b.rounds[0][pending[0]]));

  const started = playAll(b);
  assert.throws(() => draw.swapSlots(started, { matchIndex: 0, side: 'A' }, { matchIndex: 1, side: 'A' }));
});

check('an emptied first-round match passes a walkover up the bracket', () => {
  const b = draw.buildBracket('neuter', dogs(11), SEED);
  const byes = b.rounds[0].map((m, i) => (m.status === 'bye' ? i : -1)).filter((i) => i >= 0);
  const moved = draw.moveDogToSlot(b, { matchIndex: byes[0], side: 'A' }, { matchIndex: byes[1], side: 'B' });
  assert.equal(moved.rounds[0][byes[0]].winnerId, null);
  const done = playAll(moved);
  assert.ok(draw.bracketWinner(done));
  assert.equal(draw.realMatches(done).length, 10);
});

check('roster groups dogs by category, with two-category dogs in both', () => {
  const roster = draw.rosterFromEntries([
    {
      exhibitorName: 'Pat Example',
      dogs: [
        { id: 'a', pedigreeName: 'Zed', dogsNzRegistration: '1', breed: 'Pug', events: [{ title: 'Puppy of the Year' }, { title: 'Show Dog of the Year' }] },
        { id: 'b', pedigreeName: 'Alpha', dogsNzRegistration: '2', breed: 'Pug', events: [{ title: 'Neuter of the Year' }] },
      ],
    },
  ]);
  assert.deepEqual(roster.puppy.map((d) => d.id), ['a']);
  assert.deepEqual(roster.show_dog.map((d) => d.id), ['a']);
  assert.deepEqual(roster.neuter.map((d) => d.id), ['b']);
  assert.equal(roster.puppy[0].exhibitorName, 'Pat Example');
});

check('categories are in running order with the committee counts', () => {
  assert.deepEqual(draw.CATEGORIES.map((c) => [c.code, c.expected]), [['puppy', 48], ['neuter', 11], ['show_dog', 63]]);
  assert.equal(draw.EXPECTED_TOTAL, 122);
});

/** Plays open matches until the quarter-finals hold all 8 dogs. */
function playToFinalEight(bracket) {
  let b = bracket;
  while (draw.finalEight(b).length !== 8) {
    const open = draw.allMatches(b).find((m) => m.status === 'pending' && draw.isPlayable(m));
    for (let j = 0; j < 3; j++) b = draw.setVote(b, open.id, j, open.slotA);
    b = draw.recordWinner(b, open.id);
  }
  return b;
}

const pairsOf = (round) => round.map((m) => [m.slotA, m.slotB].sort().join('|')).sort().join('/');

check('the final 8 can be drawn again: same 8 dogs, new pairings, earlier results kept', () => {
  for (const n of [48, 63]) {
    const b = playToFinalEight(draw.buildBracket('puppy', dogs(n), SEED));
    const r = draw.finalEightRoundIndex(b);
    assert.equal(draw.canRedrawFinalEight(b), true);
    const eight = draw.finalEight(b).map((d) => d.id).sort();
    const decidedBefore = draw.allMatches(b).filter((m) => m.status === 'decided').map((m) => [m.id, m.winnerId]);

    const again = draw.redrawFinalEight(b);
    assert.deepEqual(draw.finalEight(again).map((d) => d.id).sort(), eight);
    assert.notEqual(pairsOf(again.rounds[r]), pairsOf(b.rounds[r]));
    assert.deepEqual(draw.allMatches(again).filter((m) => m.status === 'decided').map((m) => [m.id, m.winnerId]), decidedBefore);
    assert.equal(again.tweaks.at(-1).kind, 'redraw-eight');
    assert.equal(pairsOf(b.rounds[r]) === pairsOf(draw.resolveBracket(b).rounds[r]), true);

    // It survives a save and load, and plays out to one winner.
    const reloaded = draw.resolveBracket(JSON.parse(JSON.stringify(again)));
    assert.equal(pairsOf(reloaded.rounds[r]), pairsOf(again.rounds[r]));
    const done = playAll(reloaded);
    assert.ok(eight.includes(draw.bracketWinner(done).id));
    assert.equal(draw.realMatches(done).length, n - 1);
  }
});

check('the final 8 cannot be drawn again too early or after a quarter-final result', () => {
  const fresh = draw.buildBracket('show_dog', dogs(63), SEED);
  assert.equal(draw.canRedrawFinalEight(fresh), false);
  assert.throws(() => draw.redrawFinalEight(fresh));

  let b = draw.redrawFinalEight(playToFinalEight(fresh));
  const r = draw.finalEightRoundIndex(b);
  const qf = b.rounds[r][0];
  for (let j = 0; j < 3; j++) b = draw.setVote(b, qf.id, j, qf.slotA);
  assert.equal(draw.canRedrawFinalEight(b), true); // paddles tapped, nothing recorded yet
  b = draw.recordWinner(b, qf.id);
  assert.equal(draw.canRedrawFinalEight(b), false);
  assert.throws(() => draw.redrawFinalEight(b));
});

check('after a final 8 re-draw, correcting an earlier result puts the new winner in the right quarter-final', () => {
  let b = draw.redrawFinalEight(playToFinalEight(draw.buildBracket('puppy', dogs(48), SEED)));
  const r = draw.finalEightRoundIndex(b);
  const earlier = b.rounds[r - 1][3];
  const oldWinner = earlier.winnerId;
  const newWinner = earlier.slotA === oldWinner ? earlier.slotB : earlier.slotA;
  const place = b.rounds[r].findIndex((m) => m.slotA === oldWinner || m.slotB === oldWinner);
  assert.equal(draw.feederMatch(b, b.rounds[r][place], b.rounds[r][place].slotA === oldWinner ? 'A' : 'B').id, earlier.id);

  b = draw.correctResult(b, earlier.id, [newWinner, newWinner, newWinner]);
  const match = b.rounds[r][place];
  assert.ok(match.slotA === newWinner || match.slotB === newWinner);
  assert.equal(draw.finalEight(b).some((d) => d.id === oldWinner), false);

  // A decided quarter-final is found as depending on the match that feeds it.
  for (let j = 0; j < 3; j++) b = draw.setVote(b, match.id, j, match.slotA);
  b = draw.recordWinner(b, match.id);
  assert.deepEqual(draw.dependentResults(b, earlier.id).map((m) => m.id), [match.id]);
});

check('the final 8 can be set by hand from the ball draw, in all three categories', () => {
  for (const [code, n] of [['puppy', 48], ['show_dog', 63], ['neuter', 11]]) {
    const b = playToFinalEight(draw.buildBracket(code, dogs(n), SEED));
    const r = draw.finalEightRoundIndex(b);
    assert.equal(draw.canSetManualFinalEight(b), true);
    const eight = draw.finalEight(b).map((d) => d.id);
    // Pairings the balls might give: last with first, and so on.
    const pairs = [
      [eight[7], eight[0]],
      [eight[6], eight[1]],
      [eight[5], eight[2]],
      [eight[4], eight[3]],
    ];
    assert.equal(draw.validateFinalEightPairings(b, pairs), null);
    const decidedBefore = draw.allMatches(b).filter((m) => m.status === 'decided').map((m) => [m.id, m.winnerId]);

    const set = draw.setFinalEightPairings(b, pairs);
    assert.deepEqual(set.rounds[r].map((m) => [m.slotA, m.slotB]), pairs);
    assert.deepEqual(draw.finalEight(set).map((d) => d.id).sort(), eight.slice().sort());
    assert.deepEqual(draw.allMatches(set).filter((m) => m.status === 'decided').map((m) => [m.id, m.winnerId]), decidedBefore);
    assert.equal(set.redraw.kind, 'manual');
    assert.deepEqual(set.redraw.pairings, pairs);
    assert.equal(set.redraw.seed, '');
    assert.equal(set.tweaks.at(-1).kind, 'manual-eight');
    assert.match(set.tweaks.at(-1).detail, /ball draw/);
    assert.equal(b.tweaks.length, 0, 'the original bracket is untouched');

    // It survives a save and load, and plays out to the final 4.
    const reloaded = draw.resolveBracket(JSON.parse(JSON.stringify(set)));
    assert.deepEqual(reloaded.rounds[r].map((m) => [m.slotA, m.slotB]), pairs);
    assert.equal(reloaded.redraw.kind, 'manual');
    const done = playAll(reloaded);
    assert.equal(draw.finalFour(done).length, 4);
    assert.ok(draw.finalFour(done).every((d) => eight.includes(d.id)));
    assert.equal(draw.realMatches(done).length, n - 1);
  }
  // Neuter is not in the random re-draw list, but the manual ball draw covers it.
  assert.deepEqual(draw.FINAL_EIGHT_REDRAW_CATEGORIES, ['puppy', 'show_dog']);
});

check('manual final 8 pairings are checked: no dog twice, none missing, none from outside the 8', () => {
  const b = playToFinalEight(draw.buildBracket('puppy', dogs(48), SEED));
  const eight = draw.finalEight(b).map((d) => d.id);
  const good = [
    [eight[0], eight[1]],
    [eight[2], eight[3]],
    [eight[4], eight[5]],
    [eight[6], eight[7]],
  ];
  assert.equal(draw.validateFinalEightPairings(b, good), null);

  const bad = (pairs) => {
    assert.notEqual(draw.validateFinalEightPairings(b, pairs), null);
    assert.throws(() => draw.setFinalEightPairings(b, pairs));
  };
  bad([[eight[0], eight[0]], [eight[2], eight[3]], [eight[4], eight[5]], [eight[6], eight[7]]]); // a dog with itself
  bad([[eight[0], eight[1]], [eight[1], eight[2]], [eight[4], eight[5]], [eight[6], eight[7]]]); // a dog twice
  bad([[eight[0], eight[1]], [eight[2], eight[3]], [eight[4], eight[5]], [eight[6], 'dog-999']]); // a dog from outside the 8
  bad([[eight[0], eight[1]], [eight[2], eight[3]], [eight[4], eight[5]], [eight[6], '']]); // a pairing not picked
  bad([[eight[0], eight[1]], [eight[2], eight[3]], [eight[4], eight[5]]]); // only three pairings
  bad([[eight[0], eight[1]], [eight[2], eight[3]], [eight[4], eight[5]], [eight[6], eight[7]], [eight[0], eight[1]]]); // five pairings

  // Too early, and after a quarter-final result, the pairings cannot be set.
  const fresh = draw.buildBracket('neuter', dogs(11), SEED);
  assert.equal(draw.canSetManualFinalEight(fresh), false);
  assert.throws(() => draw.setFinalEightPairings(fresh, good.slice(0, 4)));
  let late = playToFinalEight(fresh);
  const qf = late.rounds[draw.finalEightRoundIndex(late)][0];
  for (let j = 0; j < 3; j++) late = draw.setVote(late, qf.id, j, qf.slotA);
  late = draw.recordWinner(late, qf.id);
  assert.equal(draw.canSetManualFinalEight(late), false);
  assert.throws(() => draw.setFinalEightPairings(late, good));
});

check('the balls may agree with the tool, and a manual set can be replaced', () => {
  const b = playToFinalEight(draw.buildBracket('show_dog', dogs(63), SEED));
  const r = draw.finalEightRoundIndex(b);
  const asDrawn = b.rounds[r].map((m) => [m.slotA, m.slotB]);
  // The same pairings again are accepted, not refused as no change.
  const same = draw.setFinalEightPairings(b, asDrawn);
  assert.deepEqual(same.rounds[r].map((m) => [m.slotA, m.slotB]), asDrawn);
  assert.equal(same.redraw.kind, 'manual');

  // A manual set can be entered again, and a random re-draw can follow it.
  const eight = draw.finalEight(b).map((d) => d.id);
  const changed = draw.setFinalEightPairings(same, [
    [eight[1], eight[0]],
    [eight[2], eight[3]],
    [eight[4], eight[5]],
    [eight[6], eight[7]],
  ]);
  assert.deepEqual(changed.rounds[r].map((m) => [m.slotA, m.slotB]), [
    [eight[1], eight[0]],
    [eight[2], eight[3]],
    [eight[4], eight[5]],
    [eight[6], eight[7]],
  ]);
  assert.equal(changed.tweaks.filter((t) => t.kind === 'manual-eight').length, 2);
  const random = draw.redrawFinalEight(changed);
  assert.equal(random.redraw.kind, 'random');
  assert.ok(random.redraw.seed);
  assert.deepEqual(draw.finalEight(random).map((d) => d.id).sort(), eight.slice().sort());
  // And a manual set can follow a random re-draw.
  const manualAgain = draw.setFinalEightPairings(random, asDrawn);
  assert.equal(manualAgain.redraw.kind, 'manual');
  assert.deepEqual(manualAgain.rounds[r].map((m) => [m.slotA, m.slotB]), asDrawn);
});

check('the catalogue numbers 1 to 48, 65 to 127 and 130 to 140 once each, and lines an entry list up with the catalogue', () => {
  const cat = await_catalogue;
  const numbers = [];
  for (const [code, first, count] of [['puppy', 1, 48], ['show_dog', 65, 63], ['neuter', 130, 11]]) {
    assert.equal(cat.catalogueNumber(code, 'not-a-registration'), null);
    const regs = cat.CATALOGUE_REGISTRATIONS[code];
    assert.equal(regs.length, count);
    for (const reg of regs) numbers.push(cat.catalogueNumber(code, reg));
  }
  // Every catalogue number is used once, and 49 to 64 and 128 to 129 are not used.
  const expectedNumbers = [...Array(48).keys()].map((i) => i + 1)
    .concat([...Array(63).keys()].map((i) => i + 65))
    .concat([...Array(11).keys()].map((i) => i + 130));
  assert.deepEqual(numbers.sort((a, b) => a - b), expectedNumbers);
  assert.equal(cat.catalogueNumber('puppy', '04483-2025'), 1);
  assert.equal(cat.catalogueNumber('puppy', '03908-2025'), 48);
  // PANDORRAS HELL OF A WINTER is printed as 18 in the catalogue, a misprint:
  // it is number 45, and the first 18 is the correct 18.
  assert.equal(cat.catalogueNumber('puppy', '02572-2026'), 45);
  assert.equal(cat.catalogueNumber('puppy', '03246-2026'), 18);
  assert.equal(cat.catalogueNumber('show_dog', '00925-2020'), 65);
  assert.equal(cat.catalogueNumber('show_dog', 'No:00925-2020'), 65); // as typed into the entry form
  assert.equal(cat.catalogueNumber('show_dog', '05518-2024'), 126);
  assert.equal(cat.catalogueNumber('show_dog', 'BA18059201'), 127);
  assert.equal(cat.catalogueNumber('neuter', '02381-2020'), 130);
  assert.equal(cat.catalogueNumber('neuter', '04047-2018'), 140);
  // The same dog has a different number in each category.
  assert.equal(cat.catalogueNumber('puppy', '05107-2025'), 8);
  assert.equal(cat.catalogueNumber('show_dog', '05107-2025'), 69);

  const d = (id, pedigreeName, reg) => ({ id, pedigreeName, breed: 'B', dogsNzRegistration: reg, exhibitorName: 'E' });
  const { dogs: lined, report } = cat.applyCatalogue({
    puppy: [d('p1', 'Real Puppy', '04483-2025'), d('t1', 'Ch Daisy Duck', '4321-2025')],
    show_dog: [
      d('s2', 'Joyau', '07278-2020'),
      d('s3', 'Joyau again', '07278-2020'),
      d('s1', 'Mossrose', 'No:00925-2020'),
      d('t2', 'Test', '0123456789'),
      d('x1', 'Not On The Sheet', '99999-2026'),
    ],
    neuter: [],
  });
  assert.deepEqual(lined.puppy.map((x) => [x.id, x.catalogueNumber]), [['p1', 1], ['late-puppy-33', 33]]);
  assert.deepEqual(lined.show_dog.map((x) => [x.id, x.catalogueNumber]), [['s1', 65], ['s2', 84], ['x1', undefined]]);
  assert.deepEqual(report.leftOut.map((x) => x.reason).sort(), ['entered twice', 'test entry', 'test entry']);
  assert.deepEqual(report.added.map((x) => x.pedigreeName), ['CHESTERHOPE THE CHERRY ON TOP']);
  assert.deepEqual(report.unnumbered.map((x) => x.pedigreeName), ['Not On The Sheet']);
  // Lining up a list that is already lined up changes nothing.
  assert.deepEqual(cat.applyCatalogue(lined).dogs, lined);
});

check('a walkover sends the other dog through with no paddles, and can be undone or corrected', () => {
  let b = draw.buildBracket('neuter', dogs(8), SEED);
  const m = b.rounds[0][0];
  b = draw.recordWalkover(b, m.id, m.slotB);
  const done = draw.findMatch(b, m.id);
  assert.equal(done.status, 'decided');
  assert.equal(done.winnerId, m.slotB);
  assert.equal(done.walkover, true);
  assert.equal(draw.tallyText(done), 'w/o');
  assert.equal(b.rounds[1][0].slotA, m.slotB);
  assert.throws(() => draw.recordWalkover(b, m.id, m.slotA)); // already decided
  assert.throws(() => draw.recordWalkover(draw.buildBracket('neuter', dogs(8), SEED), m.id, 'someone-else'));

  const undone = draw.undoResult(b, m.id);
  assert.equal(draw.findMatch(undone, m.id).walkover, undefined);
  assert.equal(draw.findMatch(undone, m.id).status, 'pending');

  const corrected = draw.correctResult(b, m.id, [m.slotA, m.slotA, m.slotB]);
  assert.equal(draw.findMatch(corrected, m.id).walkover, undefined);
  assert.equal(draw.findMatch(corrected, m.id).winnerId, m.slotA);
  assert.equal(draw.tallyText(draw.findMatch(corrected, m.id)), '2-1');

  assert.ok(draw.bracketWinner(playAll(b)));
});

check('a finished round waits to be checked, and a changed winner asks again', () => {
  let b = draw.buildBracket('neuter', dogs(8), SEED);
  assert.equal(draw.roundAwaitingCheck(b), -1);
  for (const m of b.rounds[0]) {
    assert.equal(draw.roundAwaitingCheck(b), -1);
    b = draw.recordWalkover(b, m.id, m.slotA);
  }
  assert.equal(draw.roundAwaitingCheck(b), 0);
  assert.throws(() => draw.confirmRound(b, 1));
  b = draw.confirmRound(b, 0);
  assert.equal(draw.roundAwaitingCheck(b), -1);

  // Same winner after a correction: still checked. A different winner: check again.
  const m = b.rounds[0][0];
  const same = draw.correctResult(b, m.id, [m.slotA, m.slotA, m.slotB]);
  assert.equal(draw.roundAwaitingCheck(same), -1);
  const changed = draw.correctResult(b, m.id, [m.slotB, m.slotB, m.slotA]);
  assert.equal(draw.roundAwaitingCheck(changed), 0);

  // The final is never held for a check.
  const done = playAll(b);
  let r = draw.roundAwaitingCheck(done);
  let all = done;
  while (r !== -1) {
    all = draw.confirmRound(all, r);
    r = draw.roundAwaitingCheck(all);
  }
  assert.ok(draw.bracketWinner(all));
  assert.equal(all.checkedRounds[String(all.rounds.length - 1)], undefined);
});

check('the knockout stops at the final 4: no semi-final or final is judged', () => {
  for (const [code, n] of [['puppy', 48], ['show_dog', 63], ['neuter', 11]]) {
    let b = draw.buildBracket(code, dogs(n), SEED);
    assert.equal(draw.judgedRoundCount(b), b.rounds.length - 2);
    assert.equal(draw.judgedProgress(b).total, n - 4);
    assert.equal(draw.judgedMatchCount(n), n - 4);
    assert.ok(!draw.judgedRoundLabels(b.size).includes('Semi-final'));
    assert.equal(draw.judgedRoundLabels(b.size).at(-1), 'Quarter-final');
    // Play only the judged matches, confirming each round.
    for (;;) {
      const r = draw.roundAwaitingCheck(b);
      if (r !== -1) { b = draw.confirmRound(b, r); continue; }
      const open = draw.judgedMatches(b).find((m) => m.status === 'pending' && draw.isPlayable(m));
      if (!open) break;
      assert.equal(draw.drawFinished(b), false);
      b = draw.recordWalkover(b, open.id, open.slotA);
    }
    assert.equal(draw.judgingRoundIndex(b), -1);
    assert.equal(draw.drawFinished(b), true);
    assert.equal(draw.finalFour(b).length, 4);
    assert.equal(new Set(draw.finalFour(b).map((d) => d.id)).size, 4);
    assert.deepEqual(draw.judgedProgress(b), { decided: n - 4, total: n - 4 });
    assert.equal(draw.bracketWinner(b), null);
    assert.ok(b.rounds.slice(-2).flat().every((m) => m.status === 'pending'));
  }
});

console.log(`\n${passed} checks passed.`);
