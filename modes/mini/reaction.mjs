// M05 抢拍大战: 5 rounds, wait 1200+floor(u*2401) ms, CPU pre-draws 280+floor(u*241) ms.
export const ROUNDS = 5;
export const MAX_REACTION = 1200;
export const MIN_WAIT = 1200, WAIT_SPAN = 2401;
export const MIN_CPU = 280, CPU_SPAN = 241;

export function createReaction(rng = Math.random, mode = 'cpu') {
  const rounds = Array.from({ length: ROUNDS }, () => ({
    delay: MIN_WAIT + Math.floor(rng() * WAIT_SPAN),
    cpu: MIN_CPU + Math.floor(rng() * CPU_SPAN),
  }));
  return {
    version: 1, mode, rounds, index: 0, points: { player: 0, cpu: 0 },
    log: [], phase: 'ready', current: null,
  };
}
export function startRound(state, rng = Math.random) {
  if (state.index >= ROUNDS) return null;
  if (!state.rounds[state.index]) state.rounds[state.index] = { delay: MIN_WAIT + Math.floor(rng() * WAIT_SPAN), cpu: MIN_CPU + Math.floor(rng() * CPU_SPAN) };
  state.current = { ...state.rounds[state.index] };
  state.phase = 'waiting';
  return state.current.delay;
}
// Backgrounding voids the round: redraw the delay, no record.
export function rerollRound(state, rng = Math.random) {
  state.rounds[state.index] = { delay: MIN_WAIT + Math.floor(rng() * WAIT_SPAN), cpu: MIN_CPU + Math.floor(rng() * CPU_SPAN) };
  state.current = null;
  state.phase = 'ready';
}
// reactionMs < 0 = pressed before the signal; null/undefined or > MAX_REACTION = timeout.
export function judgeRound(state, reactionMs) {
  if (state.phase !== 'waiting') return { ok: false };
  const { cpu } = state.current;
  let result;
  if (reactionMs == null || reactionMs > MAX_REACTION) {
    state.points.cpu += 1;
    result = { outcome: 'timeout', player: null, cpu, point: 'cpu' };
  } else if (reactionMs < 0) {
    state.points.cpu += 1;
    result = { outcome: 'early', player: Math.round(reactionMs), cpu, point: 'cpu' };
  } else if (reactionMs < cpu) {
    state.points.player += 1;
    result = { outcome: 'win', player: reactionMs, cpu, point: 'player' };
  } else if (reactionMs > cpu) {
    state.points.cpu += 1;
    result = { outcome: 'lose', player: reactionMs, cpu, point: 'cpu' };
  } else {
    result = { outcome: 'tie', player: reactionMs, cpu, point: null };
  }
  state.log.push({ round: state.index + 1, ...result });
  state.index += 1;
  state.current = null;
  state.phase = state.index >= ROUNDS ? 'done' : 'ready';
  if (state.phase === 'done') state.result = Math.sign(state.points.player - state.points.cpu);
  return { ok: true, ...result, done: state.phase === 'done' };
}
// Two-player variant: negative values are early presses; the earlier press loses.
export function judgeVersus(aMs, bMs) {
  const aEarly = aMs != null && aMs < 0, bEarly = bMs != null && bMs < 0;
  if (aEarly && bEarly) return aMs <= bMs ? { a: 0, b: 1, outcome: 'a-early' } : { a: 1, b: 0, outcome: 'b-early' };
  if (aEarly) return { a: 0, b: 1, outcome: 'a-early' };
  if (bEarly) return { a: 1, b: 0, outcome: 'b-early' };
  const av = aMs == null || aMs > MAX_REACTION ? Infinity : aMs;
  const bv = bMs == null || bMs > MAX_REACTION ? Infinity : bMs;
  if (av === Infinity && bv === Infinity) return { a: 0, b: 0, outcome: 'timeout' };
  if (av === bv) return { a: 0, b: 0, outcome: 'tie' };
  return av < bv ? { a: 1, b: 0, outcome: 'a' } : { a: 0, b: 1, outcome: 'b' };
}
// Median of valid reactions (early / timeout rounds excluded).
export function validMedian(log) {
  const times = log.map(r => r.player).filter(v => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  if (!times.length) return null;
  const mid = Math.floor(times.length / 2);
  return times.length % 2 ? times[mid] : Math.round((times[mid - 1] + times[mid]) / 2);
}
