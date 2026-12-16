import { readFileSync } from 'node:fs';

export const manifest = JSON.parse(readFileSync(new URL('../../实物圆卡重绘/manifest.json', import.meta.url), 'utf8'));
export const pool = manifest.cards;
export const cards = Object.fromEntries(pool.map(c => [c.id, c]));

export function makeSave(owned = {}, campus = {}) {
  return {
    version: 1, coins: 3, owned: { ...owned }, match: null, pending: null,
    box: Array.from({ length: 40 }, () => ({ bought: false, cards: ['table-07', 'table-07', 'table-07', 'table-07', 'table-07'] })),
    campus: {
      version: 1, revision: 0, nextRun: 1, wallet: { shards: 0 }, wish: [], foil: [],
      unlocks: [], equipped: {}, cleared: [], records: {}, runs: {},
      daily: { day: 20261216, offers: [], tasks: [], claimed: [] }, ...campus,
    },
  };
}
export function allOwned(n = 1) {
  return Object.fromEntries(pool.map(c => [c.id, n]));
}
