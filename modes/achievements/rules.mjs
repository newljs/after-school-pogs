// C06 卡册成就馆: seals are evaluated from current inventory, never revoked once unlocked.
import { ensureCampus, STARTER_IDS } from '../core.mjs';

export const EGYPT_TOTAL = 23;
export const PIRATE_TOTAL = 18;

// slot -> single choice among owned seals; `style` drives the CSS texture.
export const SEALS = [
  { id: 'enroll', name: '入学纪念章', slot: 'nameplate', style: 'enroll',
    desc: '持有三种起始卡', effect: '卡册扉页出现姓名贴和日期' },
  { id: 'leaf', name: '绿叶封面', slot: 'cover', style: 'leaf',
    desc: '持有 10 种植物', effect: '书脊和页签更换为绿叶纹理' },
  { id: 'violet', name: '紫纹封面', slot: 'cover', style: 'violet',
    desc: '持有 10 种僵尸', effect: '书脊和页签更换为紫纹纹理' },
  { id: 'egypt', name: '埃及场地', slot: 'arena', style: 'egypt',
    desc: '集齐神秘埃及全套（当前 23 种）', effect: '场边沙纹与石刻角标' },
  { id: 'pirate', name: '船板场地', slot: 'arena', style: 'pirate',
    desc: '集齐海盗港湾全套（当前 18 种）', effect: '桌面换成旧木板与麻绳边' },
  { id: 'blackgold', name: '黑金卡背', slot: 'back', style: 'blackgold',
    desc: '集齐黑金（当前 6 种）', effect: '自己已揭晓的卡背面换成金线图样' },
  { id: 'warrior', name: '勇士入场', slot: 'entry', style: 'warrior',
    desc: '集齐勇士（当前 2 种）', effect: '自己出场时彩箔经过一次（≤600ms）' },
  { id: 'legend', name: '传奇收藏家 · 黄金卡册', slot: 'title', style: 'gold',
    desc: '集齐整池（当前 117 种）', effect: '署名下方显示称号，书页镶金边' },
];
export const SEAL_BY_ID = Object.fromEntries(SEALS.map(s => [s.id, s]));

const countOwned = (owned, filter) => {
  let n = 0;
  for (const [id, count] of Object.entries(owned ?? {})) if (count > 0 && filter[id]) n += 1;
  return { got: n, total: Object.keys(filter).length };
};

export function sealProgress(owned, cards) {
  const list = Object.values(cards);
  const plant = Object.fromEntries(list.filter(c => c.faction === '植物').map(c => [c.id, true]));
  const zombie = Object.fromEntries(list.filter(c => c.faction === '僵尸').map(c => [c.id, true]));
  const egypt = Object.fromEntries(list.filter(c => c.world === '神秘埃及').map(c => [c.id, true]));
  const pirate = Object.fromEntries(list.filter(c => c.world === '海盗港湾').map(c => [c.id, true]));
  const blackgold = Object.fromEntries(list.filter(c => c.tier === '黑金').map(c => [c.id, true]));
  const warrior = Object.fromEntries(list.filter(c => c.tier === '勇士').map(c => [c.id, true]));
  const all = Object.fromEntries(list.map(c => [c.id, true]));
  const starters = Object.fromEntries(STARTER_IDS.map(id => [id, true]));
  const starterHit = STARTER_IDS.filter(id => (owned[id] ?? 0) > 0).length;
  return {
    enroll: { got: starterHit, total: STARTER_IDS.length },
    leaf: { got: countOwned(owned, plant).got, total: 10 },
    violet: { got: countOwned(owned, zombie).got, total: 10 },
    egypt: countOwned(owned, egypt),
    pirate: countOwned(owned, pirate),
    blackgold: countOwned(owned, blackgold),
    warrior: countOwned(owned, warrior),
    legend: countOwned(owned, all),
  };
}

export function sealMet(id, owned, cards) {
  const p = sealProgress(owned, cards)[id];
  if (!p) return false;
  if (id === 'leaf' || id === 'violet') return p.got >= 10;
  return p.total > 0 && p.got >= p.total;
}

// Unlock every met seal; returns newly unlocked ids (seals are never removed).
export function evaluateSeals(campus, owned, cards) {
  const fresh = [];
  for (const seal of SEALS) {
    if (campus.unlocks.includes(seal.id)) continue;
    if (sealMet(seal.id, owned, cards)) {
      campus.unlocks.push(seal.id);
      fresh.push(seal.id);
    }
  }
  return fresh;
}

export const equippedOf = (campus, slot) => campus.equipped?.[slot] ?? null;
export function equipSeal(campus, sealId) {
  const seal = SEAL_BY_ID[sealId];
  if (!seal || !campus.unlocks.includes(sealId)) return { ok: false, reason: '尚未解锁' };
  campus.equipped[seal.slot] = sealId;
  return { ok: true, slot: seal.slot, id: sealId };
}
export function unequipSlot(campus, slot) {
  if (campus.equipped[slot]) { delete campus.equipped[slot]; return { ok: true, slot }; }
  return { ok: false };
}
export function resetEquipped(campus) {
  campus.equipped = {};
  return { ok: true };
}
// For the card back / album page: which seal is active for a slot.
export function activeSeal(campus, slot) {
  const id = campus.equipped?.[slot];
  return id && SEAL_BY_ID[id] ? SEAL_BY_ID[id] : null;
}
export { ensureCampus };
