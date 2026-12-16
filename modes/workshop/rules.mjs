// C05 重复卡工坊 rules. All functions mutate the save (owned + campus) and stay pure of DOM.
import { availableCopies, SHARD_VALUE, TIERS, pickN, ensureCampus, makeRng } from '../core.mjs';

export const RARE_COST = 5;
export const FOIL_COST = 2;
export const FOIL_HOLD = 3;
export const MELT_MAX = 20;
export const CRAFT_COST = { 经典: 6, 稀有: 15, 究极: 40, 黑金: 100, 勇士: 200 };

const tierIds = (cards, tier) => Object.values(cards).filter(card => card.tier === tier).map(card => card.id);

export function foilReady(save, id, cards) {
  const campus = ensureCampus(save);
  if (campus.foil.includes(id)) return { ok: false, reason: '已制闪' };
  if ((cards?.[id]?.tier) === undefined) return { ok: false, reason: '未知卡牌' };
  if ((save.owned[id] ?? 0) < FOIL_HOLD) return { ok: false, reason: '同 ID 需持有至少 3 张' };
  if (availableCopies(save, id) < FOIL_COST) return { ok: false, reason: '可用副本不足 2 张（至少要留 1 张）' };
  return { ok: true };
}
export const hasFoil = (save, id) => Boolean(save.campus?.foil?.includes(id));
// Foil is cosmetic and only visible while the card is actually held.
export const showsFoil = (save, id) => hasFoil(save, id) && (save.owned[id] ?? 0) > 0;

export function makeFoil(save, id, cards) {
  const ready = foilReady(save, id, cards);
  if (!ready.ok) return ready;
  const campus = ensureCampus(save);
  save.owned[id] -= FOIL_COST;
  campus.foil.push(id);
  return { ok: true, spent: FOIL_COST, foil: id };
}

// Exchange 5 classic copies (any mix) for one uniform rare roll.
export function classicAvailable(save, cards) {
  const out = {};
  for (const id of Object.keys(save.owned ?? {})) {
    if (cards?.[id]?.tier !== '经典') continue;
    const n = availableCopies(save, id);
    if (n > 0) out[id] = n;
  }
  return out;
}
export function validateClassicPicks(save, picks, cards) {
  let total = 0;
  for (const [id, n] of Object.entries(picks)) {
    if (!Number.isInteger(n) || n < 0) return { ok: false, reason: '数量无效' };
    if (!n) continue;
    if (cards?.[id]?.tier !== '经典') return { ok: false, reason: '只能用经典卡交换' };
    if (n > availableCopies(save, id)) return { ok: false, reason: '可用副本不足（至少留 1 张）' };
    total += n;
  }
  if (total !== RARE_COST) return { ok: false, reason: '需要正好 5 张经典副本，当前 ' + total + ' 张' };
  return { ok: true, total };
}
export function exchangeRare(save, picks, cards, rng = Math.random) {
  const check = validateClassicPicks(save, picks, cards);
  if (!check.ok) return check;
  for (const [id, n] of Object.entries(picks)) save.owned[id] -= n;
  const pool = tierIds(cards, '稀有');
  const out = pool[Math.floor(rng() * pool.length)];
  save.owned[out] = (save.owned[out] ?? 0) + 1;
  return { ok: true, spent: { ...picks }, output: out };
}

// Melt 1..20 copies into shards.
export function meltPreview(picks, cards) {
  let total = 0, count = 0;
  for (const [id, n] of Object.entries(picks)) {
    if (!n) continue;
    total += (SHARD_VALUE[cards[id].tier] ?? 0) * n;
    count += n;
  }
  return { shards: total, count };
}
export function validateMelt(save, picks, cards) {
  let count = 0;
  for (const [id, n] of Object.entries(picks)) {
    if (!Number.isInteger(n) || n < 0) return { ok: false, reason: '数量无效' };
    if (!n) continue;
    if (!cards?.[id]) return { ok: false, reason: '未知卡牌' };
    if (n > availableCopies(save, id)) return { ok: false, reason: '可用副本不足（至少留 1 张）' };
    count += n;
  }
  if (count < 1) return { ok: false, reason: '至少选 1 张副本' };
  if (count > MELT_MAX) return { ok: false, reason: '每次最多拆 20 张' };
  return { ok: true, ...meltPreview(picks, cards) };
}
export function meltShards(save, picks, cards) {
  const check = validateMelt(save, picks, cards);
  if (!check.ok) return check;
  const campus = ensureCampus(save);
  for (const [id, n] of Object.entries(picks)) if (n) save.owned[id] -= n;
  campus.wallet.shards += check.shards;
  return { ok: true, spent: { ...picks }, shards: check.shards, balance: campus.wallet.shards };
}

export function craftCost(id, cards) {
  return CRAFT_COST[cards?.[id]?.tier] ?? 0;
}
export function craftReady(save, id, cards) {
  const campus = ensureCampus(save);
  if (!cards?.[id]) return { ok: false, reason: '未知卡牌' };
  if ((save.owned[id] ?? 0) > 0) return { ok: false, reason: '已经拥有，只能兑换缺卡' };
  const cost = craftCost(id, cards);
  if (campus.wallet.shards < cost) return { ok: false, reason: `碎片不足（需要 ${cost}，有 ${campus.wallet.shards}）` };
  return { ok: true, cost };
}
export function craftMissing(save, id, cards) {
  const ready = craftReady(save, id, cards);
  if (!ready.ok) return ready;
  const campus = ensureCampus(save);
  campus.wallet.shards -= ready.cost;
  save.owned[id] = 1;
  return { ok: true, spent: ready.cost, gained: id, balance: campus.wallet.shards };
}
// For deterministic exchange tests: same rng the browser would pass in.
export const seededRng = makeRng;
export { pickN };
