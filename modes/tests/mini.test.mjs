import test from 'node:test';
import assert from 'node:assert/strict';
import { cards, pool } from './helpers.mjs';
import { makeRng } from '../core.mjs';
import { createMemory, beginMemory, flipCard, closeMismatch, tick, memoryResult, betterMemory, LIMIT_MS, CARD_COUNT, PAIRS } from '../mini/memory.mjs';
import { createQuiz, answerQuestion, quizResult, betterQuiz, currentQuestion, FAST_MS, LIMIT_MS as QUIZ_LIMIT } from '../mini/guess.mjs';
import { START, TARGETS, simulateShot, targetPoints, aimFromDrag, createSling, fire, distanceFor, FIELD } from '../mini/slingshot.mjs';
import { PINS, createBowling, roll, resolveRoll, rackScore } from '../mini/bowling.mjs';
import { createReaction, startRound, judgeRound, judgeVersus, validMedian, rerollRound, ROUNDS } from '../mini/reaction.mjs';
import { createFakeTest, answerFake, fakeResult, betterFake, starSet, wrongStars, wrongNumber, ANSWER_MS } from '../mini/fakecard.mjs';

test('M01 翻翻乐: 8 pairs, 8 moves minimum, mismatch lock and 90s deadline', () => {
  const state = createMemory(cards, makeRng(5));
  assert.equal(state.deck.length, CARD_COUNT);
  const ids = new Set(state.deck.map(c => c.cardId));
  assert.equal(ids.size, PAIRS);
  assert.equal(state.phase, 'preview');
  assert.equal(flipCard(state, 0, 500).ok, false, 'cannot flip during preview');
  assert.equal(beginMemory(state, 1000), true);
  // Same card twice never costs a move.
  const first = flipCard(state, 0, 1100);
  assert.equal(first.first, true);
  assert.equal(flipCard(state, 0, 1200).ok, false);
  assert.equal(state.moves, 0);
  assert.equal(closeMismatch(state), false);
  // A mismatch locks the board until closed.
  const other = state.deck.findIndex((c, i) => i !== 0 && c.pair !== state.deck[0].pair);
  const mis = flipCard(state, other, 1300);
  assert.equal(mis.match, false);
  assert.equal(state.moves, 1);
  assert.equal(flipCard(state, 1, 1350).ok, false, 'third card blocked while two are up');
  assert.equal(closeMismatch(state), true);
  assert.deepEqual(state.up, []);

  // Perfect memory clears in exactly 8 moves.
  const perfect = createMemory(cards, makeRng(9));
  beginMemory(perfect, 0);
  const byPair = new Map();
  perfect.deck.forEach((c, i) => { if (!byPair.has(c.pair)) byPair.set(c.pair, []); byPair.get(c.pair).push(i); });
  let t = 10;
  for (const [a, b] of byPair.values()) {
    assert.equal(flipCard(perfect, a, t).ok, true); t += 10;
    const res = flipCard(perfect, b, t); t += 10;
    assert.equal(res.match, true);
  }
  assert.equal(perfect.phase, 'done');
  assert.equal(perfect.moves, 8);
  assert.equal(memoryResult(perfect).win, true);
  assert.ok(memoryResult(perfect).ms > 0);

  // Deadline: 90s ends the game without a win.
  const slow = createMemory(cards, makeRng(2));
  beginMemory(slow, 0);
  assert.equal(tick(slow, LIMIT_MS - 1), 'playing');
  assert.equal(tick(slow, LIMIT_MS), 'done');
  assert.equal(slow.timeout, true);
  assert.equal(memoryResult(slow).win, false);

  // Clicking the last pair before the deadline counts even if the clock ticks later.
  const edge = createMemory(cards, makeRng(3));
  beginMemory(edge, 0);
  edge.matched.fill(true);
  const pair = edge.deck.findIndex((c) => c.pair === 0);
  const mate = edge.deck.findIndex((c, i) => i !== pair && c.pair === 0);
  edge.matched[pair] = edge.matched[mate] = false;
  flipCard(edge, pair, LIMIT_MS - 1);
  const done = flipCard(edge, mate, LIMIT_MS - 1);
  assert.equal(done.done, true);
  assert.equal(tick(edge, LIMIT_MS + 5000), 'done');
  assert.equal(edge.timeout, false);
  assert.equal(memoryResult(edge).win, true);

  assert.equal(betterMemory({ win: true, moves: 10, ms: 30000 }, { win: true, moves: 9, ms: 50000 }), true);
  assert.equal(betterMemory({ win: true, moves: 9, ms: 30000 }, { win: true, moves: 9, ms: 25000 }), true);
  assert.equal(betterMemory({ win: true, moves: 9, ms: 30000 }, { win: false, moves: 8, ms: 1000 }), false);
});

test('M02 猜卡王: 10 questions, fast 10 / hint 6 / timeout 0, distractors are unique names', () => {
  const quiz = createQuiz(cards, makeRng(3));
  assert.equal(quiz.questions.length, 10);
  const targets = quiz.questions.map(q => q.targetId);
  assert.equal(new Set(targets).size, 10);
  for (const q of quiz.questions) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(q.options.includes(q.targetId));
    assert.equal(q.options[q.answerIndex], q.targetId);
    const names = new Set(q.options.map(id => cards[id].name));
    assert.equal(names.size, 4, 'four different Chinese names');
    // Three distractors, all different from the target.
    assert.equal(q.options.filter(id => id !== q.targetId).length, 3);
    assert.equal(q.mode, q.number % 2 === 1 ? 'silhouette' : 'zoom');
  }
  // All fast: 100 points.
  const fast = createQuiz(cards, makeRng(3));
  for (const q of [...fast.questions]) assert.equal(answerQuestion(fast, q.answerIndex, FAST_MS - 1).points, 10);
  assert.equal(fast.score, 100);
  assert.equal(quizResult(fast).correct, 10);
  // Exactly 4s counts as after the hint.
  const slow = createQuiz(cards, makeRng(3));
  for (const q of [...slow.questions]) assert.equal(answerQuestion(slow, q.answerIndex, FAST_MS).points, 6);
  assert.equal(slow.score, 60);
  // 8s is a timeout; wrong answers score nothing.
  const timed = createQuiz(cards, makeRng(3));
  assert.equal(answerQuestion(timed, 0, QUIZ_LIMIT).timedOut, true);
  assert.equal(timed.score, 0);
  assert.equal(answerQuestion(timed, 0, 1000).points <= 10, true);
  const wrong = createQuiz(cards, makeRng(3));
  const wq = currentQuestion(wrong);
  const wrongIndex = (wq.answerIndex + 1) % 4;
  assert.equal(answerQuestion(wrong, wrongIndex, 500).points, 0);
  assert.equal(wrong.correct, 0);
  assert.equal(wrong.phase, 'playing');
  assert.equal(betterQuiz({ correct: 6, ms: 30000 }, { correct: 7, ms: 50000 }), true);
  assert.equal(betterQuiz({ correct: 7, ms: 30000 }, { correct: 7, ms: 28000 }), true);
  assert.equal(betterQuiz(null, { correct: 1, ms: 1 }), true);
});

test('M03 圆卡弹射: 360x480 physics, drag clamp, boundary stop and ring scores', () => {
  assert.equal(Math.round(distanceFor(87) * 100) / 100, 302.76);
  const shot = simulateShot(0, 87);
  assert.ok(Math.abs(shot.y - 117.24) < 1e-9);
  const dist = Math.hypot(shot.x - TARGETS[0].x, shot.y - TARGETS[0].y);
  assert.ok(Math.abs(dist - 2.76) < 1e-9);
  assert.equal(targetPoints(dist), 10);
  // Ring boundaries inclusive.
  assert.equal(targetPoints(12), 10);
  assert.equal(targetPoints(12.01), 5);
  assert.equal(targetPoints(30), 5);
  assert.equal(targetPoints(30.01), 2);
  assert.equal(targetPoints(54), 2);
  assert.equal(targetPoints(54.01), 0);
  // Drag: pulling straight down launches straight up; angle clamps to ±35°, distance to 100.
  const down = aimFromDrag(0, 60);
  assert.equal(down.angle, 0);
  assert.equal(down.d, 60);
  const right = aimFromDrag(80, 10);
  assert.ok(right.angle < 0 && Math.abs(right.angle) <= 35);
  assert.equal(aimFromDrag(500, 0).angle, -35);
  assert.equal(aimFromDrag(-500, 0).angle, 35);
  assert.equal(aimFromDrag(0, 500).d, 100);
  assert.equal(aimFromDrag(0, 4).cancel, true);
  // Walls stop the card inset by its radius (no bounce).
  const up = simulateShot(0, 100);
  assert.equal(up.y, 20);
  assert.ok(up.y >= FIELD.radius);
  const wall = simulateShot(35, 100);
  assert.ok(Math.abs(wall.x - (FIELD.w - FIELD.radius)) < 1e-9);
  assert.ok(wall.travel < distanceFor(100));
  // Five shots per game.
  const state = createSling();
  for (let i = 0; i < 5; i++) {
    const angle = Math.atan2(TARGETS[i].x - START.x, -(TARGETS[i].y - START.y)) * 180 / Math.PI;
    const d = Math.sqrt(Math.hypot(TARGETS[i].x - START.x, TARGETS[i].y - START.y) / 0.04);
    const res = fire(state, Math.max(-35, Math.min(35, angle)), d);
    assert.equal(res.ok, true);
  }
  assert.equal(state.phase, 'done');
  assert.equal(state.total, 50, 'all five bullseyes = 50');
  assert.equal(fire(state, 0, 50).ok, false);
});

test('M04 圆卡保龄球: direct hits, one chain row, strike bonus and three racks', () => {
  const all = Array(PINS.length).fill(true);
  const res = resolveRoll(0, 95, all);
  assert.deepEqual(res.direct, [0, 1, 2, 4], 'straight shot hits 1,2,3,5 directly');
  assert.deepEqual(res.chained.sort(), [3, 5], 'chains knock 4 and 6');
  const state = createBowling();
  const first = roll(state, 0, 95);
  assert.equal(first.newPins, 6);
  assert.equal(first.bonus, 2);
  assert.equal(first.shotScore, 8);
  assert.equal(first.rackDone, true);
  assert.equal(state.rack, 1);
  assert.equal(state.total, 8);
  // Two more strikes give the 24-point maximum.
  roll(state, 0, 95);
  roll(state, 0, 95);
  assert.equal(state.phase, 'done');
  assert.equal(state.total, 24);
  assert.equal(roll(state, 0, 95).ok, false);

  // Two weak shots end the rack with nothing; downed pins are respected on the second shot.
  const miss = createBowling();
  const weak = roll(miss, 0, 30);
  assert.equal(weak.newPins, 0);
  assert.equal(miss.rack, 0);
  const out = roll(miss, 0, 30);
  assert.equal(out.rackDone, true);
  assert.equal(miss.rack, 1);
  assert.equal(rackScore(miss.racks[0]), 0);
  const standing = [false, true, true, true, true, true]; // pin 1 already down
  const again = resolveRoll(0, 95, standing);
  assert.equal(again.direct.includes(0), false);
  assert.deepEqual(again.direct, [1, 2, 4]);
  assert.equal(again.down.length, 5);
  assert.equal(again.down.includes(0), false);
  // A cleared rack on the second shot earns no strike bonus.
  const second = createBowling();
  roll(second, 0, 30); // miss, one shot used
  const clear = roll(second, 0, 95);
  assert.equal(clear.newPins, 6);
  assert.equal(clear.bonus, 0);
  assert.equal(clear.shotScore, 6);
  assert.equal(second.total, 6);
});

test('M05 抢拍大战: seeded wait/CPU windows, early/equal/timeout judging and medians', () => {
  const rng = makeRng(1);
  const state = createReaction(rng);
  assert.equal(state.rounds.length, ROUNDS);
  for (const r of state.rounds) {
    assert.ok(r.delay >= 1200 && r.delay <= 3600, 'delay 1200+floor(u*2401)');
    assert.ok(r.cpu >= 280 && r.cpu <= 520, 'cpu 280+floor(u*241)');
  }
  const fresh = () => { const s = createReaction(makeRng(7)); s.rounds[0].cpu = 400; startRound(s, makeRng(7)); return s; };
  // 1ms early loses the round.
  let s = fresh();
  assert.equal(judgeRound(s, -1).outcome, 'early');
  assert.equal(s.points.cpu, 1);
  // Same millisecond: nobody scores.
  s = fresh();
  assert.equal(judgeRound(s, 400).outcome, 'tie');
  assert.deepEqual(s.points, { player: 0, cpu: 0 });
  // 300ms after the signal beats a 400ms CPU.
  s = fresh();
  assert.equal(judgeRound(s, 300).outcome, 'win');
  assert.equal(s.points.player, 1);
  // Slower than the CPU loses; over 1200ms or no press is a timeout loss.
  s = fresh();
  assert.equal(judgeRound(s, 420).outcome, 'lose');
  s = fresh();
  assert.equal(judgeRound(s, 1201).outcome, 'timeout');
  s = fresh();
  assert.equal(judgeRound(s, null).outcome, 'timeout');
  // Five rounds finish the match.
  s = fresh();
  for (let i = 0; i < ROUNDS; i++) {
    if (i > 0) { startRound(s, makeRng(7 + i)); s.current.cpu = 500; }
    judgeRound(s, 300);
  }
  assert.equal(s.phase, 'done');
  assert.equal(s.result, 1);
  assert.equal(s.log.length, 5);
  // Backgrounding voids the round: back to ready with a fresh delay.
  const bg = fresh();
  rerollRound(bg, makeRng(9));
  assert.equal(bg.phase, 'ready');
  assert.equal(bg.current, null);
  assert.equal(bg.log.length, 0);
  // Two-player: the earlier early press loses; equal times score nothing.
  assert.deepEqual([judgeVersus(-5, -1).a, judgeVersus(-5, -1).b], [0, 1], 'a pressed earlier and loses');
  assert.deepEqual([judgeVersus(-1, -5).a, judgeVersus(-1, -5).b], [1, 0], 'b pressed earlier and loses');
  assert.deepEqual([judgeVersus(300, 300).a, judgeVersus(300, 300).b], [0, 0]);
  assert.deepEqual([judgeVersus(320, 300).a, judgeVersus(320, 300).b], [0, 1]);
  assert.equal(validMedian([{ player: 300 }, { player: -1 }, { player: 500 }, { player: null }]), 400);
  assert.equal(validMedian([{ player: 300 }, { player: 500 }, { player: 400 }]), 400);
  assert.equal(validMedian([{ player: -1 }, { player: null }]), null);
});

test('M06 真假圆卡: exactly one label has exactly one wrong field per question', () => {
  const set = starSet(cards);
  assert.ok(set.length >= 2);
  assert.ok(wrongStars(set[0], set) !== set[0]);
  assert.ok(set.includes(wrongStars(set[1], set)));
  assert.equal(wrongNumber(50000), 51000);
  assert.equal(wrongNumber(99500), 98500, 'over 99999 flips to -1000');
  assert.equal(wrongNumber(99999), 98999);
  const testState = createFakeTest(cards, makeRng(4));
  assert.equal(testState.questions.length, 8);
  const targets = testState.questions.map(q => q.targetId);
  assert.equal(new Set(targets).size, 8);
  for (const q of testState.questions) {
    assert.equal(q.labels.length, 3);
    const truth = { stars: cards[q.targetId].stars, attack: cards[q.targetId].attack, defense: cards[q.targetId].defense };
    const diffs = q.labels.map((label, i) => {
      const fields = ['stars', 'attack', 'defense'].filter(f => label[f] !== truth[f]);
      return { i, fields };
    });
    const wrong = diffs.filter(d => d.fields.length);
    assert.equal(wrong.length, 1, 'only one label differs');
    assert.equal(wrong[0].i, q.wrongIndex);
    assert.equal(wrong[0].fields.length, 1, 'only one field is altered');
    assert.equal(wrong[0].fields[0], q.field);
    const changed = q.labels[q.wrongIndex][q.field] - truth[q.field];
    if (q.field === 'stars') {
      const a = set.indexOf(truth.stars), b = set.indexOf(q.labels[q.wrongIndex].stars);
      assert.ok(b >= 0 && Math.abs(a - b) === 1, 'adjacent star value from the pool');
    } else {
      assert.ok(changed === 1000 || changed === -1000);
      assert.ok(q.labels[q.wrongIndex][q.field] <= 99999);
    }
    assert.deepEqual([q.labels[0], q.labels[1], q.labels[2]].filter(l => l[q.field] === truth[q.field]).length, 2);
  }
  // Scoring: 8 correct full marks; 10s is a timeout.
  const allRight = createFakeTest(cards, makeRng(4));
  for (const q of [...allRight.questions]) assert.equal(answerFake(allRight, q.wrongIndex, ANSWER_MS - 1).correct, true);
  assert.equal(fakeResult(allRight).correct, 8);
  const late = createFakeTest(cards, makeRng(4));
  const q0 = late.questions[0];
  assert.equal(answerFake(late, q0.wrongIndex, ANSWER_MS).timedOut, true);
  assert.equal(late.correct, 0);
  const wrongPick = createFakeTest(cards, makeRng(4));
  const q1 = wrongPick.questions[0];
  assert.equal(answerFake(wrongPick, (q1.wrongIndex + 1) % 3, 500).correct, false);
  assert.equal(betterFake({ correct: 5, ms: 30000 }, { correct: 6, ms: 50000 }), true);
  assert.equal(betterFake({ correct: 6, ms: 30000 }, { correct: 6, ms: 29000 }), true);
});
