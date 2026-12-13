export const BOX_SIZE = 40;
export const PACK_SIZE = 5;
export const STARTER_CARDS = ['small-classic-01', 'table-02', 'table-07'];
export const SAVE_KEY = 'after-school-pogs-v1';

const tiers = [['经典', 60], ['稀有', 25], ['究极', 10], ['黑金', 4], ['勇士', 1]];
const tierRanks = new Map(tiers.map(([tier], rank) => [tier, rank]));
const pick = (items, random) => items[Math.floor(random() * items.length)];
const poolVersion = cards => cards.map(card => card.id).sort().join('|');

export function shopDay(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function makeBox(cards, random = Math.random, firstBox = false) {
  const eligible = tier => cards.filter(card => card.tier === tier);
  const common = eligible('经典');
  const rare = eligible('稀有');
  const cardFrom = pool => pick(pool.length ? pool : cards, random).id;
  const draw = () => {
    let roll = random() * 100;
    const tier = tiers.find(([, weight]) => (roll -= weight) < 0)?.[0] ?? '经典';
    return cardFrom(eligible(tier));
  };
  const box = Array.from({ length: BOX_SIZE }, () => ({
    bought: false,
    cards: [cardFrom(common), draw(), cardFrom(common), cardFrom(rare), draw()],
  }));
  if (firstBox && STARTER_CARDS.every(id => common.some(card => card.id === id))) {
    box[0].cards = [
      STARTER_CARDS[0], cardFrom(rare), STARTER_CARDS[1],
      cardFrom(eligible('黑金')), STARTER_CARDS[2],
    ];
  }
  return box;
}

export function newGame(cards, random = Math.random) {
  return {
    version: 1,
    coins: 3,
    boxNumber: 1,
    boxDay: shopDay(),
    poolVersion: poolVersion(cards),
    box: makeBox(cards, random, true),
    owned: Object.fromEntries(STARTER_CARDS.filter(id => cards.some(card => card.id === id)).map(id => [id, 1])),
    pending: null,
    match: null,
    practiceReward: false,
    packsOpened: 0,
    won: 0,
    lost: 0,
    muted: false,
  };
}

export function refreshDailyBox(save, cards, today = shopDay()) {
  if (save.boxDay == null) {
    // The box in an older save counts as today's stock, including packs already sold.
    save.boxDay = today;
    return true;
  }
  if (save.boxDay >= today) return false;
  save.box = makeBox(cards);
  save.boxNumber += 1;
  save.boxDay = today;
  save.poolVersion = poolVersion(cards);
  return true;
}

export function refreshPool(save, cards, random = Math.random) {
  const version = poolVersion(cards);
  if (save.poolVersion === version) return false;
  const refresh = makeBox(cards, random, save.boxNumber === 1);
  save.box = save.box.map((pack, slot) => pack.bought ? pack : refresh[slot]);
  save.poolVersion = version;
  return true;
}

export function parseSave(serialized, cards) {
  if (!serialized) return null;
  try {
    const save = JSON.parse(serialized);
    const ids = new Set(cards.map(card => card.id));
    const validCardList = list => Array.isArray(list) && list.length === PACK_SIZE && list.every(id => ids.has(id));
    if (save.version !== 1 || !Number.isSafeInteger(save.coins) || save.coins < 0 ||
        !Array.isArray(save.box) || save.box.length !== BOX_SIZE || !save.box.every(pack => validCardList(pack.cards)) ||
        !save.owned || typeof save.owned !== 'object' || Array.isArray(save.owned) ||
        !Object.entries(save.owned).every(([id,n]) => ids.has(id) && Number.isSafeInteger(n) && n >= 0)) return null;
    if (save.pending) {
      const {slot,cards:pack,revealed,receipt} = save.pending;
      if (!Number.isInteger(slot) || !save.box[slot] || !validCardList(pack) ||
          !Array.isArray(revealed) || new Set(revealed).size !== revealed.length ||
          !revealed.every(i => Number.isInteger(i) && i >= 0 && i < PACK_SIZE) ||
          !receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return null;
    }
    if (save.match) {
      const {player,enemy,turn,records} = save.match;
      const team = list => Array.isArray(list) && list.length === 3 && list.every(id => ids.has(id));
      if (!team(player) || !team(enemy) || !Number.isInteger(turn) || turn < 0 || turn > 6 ||
          !Array.isArray(records) || records.length !== turn || !records.every(r => ids.has(r?.target))) return null;
    }
    return save;
  } catch {
    return null;
  }
}

export function buyPack(save, slot) {
  const pack = save.box[slot];
  if (save.pending || save.coins < 1 || !pack || pack.bought) return false;
  save.coins -= 1;
  pack.bought = true;
  save.pending = { slot, cards: [...pack.cards], opened: false, revealed: [], receipt: {} };
  return true;
}

export function tearPack(save) {
  if (!save.pending || save.pending.opened) return false;
  save.pending.opened = true;
  return true;
}

export function revealCard(save, slot) {
  const pack = save.pending;
  if (!pack?.opened || !pack.cards[slot] || pack.revealed.includes(slot)) return false;
  const id = pack.cards[slot];
  const inPack = pack.revealed.filter(index => pack.cards[index] === id).length;
  pack.receipt[slot] = (save.owned[id] ?? 0) + inPack + 1;
  pack.revealed.push(slot);
  return true;
}

export function collectPack(save) {
  if (save.pending?.revealed.length !== PACK_SIZE) return false;
  for (const id of save.pending.cards) save.owned[id] = (save.owned[id] ?? 0) + 1;
  save.packsOpened += 1;
  save.pending = null;
  return true;
}

export function wagerCopies(save, card) {
  return Math.max(0, save.owned[card.id] ?? 0);
}

export function startMatch(save, player, cards, random = Math.random) {
  if (save.match?.turn < 6 || player.length !== 3) return false;
  const remaining = new Map(cards.map(card => [card.id, wagerCopies(save, card)]));
  for (const id of player) {
    const count = remaining.get(id) ?? 0;
    if (count < 1) return false;
    remaining.set(id, count - 1);
  }
  const small = cards.filter(card => card.displayScale <= 1);
  const pool = small.length ? small : cards;
  const enemy = Array.from({ length: 3 }, () => pick(pool, random).id);
  save.match = { player: [...player], enemy, turn: 0, records: [] };
  return true;
}

export const STRIKE_TIMING = {
  sweepMs: 1500,
  goodStart: .44,
  perfectStart: .575,
  perfectEnd: .675,
  goodEnd: .80,
};

export function chargePosition(elapsedMs) {
  const travel = (Math.max(0, elapsedMs) / STRIKE_TIMING.sweepMs) % 2;
  return travel <= 1 ? travel : 2 - travel;
}

export function chargeBand(position) {
  const { goodStart, perfectStart, perfectEnd, goodEnd } = STRIKE_TIMING;
  if (position < goodStart) return 'weak';
  if (position > goodEnd) return 'over';
  if (position >= perfectStart && position <= perfectEnd) return 'perfect';
  return 'good';
}

export function timedShot({ x, y, dx = -x, dy = -y }, timing) {
  const length = Math.hypot(dx, dy) || 1;
  const force = .28 + timing * 1.14;
  return { x, y, dx: dx / length * force, dy: dy / length * force, timing };
}

export function evaluateStrike({ x, y, dx, dy, timing }, attackerTier, targetTier) {
  const radius = Math.hypot(x, y);
  if (radius > 1.20) return { flip: false, hit: false, label: '拍偏了，试试卡片边缘' };
  if (radius < 0.52) return { flip: false, hit: true, label: '拍在正中间了，往外挪一点' };
  const band = chargeBand(timing);
  if (band === 'weak') return { flip: false, hit: true, label: '蓄力偏轻，等指针再往金区走一点' };
  if (band === 'over') return { flip: false, hit: true, label: '蓄力过猛，卡片滑开了' };
  const inward = -(x * dx + y * dy) / (radius * (Math.hypot(dx, dy) || 1));
  const penalty = band === 'perfect' ? 0 : .17 + Math.abs(timing - .625) * .23;
  const score = 1 - Math.abs(radius - .86) * .92 - (1 - inward) * .28 - penalty;
  const attackerRank = tierRanks.get(attackerTier);
  const targetRank = tierRanks.get(targetTier);
  const advantage = attackerRank > targetRank ? Math.min(0.018, (attackerRank - targetRank) * 0.006) : 0;
  const flip = radius <= 1.10 && score + advantage >= .74;
  const label = flip ? (band === 'perfect' ? '完美时机，拍翻了！' : '漂亮，拍翻了！')
    : band === 'good' && inward > .65 ? '擦到了，试试在金色区锁定力度' : '擦到了，再试试朝卡心出手';
  return { flip, hit: true, label };
}

export function recordStrike(save, expectedTurn, flipped) {
  const match = save.match;
  if (!match || match.turn !== expectedTurn || match.turn >= 6) return false;
  const isPlayer = match.turn % 2 === 0;
  const round = Math.floor(match.turn / 2);
  const target = (isPlayer ? match.enemy : match.player)[round];
  if (flipped) {
    if (isPlayer) {
      save.owned[target] = (save.owned[target] ?? 0) + 1;
      save.won += 1;
    } else {
      const count = save.owned[target] ?? 0;
      if (count < 1) return false;
      save.owned[target] = count - 1;
      save.lost += 1;
    }
  }
  match.records.push({ isPlayer, flipped, target });
  match.turn += 1;
  if (match.turn === 6) save.coins += 1;
  return true;
}
