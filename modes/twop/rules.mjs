// P05 同桌双人: one device, borrowed cards, 3 rounds each shooting once + tie-break pair.
import { chargeBand, evaluateStrike } from '../../game-state.mjs';

export const NAMES = { A: '同桌甲', B: '同桌乙' };
export const BASE_SEQUENCE = ['A', 'B', 'B', 'A', 'A', 'B'];

export function createMatch() {
  return {
    version: 1, sequence: [...BASE_SEQUENCE], index: 0, shots: [],
    scores: { A: 0, B: 0 }, phase: 'handoff', extra: false, result: null,
  };
}
export const currentShooter = state => state.sequence[state.index] ?? null;
export const isDone = state => state.phase === 'done';

// Score one shot using the shared P01 judge at equal tier. 金区翻面 2 分，普通翻面 1 分。
export function judgeShot(shot) {
  const result = evaluateStrike(shot, '经典', '经典');
  const perfect = result.flip && chargeBand(shot.timing) === 'perfect';
  const points = !result.flip ? 0 : perfect ? 2 : 1;
  return { flip: result.flip, perfect, points, label: result.label };
}

export function shoot(state, shot) {
  if (state.phase !== 'handoff' && state.phase !== 'shooting') return { ok: false, reason: '本局已经结束' };
  const by = currentShooter(state);
  if (!by) return { ok: false, reason: '没有下一位' };
  const judged = judgeShot(shot);
  state.scores[by] += judged.points;
  state.shots.push({ by, ...judged });
  state.index += 1;
  if (state.index >= state.sequence.length) {
    if (state.scores.A === state.scores.B && !state.extra) {
      state.extra = true;
      state.sequence.push('A', 'B');
      state.phase = 'handoff';
    } else {
      state.phase = 'done';
      state.result = Math.sign(state.scores.A - state.scores.B);
    }
  } else state.phase = 'handoff';
  return { ok: true, by, ...judged };
}
export function roundOf(state) {
  // 6 拍 = 3 轮；8 拍 = 加赛（第 4 轮）
  if (!state.extra) return Math.min(3, Math.floor(state.index / 2) + 1);
  return state.index < 8 ? 4 : 5;
}
export function recordMatch(campus, state) {
  if (state.phase !== 'done') return null;
  const rec = campus.records.twop ?? { played: 0, aWins: 0, bWins: 0, draws: 0 };
  rec.played += 1;
  if (state.result > 0) rec.aWins += 1; else if (state.result < 0) rec.bWins += 1; else rec.draws += 1;
  campus.records.twop = rec;
  return rec;
}
