// Shared pure helpers for the campus modes. No DOM, safe to unit test.
import { shopDay } from '../game-state.mjs';

export const TIERS = ['经典', '稀有', '究极', '黑金', '勇士'];
export const SHARD_VALUE = { 经典: 1, 稀有: 3, 究极: 8, 黑金: 20, 勇士: 40 };
export const STARTER_IDS = ['small-classic-01', 'table-02', 'table-07'];

// Independent 32-bit stream from the handbook: seed = seed * 1664525 + 1013904223 (mod 2^32).
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function mixSeed(...parts) {
  let h = 2166136261;
  for (const p of parts) {
    const text = String(p);
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}
export function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
// Draw without replacement in candidate order.
export function pickN(pool, n, rng) {
  const left = [...pool];
  const out = [];
  while (out.length < n && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]);
  return out;
}
export const tierOf = (cards, id) => cards?.[id]?.tier ?? '经典';

export function defaultCampus(day = shopDay()) {
  return {
    version: 1, revision: 0, nextRun: 1,
    wallet: { shards: 0 },
    wish: [], foil: [], unlocks: [], equipped: {},
    cleared: [], records: {}, runs: {},
    daily: { day, offers: [], tasks: [], claimed: [] },
  };
}

// Add the optional campus section to an old save without touching existing fields.
export function ensureCampus(save, day = shopDay()) {
  if (!save.campus || typeof save.campus !== 'object' || Array.isArray(save.campus)) {
    save.campus = defaultCampus(day);
  }
  const c = save.campus;
  if (!c.wallet || typeof c.wallet !== 'object') c.wallet = { shards: 0 };
  if (!Number.isSafeInteger(c.wallet.shards) || c.wallet.shards < 0) c.wallet.shards = 0;
  for (const key of ['wish', 'foil', 'unlocks', 'cleared']) if (!Array.isArray(c[key])) c[key] = [];
  if (!c.equipped || typeof c.equipped !== 'object') c.equipped = {};
  if (!c.records || typeof c.records !== 'object') c.records = {};
  if (!c.runs || typeof c.runs !== 'object') c.runs = {};
  if (!c.daily || typeof c.daily !== 'object') c.daily = { day, offers: [], tasks: [], claimed: [] };
  for (const key of ['offers', 'tasks', 'claimed']) if (!Array.isArray(c.daily[key])) c.daily[key] = [];
  if (!Number.isInteger(c.daily.day)) c.daily.day = day;
  if (!Number.isInteger(c.revision)) c.revision = 0;
  if (!Number.isInteger(c.nextRun)) c.nextRun = 1;
  return c;
}

// Only a forward date change resets the daily area; turning the clock back never re-grants.
export function dailyOf(campus, day = shopDay()) {
  const d = campus.daily;
  if (day > d.day) {
    d.day = day;
    d.offers = [];
    d.tasks = [];
    d.claimed = [];
  }
  return d;
}
export const dayClaimed = (campus, key, day = shopDay()) => {
  const d = dailyOf(campus, day);
  return d.claimed.includes(key);
};
export function claimDaily(campus, key, day = shopDay()) {
  const d = dailyOf(campus, day);
  if (d.claimed.includes(key)) return false;
  d.claimed.push(key);
  return true;
}

export function newRunId(campus, mode) {
  const id = mode + '-' + campus.nextRun;
  campus.nextRun = (campus.nextRun || 1) + 1;
  return id;
}

// P02 holds the player's still-unanswered rounds; P04 holds own copies still in the stack.
export function reservedCopies(save, id) {
  let n = 0;
  const m = save.match;
  if (m && Number.isInteger(m.turn) && m.turn < 6 && Array.isArray(m.player)) {
    for (let round = 0; round < 3; round++) {
      if (m.turn < 2 * round + 2 && m.player[round] === id) n += 1;
    }
  }
  const run = save.campus?.runs?.p04;
  if (run && run.phase !== 'done' && run.payload?.table === 'win') {
    for (const card of run.payload.stack ?? []) {
      if (card.owner === 'player' && card.cardId === id && !card.taken) n += 1;
    }
  }
  return n;
}
export function reservedMap(save) {
  const map = {};
  const m = save.match;
  if (m && Number.isInteger(m.turn) && m.turn < 6 && Array.isArray(m.player)) {
    for (let round = 0; round < 3; round++) {
      if (m.turn < 2 * round + 2) map[m.player[round]] = (map[m.player[round]] ?? 0) + 1;
    }
  }
  const run = save.campus?.runs?.p04;
  if (run && run.phase !== 'done' && run.payload?.table === 'win') {
    for (const card of run.payload.stack ?? []) {
      if (card.owner === 'player' && !card.taken) map[card.cardId] = (map[card.cardId] ?? 0) + 1;
    }
  }
  return map;
}
// Copies the player may actually hand over: leave one protected copy.
export function availableCopies(save, id) {
  const owned = save.owned?.[id] ?? 0;
  return Math.max(0, owned - reservedCopies(save, id) - 1);
}
export function totalAvailable(save) {
  const out = {};
  for (const id of Object.keys(save.owned ?? {})) {
    const n = availableCopies(save, id);
    if (n > 0) out[id] = n;
  }
  return out;
}
export function heldSpecies(owned) {
  return Object.keys(owned ?? {}).filter(id => owned[id] > 0).length;
}
