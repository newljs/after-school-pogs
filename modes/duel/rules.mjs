// B04 圆卡攻防决斗: printed attack/defense, four action slips, five rounds. Pure rules.
import { makeRng, shuffle, mixSeed } from '../core.mjs';

export const ACTIONS = ['attack', 'defend', 'counter', 'charge'];
export const ACTION_LABEL = { attack: '进攻', defend: '防守', counter: '反击', charge: '蓄能' };
export const ACTION_HINT = {
  attack: '遇蓄能 +10000', defend: '遇进攻 +12000',
  counter: '遇进攻 +22000，遇防守 −12000', charge: '下一轮 +25000（第五轮禁用）',
};
export const BORROW = ['peashooter', 'sunflower', 'table-02', 'table-07', 'small-classic-01', 'z-1', 'z-3'];
export const DECK_SIZE = 5;
export const STAR_BUDGET = 25;
export const CHARGE_BONUS = 25000;

export function deckPool(owned, cards) {
  const ids = Object.keys(cards);
  return ids.filter(id => (owned?.[id] ?? 0) > 0 || BORROW.includes(id));
}
export function isBorrow(id) { return BORROW.includes(id); }
export function deckStars(ids, cards) {
  return ids.reduce((sum, id) => sum + (cards[id]?.stars ?? 0), 0);
}
export function validDeck(ids, allowed, cards) {
  if (!Array.isArray(ids) || ids.length !== DECK_SIZE) return { ok: false, reason: '需要正好选 5 张卡' };
  if (new Set(ids).size !== DECK_SIZE) return { ok: false, reason: '5 张卡不能重复' };
  for (const id of ids) {
    if (!cards[id]) return { ok: false, reason: '未知卡牌' };
    if (!allowed.includes(id)) return { ok: false, reason: '只能选自己持有的卡或 7 张公共借卡' };
  }
  const stars = deckStars(ids, cards);
  if (stars > STAR_BUDGET) return { ok: false, reason: `总星级 ${stars} 超过上限 ${STAR_BUDGET}`, stars };
  return { ok: true, stars };
}
export function legalActions(round) {
  return round >= 5 ? ACTIONS.filter(a => a !== 'charge') : [...ACTIONS];
}
export function baseScore(card, action) {
  if (action === 'attack') return card.attack;
  if (action === 'defend') return card.defense;
  if (action === 'counter') return Math.floor((card.attack + card.defense) / 2);
  return Math.floor(card.defense * 0.6);
}
// Bonus of my action reacting to the opponent's simultaneous action.
export function counterBonus(myAction, oppAction) {
  if (myAction === 'attack' && oppAction === 'charge') return 10000;
  if (myAction === 'defend' && oppAction === 'attack') return 12000;
  if (myAction === 'counter') {
    if (oppAction === 'attack') return 22000;
    if (oppAction === 'defend') return -12000;
  }
  return 0;
}
export function bondBonus(card, prevCard) {
  if (!prevCard) return 0;
  if (card.world === prevCard.world) return 5000;
  if (card.faction === prevCard.faction) return 3000;
  return 0;
}
export function roundScore({ card, action, oppAction, prevCard, chargeBonus = 0 }) {
  const base = baseScore(card, action);
  const counter = counterBonus(action, oppAction);
  const charge = chargeBonus ? CHARGE_BONUS : 0;
  const bond = bondBonus(card, prevCard);
  return { base, counter, charge, bond, total: Math.max(0, base + counter + charge + bond) };
}

// Bot deck: random distinct picks with the same star budget, always reserving the
// cheapest possible stars for the remaining seats so the draw can never dead-end.
export function botDeck(cards, rng) {
  const ids = Object.keys(cards);
  const stars = id => cards[id].stars ?? 0;
  const picked = [];
  let budget = STAR_BUDGET;
  for (let seat = 0; seat < DECK_SIZE; seat++) {
    const leftSeats = DECK_SIZE - seat - 1;
    const rest = ids.filter(id => !picked.includes(id));
    const candidates = rest.filter(id => {
      const others = rest.filter(x => x !== id).map(stars).sort((a, b) => a - b);
      const cheapest = others.slice(0, leftSeats).reduce((a, b) => a + b, 0);
      return stars(id) + cheapest <= budget;
    });
    if (!candidates.length) break;
    const id = candidates[Math.floor(rng() * candidates.length)];
    picked.push(id);
    budget -= stars(id);
  }
  return picked;
}

export function createDuel({ playerDeck, seed, cards }) {
  const rng = makeRng(seed >>> 0);
  const bot = botDeck(cards, rng);
  // Three uniform rolls per round are fixed up front; later decisions only consume them.
  const botRolls = Array.from({ length: 5 }, () => ({ cardU: rng(), modeU: rng(), actionU: rng() }));
  return {
    version: 1, seed: seed >>> 0, playerDeck: [...playerDeck], botDeck: bot,
    round: 1, score: { player: 0, bot: 0 }, charge: { player: false, bot: false },
    history: [], botRolls, phase: 'playing', result: null,
  };
}

function botPick(state, round, cards, playerPrevAction) {
  const roll = state.botRolls[round - 1];
  const used = new Set(state.history.map(h => h.bot.cardId));
  const remaining = state.botDeck.filter(id => !used.has(id));
  const cardId = remaining[Math.min(remaining.length - 1, Math.floor(roll.cardU * remaining.length))];
  const legal = legalActions(round);
  let action;
  if (playerPrevAction === 'attack' && roll.modeU < 0.5) action = 'counter';
  else action = legal[Math.min(legal.length - 1, Math.floor(roll.actionU * legal.length))];
  return { cardId, action };
}

export function playRound(state, move, cards) {
  if (state.phase !== 'playing' || state.round > 5) return { ok: false, reason: '对局已结束' };
  const round = state.round;
  const { cardIndex, action } = move ?? {};
  const cardId = state.playerDeck[cardIndex];
  if (!cardId) return { ok: false, reason: '请选择一张尚未使用的卡' };
  if (state.history.some(h => h.player.cardId === cardId)) return { ok: false, reason: '这张卡本轮已经用过' };
  if (!legalActions(round).includes(action)) return { ok: false, reason: action === 'charge' ? '第五轮不能蓄能' : '无效动作' };
  const prev = state.history.at(-1);
  const bot = botPick(state, round, cards, prev?.player.action ?? null);
  const pCard = cards[cardId], bCard = cards[bot.cardId];
  const pPrev = prev ? cards[prev.player.cardId] : null;
  const bPrev = prev ? cards[prev.bot.cardId] : null;
  const player = { cardId, action, ...roundScore({ card: pCard, action, oppAction: bot.action, prevCard: pPrev, chargeBonus: state.charge.player }) };
  const enemy = { cardId: bot.cardId, action: bot.action, ...roundScore({ card: bCard, action: bot.action, oppAction: action, prevCard: bPrev, chargeBonus: state.charge.bot }) };
  const point = Math.sign(player.total - enemy.total);
  if (point > 0) state.score.player += 1;
  else if (point < 0) state.score.bot += 1;
  state.history.push({ round, player, bot: enemy, point });
  state.charge = { player: action === 'charge', bot: bot.action === 'charge' };
  state.round = round + 1;
  if (round === 5) {
    state.phase = 'done';
    state.result = Math.sign(state.score.player - state.score.bot);
  }
  return { ok: true, round, player, bot: enemy, point };
}

export function recordResult(campus, duel) {
  if (duel.phase !== 'done') return null;
  const rec = campus.records.duel ?? { wins: 0, draws: 0, losses: 0, streak: 0, bestStreak: 0, played: 0 };
  rec.played += 1;
  if (duel.result > 0) {
    rec.wins += 1; rec.streak += 1; rec.bestStreak = Math.max(rec.bestStreak ?? 0, rec.streak);
  } else if (duel.result < 0) { rec.losses += 1; rec.streak = 0; }
  else { rec.draws += 1; rec.streak = 0; }
  campus.records.duel = rec;
  return rec;
}
export { makeRng, shuffle, mixSeed };
