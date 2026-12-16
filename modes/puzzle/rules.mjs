// B03 每日残局 rules: build an engine state from a puzzle and verify actions with the real battle engine.
import { battle, cover, deploy, roles, traps } from '../../battle/engine.mjs';
import { PUZZLES, CELL_LABELS, LANE_LABELS } from './puzzles.mjs';

const unit = id => ({ id, rank: 1 });
// [左前,中前,左后,中后] -> six slots with right lane empty.
export function side(ids) {
  return [unit(ids[0]), unit(ids[1]), null, unit(ids[2]), unit(ids[3]), null];
}
export function buildState(puzzle) {
  return {
    slots: side(puzzle.ours).concat(Array(5).fill(null)),
    enemy: side(puzzle.theirs),
    round: 4, coins: 0, covers: Array(6).fill(null), shop: [],
    hand: puzzle.action.type === 'trap' ? [puzzle.action.trap] : [],
  };
}
export function legalActions(puzzle) {
  if (puzzle.action.type === 'trap') {
    return [0, 1, 2].map(lane => ({ type: 'trap', trap: puzzle.action.trap, lane }));
  }
  const list = [];
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
    const s = buildState(puzzle);
    if (deploy(s, i, j) || deploy(s, j, i)) list.push({ type: 'swap', a: i, b: j });
  }
  return list;
}
export function applyAction(puzzle, action) {
  const state = buildState(puzzle);
  if (action.type === 'trap') {
    if (!cover(state, action.trap, action.lane)) return null;
  } else {
    if (!Number.isInteger(action.a) || !Number.isInteger(action.b) || action.a === action.b) return null;
    if (!deploy(state, action.a, action.b) && !deploy(state, action.b, action.a)) return null;
  }
  return state;
}
export function actionLabel(action) {
  if (action.type === 'trap') return LANE_LABELS[action.lane];
  const [i, j] = [action.a, action.b].sort((x, y) => x - y);
  return CELL_LABELS[i] + '与' + CELL_LABELS[j] + '互换';
}
export function sameAction(x, y) {
  if (!x || !y || x.type !== y.type) return false;
  if (x.type === 'trap') return x.lane === y.lane && x.trap === y.trap;
  return (x.a === y.a && x.b === y.b) || (x.a === y.b && x.b === y.a);
}
export function play(puzzle, action, cards) {
  const state = applyAction(puzzle, action);
  if (!state) return null;
  const run = battle(state, cards);
  return { win: run.winner === 1, winner: run.winner, run, frames: run.frames.length,
    survivors: run.teams[0].map(u => [u.id, u.hp]) };
}
export function solve(puzzle, cards) {
  return legalActions(puzzle).filter(action => play(puzzle, action, cards)?.win);
}
export const allPuzzles = PUZZLES;
export { roles, traps };
