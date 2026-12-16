// M02 猜卡王: 10 questions, 8s each, fast (≤4s) 10 points, slow (≤8s) 6 points.
import { pickN, shuffle } from '../core.mjs';

export const QUIZ_ROUNDS = 10;
export const FAST_MS = 4000;
export const LIMIT_MS = 8000;
export const FAST_POINTS = 10;
export const SLOW_POINTS = 6;

function makeQuestion(target, number, cards, rng) {
  const t = cards[target];
  const others = Object.values(cards).filter(c => c.id !== target);
  const same = shuffle(others.filter(c => c.faction === t.faction), rng);
  const rest = shuffle(others.filter(c => c.faction !== t.faction), rng);
  const names = [];
  const seen = new Set([t.name]);
  for (const c of [...same, ...rest]) {
    if (names.length >= 3) break;
    if (seen.has(c.name)) continue;
    seen.add(c.name); names.push(c.id);
  }
  const options = shuffle([target, ...names], rng);
  return {
    number, targetId: target, options,
    // Odd questions show the centre silhouette, even ones zoom the inner 40%.
    mode: number % 2 === 1 ? 'silhouette' : 'zoom',
    answerIndex: options.indexOf(target),
  };
}
export function createQuiz(cards, rng = Math.random) {
  const targets = pickN(Object.keys(cards), QUIZ_ROUNDS, rng);
  const questions = targets.map((id, i) => makeQuestion(id, i + 1, cards, rng));
  return {
    version: 1, questions, index: 0, score: 0, correct: 0, answers: [],
    phase: 'playing', totalMs: 0,
  };
}
export function currentQuestion(state) { return state.questions[state.index] ?? null; }
// Returns points (0/10/6) and reveals the target; null when the quiz is over.
export function answerQuestion(state, choiceIndex, elapsedMs) {
  if (state.phase !== 'playing') return { ok: false };
  const q = currentQuestion(state);
  const chosen = Number.isInteger(choiceIndex) ? choiceIndex : -1;
  const timedOut = elapsedMs >= LIMIT_MS || chosen < 0;
  const correct = !timedOut && q.options[chosen] === q.targetId;
  const points = !correct ? 0 : elapsedMs < FAST_MS ? FAST_POINTS : elapsedMs < LIMIT_MS ? SLOW_POINTS : 0;
  state.score += points;
  if (correct) state.correct += 1;
  state.totalMs += Math.min(Math.max(0, elapsedMs), LIMIT_MS);
  state.answers.push({ q: q.number, chosen: timedOut ? null : chosen, correct, points, ms: Math.round(elapsedMs), timedOut });
  state.index += 1;
  if (state.index >= state.questions.length) state.phase = 'done';
  return { ok: true, correct, points, targetId: q.targetId, timedOut, done: state.phase === 'done' };
}
export function quizResult(state) {
  return { done: state.phase === 'done', score: state.score, correct: state.correct, total: state.questions.length };
}
export function betterQuiz(prev, next) {
  if (!prev) return true;
  if (next.correct !== prev.correct) return next.correct > prev.correct;
  return next.ms < prev.ms;
}
