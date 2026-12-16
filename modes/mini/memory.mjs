// M01 翻翻乐: 4x4 grid, 8 pairs, 2s preview, 90s limit.
import { pickN, shuffle } from '../core.mjs';

export const PAIRS = 8;
export const CARD_COUNT = 16;
export const LIMIT_MS = 90000;
export const PREVIEW_MS = 2000;

export function createMemory(cards, rng = Math.random) {
  const ids = pickN(Object.keys(cards), PAIRS, rng);
  const pairs = ids.flatMap((id, pair) => [{ cardId: id, pair }, { cardId: id, pair }]);
  const deck = shuffle(pairs, rng);
  return {
    version: 1, deck, up: [], matched: Array(CARD_COUNT).fill(false),
    moves: 0, phase: 'preview', startedAt: null, finishedAt: null, timeout: false,
  };
}
export function beginMemory(state, now = Date.now()) {
  if (state.phase !== 'preview') return false;
  state.phase = 'playing';
  state.startedAt = now;
  return true;
}
export function isLocked(state) { return state.up.length >= 2; }
export function flipCard(state, index, now = Date.now()) {
  if (state.phase !== 'playing') return { ok: false, reason: '还没开始' };
  if (state.startedAt != null && now - state.startedAt >= LIMIT_MS) {
    state.phase = 'done'; state.timeout = true; state.finishedAt = now;
    return { ok: false, timeout: true };
  }
  if (!Number.isInteger(index) || index < 0 || index >= CARD_COUNT) return { ok: false };
  if (state.matched[index] || state.up.includes(index) || state.up.length >= 2) return { ok: false };
  state.up.push(index);
  if (state.up.length < 2) return { ok: true, first: true, index };
  state.moves += 1;
  const [a, b] = state.up;
  if (state.deck[a].pair === state.deck[b].pair) {
    state.matched[a] = state.matched[b] = true;
    state.up = [];
    const done = state.matched.every(Boolean);
    if (done) { state.phase = 'done'; state.finishedAt = now; }
    return { ok: true, match: true, pair: [a, b], done };
  }
  return { ok: true, match: false, pair: [a, b], pending: true };
}
// Called 650ms after a mismatch (or immediately in reduced motion).
export function closeMismatch(state) {
  if (state.up.length === 2) { state.up = []; return true; }
  return false;
}
// A second card flipped before the deadline completes the game even if the clock ticks over later.
export function tick(state, now = Date.now()) {
  if (state.phase !== 'playing') return state.phase;
  if (now - state.startedAt >= LIMIT_MS) { state.phase = 'done'; state.timeout = true; state.finishedAt = now; }
  return state.phase;
}
export function memoryResult(state) {
  const done = state.phase === 'done';
  return { done, win: done && state.matched.every(Boolean), moves: state.moves,
    ms: state.finishedAt != null && state.startedAt != null ? state.finishedAt - state.startedAt : null, timeout: state.timeout };
}
export function betterMemory(prev, next) {
  if (!next.win) return false;
  if (!prev?.win) return true;
  if (next.moves !== prev.moves) return next.moves < prev.moves;
  return next.ms < prev.ms;
}
