// P04 叠卡大挑战: shared strike math from P01 (without rarity), gap grades and three tables.
import { chargeBand, chargePosition } from '../../game-state.mjs';
import { makeRng, pickN, shuffle, TIERS } from '../core.mjs';
import { availableCopies } from '../core.mjs';

export const STACK_SIZES = [5, 6, 7, 8, 9, 10, 11, 12, 15, 17];
export const HUNDRED_SHOTS = 25;
export const HUNDRED_STARS = [60, 85, 100];
export const TIMED_STARS = [4, 7, 10];

// Raw strike score exactly as P01 without tier advantage (stack tables play at equal tier).
export function strikeScore({ x, y, dx, dy, timing }) {
  const r = Math.hypot(x, y);
  const len = Math.hypot(dx, dy) || 1;
  const t = timing;
  const band = chargeBand(t);
  if (r > 1.20) return { r, t, band, S: 0, success: false, reason: '拍偏了，试试卡片边缘' };
  if (r < 0.52) return { r, t, band, S: 0, success: false, reason: '拍在正中间了，往外挪一点' };
  if (band === 'weak') return { r, t, band, S: 0, success: false, reason: '蓄力偏轻，等指针再往金区走一点' };
  if (band === 'over') return { r, t, band, S: 0, success: false, reason: '蓄力过猛，卡片滑开了' };
  const inward = -(x * dx + y * dy) / (r * len);
  const penalty = band === 'perfect' ? 0 : .17 + Math.abs(t - .625) * .23;
  const S = 1 - Math.abs(r - .86) * .92 - (1 - inward) * .28 - penalty;
  const success = r <= 1.10 && S >= .74;
  return { r, t, band, S, inward, success, reason: success ? '' : '擦到了，再试试朝卡心出手' };
}
// Clock angle: 12 o'clock = 0°, clockwise positive.
export function clockAngle(clock) { return ((clock % 12) + 12) % 12 * 30; }
export function hitAngle(x, y) {
  return (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
}
export function angleDiff(a, b) {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}
export function gapHit(x, y, gapAngle) { return angleDiff(hitAngle(x, y), gapAngle) <= 15; }
export function clockHit(x, y, clock) { return gapHit(x, y, clockAngle(clock)); }

export function flipsFor(score, { gap = false, remaining = 99 } = {}) {
  if (!score.success) return 0;
  const { S, t } = score;
  if (S >= .99 && Math.abs(t - .625) <= .012 && gap) return remaining; // whole remaining stack
  let n;
  if (S >= .95) n = 5 + (S >= .97 ? 1 : 0) + (gap ? 1 : 0);
  else if (S >= .84) n = 3 + (gap ? 1 : 0);
  else n = 1 + (gap ? 1 : 0);
  return Math.min(n, remaining);
}
export function gradeLabel(score, gap) {
  if (!score.success) return score.reason || '未翻';
  if (score.S >= .99 && Math.abs(score.t - .625) <= .012 && gap) return '极限神拍！整堆翻起';
  if (score.S >= .95) return score.S >= .97 ? '神拍' : '大翻';
  if (score.S >= .84) return '好拍';
  return '擦翻';
}

const POOLS = cards => ({
  classic: Object.values(cards).filter(c => c.tier === '经典').map(c => c.id),
  rare: Object.values(cards).filter(c => c.tier === '稀有').map(c => c.id),
  all: Object.values(cards).map(c => c.id),
});
const drawGap = rng => 1 + Math.floor(rng() * 12);

// 赢卡桌: player brings 5 usable copies, computer draws 5 from 经典/稀有 at 4:1.
export function createWinTable(save, cards, picks, rng = Math.random) {
  const list = [];
  for (const [id, n] of Object.entries(picks ?? {})) for (let k = 0; k < n; k++) list.push(id);
  if (list.length !== 5) return { ok: false, reason: '需要正好选 5 张可用副本' };
  const need = {};
  for (const id of list) need[id] = (need[id] ?? 0) + 1;
  for (const [id, n] of Object.entries(need)) {
    if (!cards[id]) return { ok: false, reason: '未知卡牌' };
    if (n > availableCopies(save, id)) return { ok: false, reason: '可用副本不足（至少留 1 张，出战中也不可押）' };
  }
  const { classic, rare } = POOLS(cards);
  const botCards = Array.from({ length: 5 }, () => {
    const pool = rng() < 0.8 ? classic : rare;
    return pool[Math.floor(rng() * pool.length)];
  });
  const mine = shuffle(list, rng).map((cardId, i) => ({ id: 'p' + i, cardId, owner: 'player' }));
  const theirs = shuffle(botCards, rng).map((cardId, i) => ({ id: 'c' + i, cardId, owner: 'bot' }));
  // 自顶向下 电脑、玩家交替叠
  const stack = [];
  for (let i = 0; i < 5; i++) { stack.push(theirs[i], mine[i]); }
  const gaps = Array.from({ length: 10 }, () => drawGap(rng));
  return {
    ok: true,
    state: {
      table: 'win', initial: 10, stack, taken: { player: 0, bot: 0 }, shots: { player: 0, bot: 0 },
      maxShots: { player: 5, bot: 5 }, turn: 'player', gaps, shotIndex: 0,
      gapClock: gaps[0], phase: 'playing', result: null, rounds: [],
    },
  };
}
export function createBorrowStack(size, rng, cards) {
  const { classic, rare } = POOLS(cards);
  const pool = [...classic, ...rare];
  const ids = pickN(pool, size, rng);
  return ids.map((cardId, i) => ({ id: 'b' + i, cardId, owner: 'borrow' }));
}
// 限次挑战: 10 borrowed cards, up to 3 shots, new gap each shot.
export function createTimedChallenge(cards, rng = Math.random) {
  const gaps = Array.from({ length: 3 }, () => drawGap(rng));
  return {
    table: 'timed', initial: 10, stack: createBorrowStack(10, rng, cards), taken: { player: 0, bot: 0 },
    shots: { player: 0, bot: 0 }, maxShots: { player: 3, bot: 0 }, turn: 'player', gaps, shotIndex: 0,
    gapClock: gaps[0], phase: 'playing', result: null, rounds: [],
  };
}
// 百卡挑战: 10 stacks building to 100 cards, 25 shots total.
export function createHundred(cards, rng = Math.random) {
  const gaps = Array.from({ length: HUNDRED_SHOTS }, () => drawGap(rng));
  const state = {
    table: 'hundred', initial: 100, stack: createBorrowStack(STACK_SIZES[0], rng, cards),
    stackIndex: 0, taken: { player: 0, bot: 0 }, shots: { player: 0, bot: 0 },
    maxShots: { player: HUNDRED_SHOTS, bot: 0 }, turn: 'player', gaps, shotIndex: 0,
    gapClock: gaps[0], phase: 'playing', result: null, rounds: [],
  };
  return state;
}

function nextGap(state) {
  state.gapClock = state.gaps[state.shotIndex % state.gaps.length];
}
function advanceHundred(save, state) {
  if (state.table !== 'hundred') return;
  while (!state.stack.length && state.stackIndex < STACK_SIZES.length - 1) {
    state.stackIndex += 1;
    state.stack = createBorrowStack(STACK_SIZES[state.stackIndex], state.rng || Math.random, state.cards);
  }
}
function finishIfDone(save, state) {
  const empty = state.stack.length === 0;
  const pDone = state.shots.player >= state.maxShots.player;
  const bDone = state.shots.bot >= state.maxShots.bot;
  if (state.table === 'win') {
    if ((empty || (pDone && bDone))) state.phase = 'done';
  } else if (state.table === 'timed') {
    if (empty || pDone) state.phase = 'done';
  } else if (state.table === 'hundred') {
    if (pDone || (state.stackIndex === STACK_SIZES.length - 1 && !state.stack.length)) state.phase = 'done';
  }
}
function applyGain(save, id) { if (save) save.owned[id] = (save.owned[id] ?? 0) + 1; }
function applyLoss(save, id) { if (save && (save.owned[id] ?? 0) > 0) save.owned[id] -= 1; }

// Player shot on the current stack. Mutates state (+save inventory for the win table).
export function playerShot(state, shot, { save = null, cards = null, rng = null } = {}) {
  if (state.phase !== 'playing' || state.turn !== 'player') return { ok: false, reason: '现在不能出手' };
  if (state.table === 'hundred' && !state.stack.length) { state.cards = cards; state.rng = rng; advanceHundred(save, state); }
  const remaining = state.stack.length;
  const gapAngle = clockAngle(state.gapClock);
  const score = strikeScore(shot);
  const gap = gapHit(shot.x, shot.y, gapAngle);
  const flips = flipsFor(score, { gap, remaining });
  const entries = state.stack.splice(0, flips);
  const gained = {}, lost = {};
  let kept = 0;
  for (const entry of entries) {
    if (state.table !== 'win') continue;
    if (entry.owner === 'bot') { applyGain(save, entry.cardId); gained[entry.cardId] = (gained[entry.cardId] ?? 0) + 1; }
    else if (entry.owner === 'player') kept += 1; // 拍走自己的卡算收回
  }
  state.shots.player += 1;
  state.shotIndex += 1;
  state.taken.player += flips;
  const result = { ok: true, by: 'player', flips, gap, score, entries, gained, lost, kept, label: gradeLabel(score, gap),
    remaining };
  state.rounds.push({ by: 'player', flips, gap, S: score.S, t: score.t, score: score.success, label: result.label,
    stackLeft: state.stack.length, gapClock: state.gapClock });
  if (state.table === 'hundred') {
    state.cards = cards; state.rng = rng;
    advanceHundred(save, state);
    if (state.stack.length) { state.turn = 'player'; nextGap(state); }
    finishIfDone(save, state);
    return result;
  }
  if (state.table === 'timed') {
    if (state.stack.length && state.shots.player < state.maxShots.player) nextGap(state);
    finishIfDone(save, state);
    return result;
  }
  // win table: computer answers until stack empty or its shots run out
  state.turn = state.stack.length && state.shots.bot < state.maxShots.bot ? 'bot' : 'player';
  finishIfDone(save, state);
  return result;
}
// Computer shot: P03 level-3 hit rates, 30% gold (5 cards) / 25% normal (3 cards).
export function botShot(state, { save = null, rng = Math.random, cards = null } = {}) {
  if (state.phase !== 'playing' || state.turn !== 'bot') return { ok: false, reason: '不是电脑回合' };
  const u = rng();
  const remaining = state.stack.length;
  const want = u < 0.30 ? 5 : u < 0.55 ? 3 : 0;
  const flips = Math.min(want, remaining);
  const entries = state.stack.splice(0, flips);
  const lost = {}; let kept = 0;
  for (const entry of entries) {
    if (entry.owner === 'player') { applyLoss(save, entry.cardId); lost[entry.cardId] = (lost[entry.cardId] ?? 0) + 1; }
    else kept += 1;
  }
  state.shots.bot += 1;
  state.shotIndex += 1;
  state.taken.bot += flips;
  const result = { ok: true, by: 'bot', flips, entries, lost, kept, remaining };
  state.rounds.push({ by: 'bot', flips, stackLeft: state.stack.length });
  state.turn = state.stack.length && state.shots.player < state.maxShots.player ? 'player' : 'bot';
  if (state.table === 'win' && state.stack.length && state.shots.player < state.maxShots.player) nextGap(state);
  finishIfDone(save, state);
  return result;
}
// Resolve both tables into a winner / record summary.
export function winTableResult(state) {
  if (state.table !== 'win' || state.phase !== 'done') return null;
  const winner = Math.sign(state.taken.player - state.taken.bot);
  state.result = winner;
  return { winner, taken: { ...state.taken }, stackLeft: state.stack.length };
}
export function timedResult(state) {
  if (state.table !== 'timed' || state.phase !== 'done') return null;
  const flipped = state.taken.player;
  const shots = state.shots.player;
  const stars = flipped >= 10 ? 3 : flipped >= 7 ? 2 : flipped >= 4 ? 1 : 0;
  return { flipped, shots, stars };
}
export function hundredResult(state) {
  if (state.table !== 'hundred' || state.phase !== 'done') return null;
  const flipped = state.taken.player;
  const shots = state.shots.player;
  const stars = flipped >= 100 ? 3 : flipped >= 85 ? 2 : flipped >= 60 ? 1 : 0;
  return { flipped, shots, stars };
}
// Better record: more cards first, then fewer shots.
export function betterTimed(prev, next) {
  if (!prev) return true;
  if (next.flipped !== prev.flipped) return next.flipped > prev.flipped;
  return next.shots < prev.shots;
}
export { chargeBand, chargePosition, TIERS, makeRng };
