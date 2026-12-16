// M06 真假圆卡: 8 questions; one of three same-id labels has a single wrong field.
import { pickN, shuffle } from '../core.mjs';

export const FAKE_ROUNDS = 8;
export const ANSWER_MS = 10000;
export const MAX_VALUE = 99999;

export function starSet(cards) {
  return [...new Set(Object.values(cards).map(c => c.stars))].sort((a, b) => a - b);
}
export function wrongStars(stars, set) {
  const at = set.indexOf(stars);
  const options = [set[at - 1], set[at + 1]].filter(v => Number.isFinite(v) && v !== stars);
  if (options.length) return options[0];
  return stars === 99999 ? stars - 1 : stars + 1;
}
export function wrongNumber(value) {
  return value + 1000 > MAX_VALUE ? value - 1000 : value + 1000;
}
function makeQuestion(card, number, rng, set) {
  const truth = { stars: card.stars, attack: card.attack, defense: card.defense };
  const field = ['stars', 'attack', 'defense'][Math.floor(rng() * 3)];
  const wrong = { ...truth };
  if (field === 'stars') wrong.stars = wrongStars(truth.stars, set);
  else if (field === 'attack') wrong.attack = wrongNumber(truth.attack);
  else wrong.defense = wrongNumber(truth.defense);
  const labels = [{ ...truth }, { ...truth }, { ...truth }];
  const wrongIndex = Math.floor(rng() * 3);
  labels[wrongIndex] = wrong;
  return { number, targetId: card.id, labels, wrongIndex, field, truth };
}
export function createFakeTest(cards, rng = Math.random) {
  const set = starSet(cards);
  const targets = pickN(Object.keys(cards), FAKE_ROUNDS, rng);
  const questions = targets.map((id, i) => makeQuestion(cards[id], i + 1, rng, set));
  return { version: 1, questions, index: 0, correct: 0, totalMs: 0, answers: [], phase: 'playing' };
}
export const currentFake = state => state.questions[state.index] ?? null;
export function answerFake(state, choiceIndex, elapsedMs) {
  if (state.phase !== 'playing') return { ok: false };
  const q = currentFake(state);
  const timedOut = elapsedMs >= ANSWER_MS;
  const correct = !timedOut && choiceIndex === q.wrongIndex;
  if (correct) state.correct += 1;
  state.totalMs += Math.min(Math.max(0, elapsedMs), ANSWER_MS);
  state.answers.push({ q: q.number, chosen: timedOut ? null : choiceIndex, correct, ms: Math.round(elapsedMs) });
  state.index += 1;
  if (state.index >= state.questions.length) state.phase = 'done';
  return { ok: true, correct, wrongIndex: q.wrongIndex, timedOut, done: state.phase === 'done' };
}
export function fakeResult(state) {
  return { done: state.phase === 'done', correct: state.correct, total: state.questions.length };
}
export function betterFake(prev, next) {
  if (!prev) return true;
  if (next.correct !== prev.correct) return next.correct > prev.correct;
  return next.ms < prev.ms;
}
export { shuffle };
