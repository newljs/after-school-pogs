import test from 'node:test';
import assert from 'node:assert/strict';
import { cards, makeSave, allOwned } from './helpers.mjs';
import { makeRng } from '../core.mjs';
import { PUZZLES, puzzleForDay, puzzleDay } from '../puzzle/puzzles.mjs';
import { buildState, legalActions, applyAction, play, solve, sameAction, actionLabel } from '../puzzle/rules.mjs';
import { ACTIONS, legalActions as duelActions, baseScore, counterBonus, bondBonus, roundScore, validDeck, deckPool, botDeck, createDuel, playRound, recordResult, deckStars } from '../duel/rules.mjs';
import { createPackDuel, applySide, playRound as packRound, bestRoundOf, recordPackDuel } from '../packduel/rules.mjs';
import { strikeScore, clockAngle, hitAngle, gapHit, clockHit, flipsFor, createWinTable, createTimedChallenge, createHundred, playerShot, botShot, winTableResult, timedResult, hundredResult, betterTimed, STACK_SIZES } from '../stack/rules.mjs';
import { createMatch, currentShooter, judgeShot, shoot, roundOf, recordMatch, isDone } from '../twop/rules.mjs';

test('B03: every daily puzzle has exactly one winning action and matches its recorded outcome', () => {
  assert.equal(PUZZLES.length, 7);
  for (const p of PUZZLES) {
    const wins = solve(p, cards);
    assert.equal(wins.length, 1, p.title + ' unique solution');
    assert.ok(sameAction(wins[0], p.answer), p.title + ' answer');
    const res = play(p, p.answer, cards);
    assert.equal(res.frames, p.expectBeats, p.title + ' beats');
    assert.deepEqual(res.survivors, p.expectSurvivors, p.title + ' survivors');
    for (const a of legalActions(p)) {
      if (sameAction(a, p.answer)) continue;
      assert.equal(play(p, a, cards).win, false, p.title + ' wrong action must lose: ' + actionLabel(a));
    }
    // Enemy never starts with ambushes, player's cover slots start empty.
    const state = buildState(p);
    assert.ok(state.covers.every(v => v === null));
    assert.equal(state.round, 4);
    assert.equal(state.coins, 0);
    if (p.action.type === 'trap') assert.deepEqual(state.hand, [p.action.trap]);
    else assert.deepEqual(state.hand, []);
  }
  // Day mapping: Monday=1 ... Sunday=7.
  assert.equal(puzzleDay(new Date(2026, 11, 14)), 1); // Monday
  assert.equal(puzzleDay(new Date(2026, 11, 20)), 7); // Sunday
  assert.equal(puzzleForDay(1).title, '保住中线');
  assert.equal(puzzleForDay(8).title, '保住中线');
});

test('B04: handbook scoring fixtures and synergy rules', () => {
  // 首轮玉米投手进攻 59000，农夫僵尸反击 74500
  assert.equal(baseScore(cards['small-classic-01'], 'attack'), 59000);
  const fi = roundScore({ card: cards['table-02'], action: 'counter', oppAction: 'attack' });
  assert.equal(fi.base, Math.floor((50000 + 55000) / 2));
  assert.equal(fi.counter, 22000);
  assert.equal(fi.total, 74500);
  assert.equal(counterBonus('attack', 'charge'), 10000);
  assert.equal(counterBonus('defend', 'attack'), 12000);
  assert.equal(counterBonus('counter', 'defend'), -12000);
  assert.equal(counterBonus('charge', 'attack'), 0);
  // 下一轮同为僵尸但世界不同：进攻基础 60000 加 3000
  assert.equal(bondBonus(cards['z-1'], cards['table-02']), 3000);
  assert.equal(roundScore({ card: cards['z-1'], action: 'attack', oppAction: 'attack', prevCard: cards['table-02'] }).total, 63000);
  // 同世界 +5000 高于同阵营
  assert.equal(bondBonus(cards['table-07'], cards['peashooter']), 5000); // 坚果与豌豆射手同属神秘埃及
  assert.equal(bondBonus(cards['table-07'], cards['small-classic-01']), 3000); // 同植物、不同世界
  // 蓄能：floor(防御×0.6)，下轮 +25000
  assert.equal(baseScore(cards['table-07'], 'charge'), Math.floor(cards['table-07'].defense * 0.6));
  assert.equal(roundScore({ card: cards['table-07'], action: 'attack', oppAction: 'defend', chargeBonus: 1 }).charge, 25000);
  assert.deepEqual(duelActions(4), ACTIONS);
  assert.deepEqual(duelActions(5), ['attack', 'defend', 'counter']);
});

test('B04: deck budget, bot deck and deterministic five-round duel', () => {
  const allowed = deckPool({ 'table-07': 1 }, cards);
  assert.ok(allowed.includes('table-07') && allowed.includes('peashooter') && !allowed.includes('z-6'));
  assert.equal(validDeck(['table-07', 'table-07', 'peashooter', 'z-1', 'z-3'], allowed, cards).ok, false);
  // 总星 26 不能开始
  const costly = ['z-28', 'z-6', 'p-23', 'p-29', 'p-19'];
  const stars = deckStars(costly, cards);
  assert.ok(stars > 25);
  assert.equal(validDeck(costly, Object.keys(cards), cards).ok, false);
  assert.equal(validDeck(['peashooter', 'sunflower', 'table-02', 'table-07', 'small-classic-01'], allowed, cards).ok, true);
  // Bot deck is 5 distinct cards within budget, deterministic per seed.
  for (const seed of [1, 42, 999]) {
    const deck = botDeck(cards, makeRng(seed));
    assert.equal(deck.length, 5);
    assert.equal(new Set(deck).size, 5);
    assert.ok(deckStars(deck, cards) <= 25);
    assert.deepEqual(deck, botDeck(cards, makeRng(seed)));
  }
  const playerDeck = ['peashooter', 'sunflower', 'table-02', 'table-07', 'small-classic-01'];
  const a = createDuel({ playerDeck, seed: 2026, cards });
  const b = createDuel({ playerDeck, seed: 2026, cards });
  assert.deepEqual(a, b);
  assert.deepEqual(a.botRolls, b.botRolls);
  // Play with the first unused card each round; never a sixth round.
  for (let i = 0; i < 5; i++) {
    const used = new Set(a.history.map(h => h.player.cardId));
    const cardIndex = playerDeck.findIndex(id => !used.has(id));
    if (i === 4) {
      const bad = playRound(a, { cardIndex, action: 'charge' }, cards);
      assert.equal(bad.ok, false);
    }
    const res = playRound(a, { cardIndex, action: i === 0 ? 'attack' : 'defend' }, cards);
    assert.equal(res.ok, true);
    assert.ok(res.player.total >= 0 && res.bot.total >= 0);
    assert.equal(res.point, Math.sign(res.player.total - res.bot.total));
  }
  assert.equal(a.phase, 'done');
  assert.equal(a.history.length, 5);
  assert.ok([-1, 0, 1].includes(a.result));
  assert.equal(playRound(a, { cardIndex: 0, action: 'attack' }, cards).ok, false);
  // Reusing a card is refused.
  const c = createDuel({ playerDeck, seed: 7, cards });
  assert.equal(playRound(c, { cardIndex: 0, action: 'attack' }, cards).ok, true);
  assert.equal(playRound(c, { cardIndex: 0, action: 'defend' }, cards).ok, false);
  // Bot answers an attack with counter when its locked roll says so.
  const d = createDuel({ playerDeck, seed: 7, cards });
  d.botRolls[1].modeU = 0.1;
  playRound(d, { cardIndex: 0, action: 'attack' }, cards);
  const second = playRound(d, { cardIndex: 1, action: 'defend' }, cards);
  assert.equal(second.bot.action, 'counter');
  // Records: streak resets on draw/loss.
  const save = makeSave();
  recordResult(save.campus, { phase: 'done', result: 1 });
  recordResult(save.campus, { phase: 'done', result: 1 });
  assert.equal(save.campus.records.duel.streak, 2);
  recordResult(save.campus, { phase: 'done', result: 0 });
  assert.equal(save.campus.records.duel.streak, 0);
  assert.equal(save.campus.records.duel.bestStreak, 2);
  recordResult(save.campus, { phase: 'done', result: -1 });
  assert.deepEqual([save.campus.records.duel.wins, save.campus.records.duel.draws, save.campus.records.duel.losses], [2, 1, 1]);
});

test('B05: trial packs never touch the real shop or inventory', () => {
  const save = makeSave({ 'table-07': 2 }, { wallet: { shards: 9 } });
  save.pending = { slot: 3, cards: ['table-07', 'z-1', 'z-3', 'p-19', 'z-6'], opened: true, revealed: [0, 2], receipt: { 0: 2, 2: 1 } };
  save.box[3].bought = true;
  save.coins = 2;
  const before = JSON.stringify(save);
  const duel = createPackDuel({ seed: 1234, cards });
  assert.equal(duel.phase, 'choose');
  assert.equal(duel.packs.length, 2);
  assert.ok(duel.packs.every(p => p.length === 5));
  assert.equal(applySide(duel, 0), true);
  assert.equal(applySide(duel, 1), false, 'side cannot be re-picked');
  assert.deepEqual(duel.playerHand, duel.packs[0]);
  assert.deepEqual(duel.botHand, duel.packs[1]);
  const rng = makeRng(9);
  for (let i = 0; i < 5; i++) {
    const result = packRound(duel, { slot: i, action: 'attack' }, cards);
    assert.equal(result.ok, true, JSON.stringify(result));
  }
  assert.equal(duel.phase, 'done');
  assert.ok(duel.bestRound);
  assert.equal(JSON.stringify(save), before, 'save untouched by trial packs');
  // Duplicate ids inside one pack can be played twice by slot.
  const dup = createPackDuel({ seed: 1234, cards });
  applySide(dup, 0);
  dup.playerHand = ['table-07', 'table-07', 'peashooter', 'z-1', 'z-3'];
  assert.equal(packRound(dup, { slot: 0, action: 'attack' }, cards).ok, true);
  assert.equal(packRound(dup, { slot: 0, action: 'defend' }, cards).ok, false, 'same slot used');
  assert.equal(packRound(dup, { slot: 1, action: 'defend' }, cards).ok, true, 'same id other slot');
  // Determinism.
  assert.deepEqual(createPackDuel({ seed: 77, cards }), createPackDuel({ seed: 77, cards }));
  // Best round: winning round with largest margin, earliest on ties.
  const mk = (round, player, bot, point) => ({ round, player: { total: player }, bot: { total: bot }, point, margin: player - bot });
  assert.equal(bestRoundOf([mk(1, 100, 200, -1), mk(2, 300, 250, 1), mk(3, 280, 100, 1)]).round, 3);
  assert.equal(bestRoundOf([mk(1, 300, 200, 1), mk(2, 400, 300, 1)]).round, 1);
  assert.equal(bestRoundOf([mk(1, 100, 200, -1), mk(2, 180, 190, -1), mk(3, 100, 400, -1)]).round, 2);
  const rec = recordPackDuel(save.campus, { phase: 'done', result: 1 });
  assert.equal(rec.played, 1);
});

test('P04: raw strike score, gap clock math and flip grades', () => {
  const perfect = strikeScore({ x: .86, y: 0, dx: -1, dy: 0, timing: .625 });
  assert.equal(perfect.success, true);
  assert.ok(Math.abs(perfect.S - 1) < 1e-9);
  // 落点偏离与反向：无法翻面
  assert.equal(strikeScore({ x: 1.3, y: 0, dx: -1, dy: 0, timing: .625 }).success, false);
  assert.equal(strikeScore({ x: .86, y: 0, dx: 1, dy: 0, timing: .625 }).success, false);
  assert.equal(strikeScore({ x: 0.2, y: 0, dx: -1, dy: 0, timing: .625 }).success, false);
  assert.equal(strikeScore({ x: .86, y: 0, dx: -1, dy: 0, timing: .81 }).success, false);
  // 12 点 = 0°，顺时针
  assert.equal(clockAngle(12), 0);
  assert.equal(clockAngle(3), 90);
  assert.equal(clockAngle(6), 180);
  assert.equal(clockAngle(9), 270);
  assert.ok(Math.abs(hitAngle(0.86, 0) - 90) < 1e-9);
  assert.ok(Math.abs(hitAngle(0, -0.86) - 0) < 1e-9);
  assert.equal(clockHit(0.86, 0, 3), true);
  assert.equal(clockHit(0.86, 0, 6), false);
  // ±15° inclusive boundary
  const rad = 15 * Math.PI / 180;
  assert.equal(gapHit(Math.sin(rad) * .86, -Math.cos(rad) * .86, 0), true);
  const over = 15.2 * Math.PI / 180;
  assert.equal(gapHit(Math.sin(over) * .86, -Math.cos(over) * .86, 0), false);
  // Grades
  assert.equal(flipsFor({ success: true, S: 1, t: .625 }, { gap: true, remaining: 10 }), 10);
  assert.equal(flipsFor({ success: true, S: 1, t: .625 }, { gap: false, remaining: 10 }), 6);
  assert.equal(flipsFor({ success: true, S: .96, t: .5 }, { gap: false, remaining: 10 }), 5);
  assert.equal(flipsFor({ success: true, S: .96, t: .5 }, { gap: true, remaining: 10 }), 6);
  assert.equal(flipsFor({ success: true, S: .98, t: .5 }, { gap: true, remaining: 10 }), 7);
  assert.equal(flipsFor({ success: true, S: .90, t: .5 }, { gap: false, remaining: 10 }), 3);
  assert.equal(flipsFor({ success: true, S: .90, t: .5 }, { gap: true, remaining: 10 }), 4);
  assert.equal(flipsFor({ success: true, S: .80, t: .5 }, { gap: false, remaining: 10 }), 1);
  assert.equal(flipsFor({ success: true, S: .80, t: .5 }, { gap: true, remaining: 10 }), 2);
  assert.equal(flipsFor({ success: false, S: 0, t: .5 }, { gap: true, remaining: 10 }), 0);
  assert.equal(flipsFor({ success: true, S: 1, t: .626 }, { gap: true, remaining: 10 }), 10, 'tolerance .012');
  assert.equal(flipsFor({ success: true, S: 1, t: .64 }, { gap: true, remaining: 10 }), 7, 'outside tolerance uses normal grade (5+1+1 gap)');
  assert.equal(flipsFor({ success: true, S: 1, t: .64 }, { gap: false, remaining: 10 }), 6, 'outside tolerance without gap');
  assert.equal(flipsFor({ success: true, S: 1, t: .625 }, { gap: true, remaining: 2 }), 2);
});

test('P04 win table: perfect gap wipes the stack, angle 90° flips six, inventory matches', () => {
  const save = makeSave({ 'small-classic-01': 6, 'table-07': 1 });
  const { state } = createWinTable(save, cards, { 'small-classic-01': 5 }, makeRng(11));
  assert.equal(state.stack.length, 10);
  assert.deepEqual(state.stack.map((c, i) => c.owner), ['bot', 'player', 'bot', 'player', 'bot', 'player', 'bot', 'player', 'bot', 'player']);
  state.gapClock = 3; // hit at 3 o'clock
  const beforeOwned = JSON.stringify(save.owned);
  const res = playerShot(state, { x: .86, y: 0, dx: -1, dy: 0, timing: .625 }, { save, cards });
  assert.equal(res.flips, 10);
  assert.equal(res.kept, 5);
  assert.equal(Object.values(res.gained).reduce((a, b) => a + b, 0), 5);
  assert.equal(state.phase, 'done');
  assert.deepEqual(winTableResult(state), { winner: 1, taken: { player: 10, bot: 0 }, stackLeft: 0 });
  // Gains were added to inventory, never the player's own returns.
  const after = JSON.parse(JSON.stringify(save.owned));
  for (const [id, n] of Object.entries(res.gained)) assert.equal(after[id], (JSON.parse(beforeOwned)[id] ?? 0) + n);

  // Same shot but gap is 90° off: 5 + (S>=.97 ? 1 : 0) = 6
  const s2 = makeSave({ 'small-classic-01': 6 });
  const t2 = createWinTable(s2, cards, { 'small-classic-01': 5 }, makeRng(11)).state;
  t2.gapClock = 12; // 0°, hit is at 90°
  const r2 = playerShot(t2, { x: .86, y: 0, dx: -1, dy: 0, timing: .625 }, { save: s2, cards });
  assert.equal(r2.flips, 6);
  assert.equal(r2.gap, false);
  assert.equal(t2.turn, 'bot', 'computer still answers');

  // Third card = computer, first = computer, second = own: net +2
  const s3 = makeSave({ 'small-classic-01': 6 });
  const t3 = createWinTable(s3, cards, { 'small-classic-01': 5 }, makeRng(11)).state;
  t3.gapClock = 12;
  const ownedBefore = s3.owned['small-classic-01'];
  const gainedBefore = Object.entries(s3.owned).filter(([id]) => id !== 'small-classic-01').reduce((n, [, v]) => n + v, 0);
  // S ≈ .90 → 3 cards (no gap)
  const r3 = playerShot(t3, { x: .9687, y: 0, dx: -1, dy: 0, timing: .625 }, { save: s3, cards });
  assert.equal(r3.flips, 3);
  assert.equal(r3.kept, 1);
  const gainedAfter = Object.entries(s3.owned).filter(([id]) => id !== 'small-classic-01').reduce((n, [, v]) => n + v, 0);
  assert.equal(gainedAfter - gainedBefore, 2);
  assert.equal(s3.owned['small-classic-01'], ownedBefore);

  // Two cards left: even a miracle shot only flips two.
  const t4 = createWinTable(makeSave({ 'small-classic-01': 6 }), cards, { 'small-classic-01': 5 }, makeRng(1)).state;
  t4.stack = t4.stack.slice(0, 2);
  t4.gapClock = 3;
  const r4 = playerShot(t4, { x: .86, y: 0, dx: -1, dy: 0, timing: .625 }, { save: makeSave({ 'small-classic-01': 6 }), cards });
  assert.equal(r4.flips, 2);
});

test('P04 win table: turns, computer shots, bookkeeping invariant and validation', () => {
  const save = makeSave({ 'small-classic-01': 6, 'table-07': 1 });
  const { state } = createWinTable(save, cards, { 'small-classic-01': 5 }, makeRng(3));
  // Invalid picks: only 4 copies, too many, or over available.
  assert.equal(createWinTable(save, cards, { 'small-classic-01': 4 }, makeRng(3)).ok, false);
  assert.equal(createWinTable(save, cards, { 'small-classic-01': 6 }, makeRng(3)).ok, false);
  assert.equal(createWinTable(save, cards, { 'table-07': 2, 'small-classic-01': 3 }, makeRng(3)).ok, false);
  let guard = 0;
  while (state.phase === 'playing' && guard++ < 30) {
    if (state.turn === 'player') {
      playerShot(state, { x: .86, y: 0, dx: -1, dy: 0, timing: .625 }, { save, cards });
    } else {
      botShot(state, { save, cards, rng: () => 0.1 }); // gold hit → 5 cards
    }
    assert.equal(state.taken.player + state.taken.bot + state.stack.length, state.initial, 'taken + stack = initial');
  }
  assert.equal(state.phase, 'done');
  const res = winTableResult(state);
  assert.ok(res);
  assert.equal(state.taken.player + state.taken.bot + state.stack.length, state.initial, 'remaining stay with owner');
  assert.equal(res.stackLeft, state.stack.length);
  // Bot shots respect the rng bands.
  const band = u => {
    const s = createWinTable(makeSave({ 'small-classic-01': 6 }), cards, { 'small-classic-01': 5 }, makeRng(1)).state;
    // force a bot turn by giving the player a zero-flip shot
    s.gapClock = 12;
    playerShot(s, { x: 1.3, y: 0, dx: -1, dy: 0, timing: .625 }, { save: null, cards });
    assert.equal(s.turn, 'bot');
    return botShot(s, { cards, rng: () => u }).flips;
  };
  assert.equal(band(0.1), 5);
  assert.equal(band(0.4), 3);
  assert.equal(band(0.9), 0);
});

test('P04 timed (10 cards / 3 shots) and hundred-card marathon tables', () => {
  const timed = createTimedChallenge(cards, makeRng(5));
  assert.equal(timed.stack.length, 10);
  assert.equal(timed.maxShots.player, 3);
  timed.gapClock = 3;
  playerShot(timed, { x: .86, y: 0, dx: -1, dy: 0, timing: .625 }, { save: null, cards });
  assert.equal(timed.phase, 'done');
  assert.deepEqual(timedResult(timed), { flipped: 10, shots: 1, stars: 3 });
  const fake = (flipped, shots) => timedResult({ table: 'timed', phase: 'done', taken: { player: flipped }, shots: { player: shots } });
  assert.equal(fake(4, 1).stars, 1);
  assert.equal(fake(6, 2).stars, 1);
  assert.equal(fake(7, 2).stars, 2);
  assert.equal(fake(10, 3).stars, 3);
  assert.equal(fake(3, 3).stars, 0);
  assert.equal(betterTimed({ flipped: 6, shots: 2 }, { flipped: 7, shots: 3 }), true);
  assert.equal(betterTimed({ flipped: 7, shots: 3 }, { flipped: 7, shots: 2 }), true);
  assert.equal(betterTimed({ flipped: 7, shots: 2 }, { flipped: 7, shots: 2 }), false);

  assert.equal(STACK_SIZES.reduce((a, b) => a + b, 0), 100);
  const hundred = createHundred(cards, makeRng(8));
  assert.equal(hundred.stack.length, STACK_SIZES[0]);
  assert.equal(hundred.maxShots.player, 25);
  hundred.gaps = Array(25).fill(3);
  hundred.gapClock = 3;
  let guard = 0;
  while (hundred.phase === 'playing' && guard++ < 30) {
    const res = playerShot(hundred, { x: .86, y: 0, dx: -1, dy: 0, timing: .625 }, { save: null, cards, rng: makeRng(8) });
    assert.equal(res.ok, true);
  }
  assert.equal(hundred.stackIndex, STACK_SIZES.length - 1);
  assert.deepEqual(hundredResult(hundred), { flipped: 100, shots: 10, stars: 3 });
  const hFake = (flipped, shots) => hundredResult({ table: 'hundred', phase: 'done', taken: { player: flipped }, shots: { player: shots } });
  assert.equal(hFake(59, 25).stars, 0);
  assert.equal(hFake(60, 25).stars, 1);
  assert.equal(hFake(85, 22).stars, 2);
  assert.equal(hFake(100, 25).stars, 3);
});

test('P05 two-player: handoff order, scoring and the 8:8 tie-break draw', () => {
  const perfect = { x: .86, y: 0, dx: -1, dy: 0, timing: .625 };
  const good = { x: .86, y: 0, dx: -1, dy: 0, timing: .70 };
  const miss = { x: .3, y: 0, dx: -1, dy: 0, timing: .625 };
  assert.equal(judgeShot(perfect).points, 2);
  assert.equal(judgeShot(good).points, 1);
  assert.equal(judgeShot(good).perfect, false);
  assert.equal(judgeShot(miss).points, 0);
  const m = createMatch();
  assert.equal(currentShooter(m), 'A');
  assert.deepEqual(m.sequence, ['A', 'B', 'B', 'A', 'A', 'B']);
  const order = [];
  for (let i = 0; i < 6; i++) order.push(shoot(m, perfect).by);
  assert.deepEqual(order, ['A', 'B', 'B', 'A', 'A', 'B']);
  assert.equal(m.scores.A, 6);
  assert.equal(m.scores.B, 6);
  // Tie adds exactly one shot each: A then B.
  assert.equal(isDone(m), false);
  assert.equal(currentShooter(m), 'A');
  assert.equal(shoot(m, perfect).by, 'A');
  assert.equal(currentShooter(m), 'B');
  assert.equal(shoot(m, perfect).by, 'B');
  assert.equal(m.phase, 'done');
  assert.equal(m.scores.A, 8);
  assert.equal(m.scores.B, 8);
  assert.equal(m.result, 0, '8:8 is a draw');
  assert.equal(m.shots.length, 8);
  assert.equal(shoot(m, perfect).ok, false);
  // A non-tied match ends after six shots.
  const m2 = createMatch();
  shoot(m2, perfect); shoot(m2, miss); shoot(m2, good); shoot(m2, miss); shoot(m2, perfect); shoot(m2, miss);
  assert.equal(m2.phase, 'done');
  assert.equal(m2.scores.A, 4);
  assert.equal(m2.scores.B, 1);
  assert.equal(m2.result, 1);
  assert.equal(roundOf(m2), 3);
  const save = makeSave();
  const rec = recordMatch(save.campus, m2);
  assert.equal(rec.aWins, 1);
});
