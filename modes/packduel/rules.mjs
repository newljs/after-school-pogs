// B05 一包定胜负: two seeded trial packs, five rounds of duel rules (no star budget, duplicates allowed by slot).
import { makeBox } from '../../game-state.mjs';
import { makeRng, mixSeed } from '../core.mjs';
import { legalActions, roundScore, ACTION_LABEL } from '../duel/rules.mjs';

export const PACK_TRIAL = '试玩';

export function createPackDuel({ seed, cards, side = null }) {
  const rng = makeRng(seed >>> 0);
  const box = makeBox(Object.values(cards), rng, false);
  const packs = [box[0].cards.slice(), box[1].cards.slice()];
  const botRng = makeRng(mixSeed(seed, 'b05-bot'));
  const botRolls = Array.from({ length: 5 }, () => ({ slotU: botRng(), modeU: botRng(), actionU: botRng() }));
  const state = {
    version: 1, seed: seed >>> 0, packs, side, playerHand: null, botHand: null,
    round: 1, score: { player: 0, bot: 0 }, charge: { player: false, bot: false },
    history: [], botRolls, phase: side === null ? 'choose' : 'playing', result: null, bestRound: null,
  };
  if (side !== null) applySide(state, side);
  return state;
}
export function applySide(state, side) {
  if (state.side !== null) return false;
  state.side = side;
  state.playerHand = state.packs[side].slice();
  state.botHand = state.packs[1 - side].slice();
  state.phase = 'playing';
  return true;
}
export function cardAt(hand, slot) { return hand?.[slot] ?? null; }

function botPick(state, round, playerPrevAction) {
  const roll = state.botRolls[round - 1];
  const used = new Set(state.history.map(h => h.bot.slot));
  const open = state.botHand.map((id, slot) => ({ id, slot })).filter(x => !used.has(x.slot));
  const picked = open[Math.min(open.length - 1, Math.floor(roll.slotU * open.length))];
  const legal = legalActions(round);
  let action;
  if (playerPrevAction === 'attack' && roll.modeU < 0.5) action = 'counter';
  else action = legal[Math.min(legal.length - 1, Math.floor(roll.actionU * legal.length))];
  return { slot: picked.slot, cardId: picked.id, action };
}

export function playRound(state, move, cards) {
  if (state.phase !== 'playing') return { ok: false, reason: state.phase === 'choose' ? '请先选左包或右包' : '对局已结束' };
  const round = state.round;
  const { slot, action } = move ?? {};
  const cardId = state.playerHand?.[slot];
  if (!cardId) return { ok: false, reason: '请选择一张手牌' };
  if (state.history.some(h => h.player.slot === slot)) return { ok: false, reason: '这张卡已经出过' };
  if (!legalActions(round).includes(action)) return { ok: false, reason: action === 'charge' ? '第五轮不能蓄能' : '无效动作' };
  const prev = state.history.at(-1);
  const bot = botPick(state, round, prev?.player.action ?? null);
  const pCard = cards[cardId], bCard = cards[bot.cardId];
  const pPrev = prev ? cards[prev.player.cardId] : null;
  const bPrev = prev ? cards[prev.bot.cardId] : null;
  const player = { slot, cardId, action, ...roundScore({ card: pCard, action, oppAction: bot.action, prevCard: pPrev, chargeBonus: state.charge.player }) };
  const enemy = { slot: bot.slot, cardId: bot.cardId, action: bot.action, ...roundScore({ card: bCard, action: bot.action, oppAction: action, prevCard: bPrev, chargeBonus: state.charge.bot }) };
  const margin = player.total - enemy.total;
  const point = Math.sign(margin);
  if (point > 0) state.score.player += 1;
  else if (point < 0) state.score.bot += 1;
  state.history.push({ round, player, bot: enemy, point, margin });
  state.charge = { player: action === 'charge', bot: bot.action === 'charge' };
  state.round = round + 1;
  if (round === 5) {
    state.phase = 'done';
    state.result = Math.sign(state.score.player - state.score.bot);
    state.bestRound = bestRoundOf(state.history);
  }
  return { ok: true, round, player, bot: enemy, point, margin };
}
// 本局最值的一手: the winning round with the largest margin (earliest on ties);
// if the player never won, the closest round (largest margin, earliest on ties).
export function bestRoundOf(history) {
  if (!history.length) return null;
  const won = history.filter(h => h.point > 0);
  const pool = won.length ? won : history;
  let best = pool[0];
  for (const h of pool) if (h.margin > best.margin) best = h;
  return { round: best.round, margin: best.margin, won: best.point > 0,
    player: best.player, bot: best.bot };
}
export function recordPackDuel(campus, duel) {
  if (duel.phase !== 'done') return null;
  const rec = campus.records.packDuel ?? { played: 0, wins: 0, draws: 0, losses: 0 };
  rec.played += 1;
  if (duel.result > 0) rec.wins += 1; else if (duel.result < 0) rec.losses += 1; else rec.draws += 1;
  campus.records.packDuel = rec;
  return rec;
}
export { ACTION_LABEL };
