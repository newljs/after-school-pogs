// Browser save gateway for the campus modes: one write lock, old saves keep working.
import { SAVE_KEY, newGame, shopDay } from '../game-state.mjs';
import { readStored, writeStored } from '../save-storage.mjs';
import { ensureCampus, dailyOf } from './core.mjs';
import { evaluateSeals } from './achievements/rules.mjs';
import { reconcileWish } from './wish.mjs';

export function createStore(cards) {
  const cardMap = Array.isArray(cards) ? Object.fromEntries(cards.map(c => [c.id, c])) : cards;
  const cardList = Object.values(cardMap);
  let save = null;
  let persistent = true;
  let blocked = '';
  const listeners = new Set();

  function read() {
    if (!persistent) return { save, blocked: '' };
    try {
      const entry = readStored(localStorage, cardList);
      if (entry.status === 'empty') return { save: newGame(cardList), blocked: '', fresh: true };
      if (entry.status === 'valid' || entry.status === 'repaired' || entry.status === 'restored') return { save: entry.save, blocked: '' };
      return { save: null, blocked: entry.status === 'incompatible' ? '存档使用了其他版本的卡池，原档已保留。' : '存档异常，已暂停写入并保留原件。' };
    } catch {
      persistent = false;
      return { save: null, blocked: '当前浏览器无法读写存档，本次进度只保留在页内。' };
    }
  }
  function settle(s) {
    const day = shopDay();
    ensureCampus(s, day);
    dailyOf(s.campus, day);
    const wishDone = reconcileWish(s.campus, s.owned);
    const freshSeals = evaluateSeals(s.campus, s.owned, cardMap);
    return { wishDone, freshSeals };
  }
  function init() {
    const loaded = read();
    blocked = loaded.blocked;
    if (loaded.save) save = loaded.save;
    else if (!save) save = newGame(cardList); // in-memory fallback, original data stays untouched
    const { wishDone, freshSeals } = settle(save);
    if (loaded.fresh || (loaded.save && (wishDone.length || freshSeals.length || !loaded.save.campus?.revision))) {
      if (persistent) {
        try { writeStored(localStorage, save, cardList); } catch { persistent = false; }
      }
    }
    return save;
  }
  function emit(extra = {}) {
    for (const fn of listeners) fn(extra);
  }
  // Re-read under the same Web Lock the shop uses, apply, then write once.
  async function tx(mutator) {
    const run = async () => {
      const loaded = read();
      if (loaded.blocked) { blocked = loaded.blocked; emit({ error: blocked }); return { ok: false, error: blocked }; }
      const latest = loaded.save ?? save;
      ensureCampus(latest, shopDay());
      dailyOf(latest.campus, shopDay());
      let result;
      try { result = await mutator(latest); } catch (err) { emit({ error: err.message }); throw err; }
      if (result === false) { save = latest; return { ok: false }; }
      const { wishDone, freshSeals } = settle(latest);
      latest.campus.revision = (latest.campus.revision ?? 0) + 1;
      save = latest;
      let backup = true;
      if (persistent) {
        try { backup = writeStored(localStorage, latest, cardList); } catch { persistent = false; }
      }
      emit({ wishDone, freshSeals, backup });
      return { ok: true, result, wishDone, freshSeals, offline: !persistent };
    };
    return persistent && navigator.locks ? navigator.locks.request(SAVE_KEY, run) : run();
  }
  window.addEventListener('storage', e => { if (!e.key || e.key === SAVE_KEY) { const l = read(); if (l.save) { save = l.save; settle(save); emit({ external: true }); } } });
  return {
    cards: cardMap, cardList,
    init,
    get save() { return save; },
    get offline() { return !persistent; },
    get blocked() { return blocked; },
    tx,
    listen(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
