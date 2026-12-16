import test from 'node:test';
import assert from 'node:assert/strict';
import { cards, pool, makeSave, allOwned } from './helpers.mjs';
import { defaultCampus, ensureCampus, dailyOf, availableCopies, reservedCopies, reservedMap, makeRng } from '../core.mjs';
import { toggleWish, replaceWish, reconcileWish, copySummary, WISH_LIMIT } from '../wish.mjs';
import { exchangeRare, makeFoil, foilReady, showsFoil, meltShards, meltPreview, craftMissing, craftReady, craftCost, classicAvailable } from '../workshop/rules.mjs';
import { SEALS, evaluateSeals, sealProgress, sealMet, equipSeal, activeSeal, resetEquipped, unequipSlot } from '../achievements/rules.mjs';
import { completeTask, completedLines, sheetOf, TASKS, LINES } from '../mini/bingo.mjs';

test('Campus defaults are added to an old save without touching existing fields', () => {
  const old = { version: 1, coins: 7, owned: { 'table-07': 2 }, pending: null, match: null };
  const c = ensureCampus(old, 20261216);
  assert.equal(old.coins, 7);
  assert.deepEqual(old.owned, { 'table-07': 2 });
  assert.equal(c.wallet.shards, 0);
  assert.deepEqual(c.wish, []);
  assert.equal(c.daily.day, 20261216);
  // daily resets only when the date moves forward
  dailyOf(c, 20261216); c.daily.tasks.push('m01');
  dailyOf(c, 20261215);
  assert.deepEqual(c.daily.tasks, ['m01']);
  dailyOf(c, 20261217);
  assert.deepEqual(c.daily.tasks, []);
  const fresh = defaultCampus(20261216);
  assert.equal(fresh.version, 1);
});

test('P02 reservations reduce available copies exactly like the handbook example', () => {
  const save = makeSave({ 'table-07': 4, peashooter: 2 });
  // Round 0 already answered (turn 2), rounds 1 and 2 still hold one 坚果 each.
  save.match = { player: ['peashooter', 'table-07', 'table-07'], enemy: ['peashooter', 'table-07', 'table-07'], turn: 2, records: [{}, {}] };
  assert.equal(reservedCopies(save, 'table-07'), 2);
  assert.equal(availableCopies(save, 'table-07'), 1);
  // Round 0 computer shot has resolved; round 1 is still pending after player's shot at turn 3.
  save.match.turn = 3;
  assert.equal(reservedCopies(save, 'table-07'), 2);
  // Computer took one 坚果 in round 1: owned 3, reserved 1, available stays 1.
  save.owned['table-07'] = 3;
  save.match.turn = 4;
  assert.equal(reservedCopies(save, 'table-07'), 1);
  assert.equal(availableCopies(save, 'table-07'), 1);
  // No match: keep one protected copy.
  save.match = null;
  assert.equal(availableCopies(save, 'table-07'), 2);
  assert.equal(availableCopies(save, 'z-212'), 0);
  assert.deepEqual(reservedMap(makeSave({ 'table-07': 1 })), {});
});

test('C03 wishlist: cap 5, replace when full, auto-clear once obtained', () => {
  const save = makeSave();
  const owned = {};
  const missing = pool.filter(c => c.tier === '经典').slice(0, 6).map(c => c.id);
  for (const id of missing.slice(0, 5)) assert.equal(toggleWish(save.campus, id, owned).ok, true);
  assert.equal(save.campus.wish.length, WISH_LIMIT);
  const blocked = toggleWish(save.campus, missing[5], owned);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.full, true);
  assert.equal(replaceWish(save.campus, 0, missing[5], owned).ok, true);
  assert.equal(save.campus.wish[0], missing[5]);
  assert.equal(toggleWish(save.campus, missing[5], owned).removed, true);
  owned[missing[1]] = 1;
  assert.deepEqual(reconcileWish(save.campus, owned), [missing[1]]);
  assert.equal(save.campus.wish.includes(missing[1]), false);
  // Already owned cards cannot be wished for.
  assert.equal(toggleWish(save.campus, missing[1], owned).ok, false);
  // Detail line: 持有 4 · 出战 1 · 可交换 2
  const s2 = makeSave({ 'table-07': 4 });
  assert.deepEqual(copySummary(s2, 'table-07', 1), { held: 4, reserved: 1, tradable: 2 });
});

test('C05 workshop: rare exchange, foil, melting and crafting obey copy limits', () => {
  // 5 张同名经典且无其他副本时不能换稀有，持有 6 张可以
  const five = makeSave({ 'small-classic-01': 5 });
  assert.equal(exchangeRare(five, { 'small-classic-01': 5 }, cards, makeRng(1)).ok, false);
  const six = makeSave({ 'small-classic-01': 6 });
  assert.deepEqual(classicAvailable(six, cards), { 'small-classic-01': 5 });
  const rng = makeRng(42);
  const out = exchangeRare(six, { 'small-classic-01': 5 }, cards, rng);
  assert.equal(out.ok, true);
  assert.equal(six.owned['small-classic-01'], 1);
  assert.equal(cards[out.output].tier, '稀有');
  assert.equal(six.owned[out.output], 1);
  // Mixed classics are allowed.
  const mix = makeSave({ 'small-classic-01': 3, peashooter: 4 });
  const mixOut = exchangeRare(mix, { 'small-classic-01': 2, peashooter: 3 }, cards, makeRng(7));
  assert.equal(mixOut.ok, true);
  assert.equal(mix.owned['small-classic-01'], 1);
  assert.equal(mix.owned.peashooter, 1);
  // Rare cards cannot be exchanged as classic.
  const wrongTier = makeSave({ 'p-19': 6 });
  assert.equal(exchangeRare(wrongTier, { 'p-19': 5 }, cards, makeRng(1)).ok, false);

  // Foil: 3 copies -> consume 2, keep 1, once per id, hidden when lost.
  const save = makeSave({ 'table-07': 3 });
  assert.equal(foilReady(save, 'table-07', cards).ok, true);
  const foil = makeFoil(save, 'table-07', cards);
  assert.equal(foil.ok, true);
  assert.equal(save.owned['table-07'], 1);
  assert.deepEqual(save.campus.foil, ['table-07']);
  assert.equal(makeFoil(save, 'table-07', cards).reason, '已制闪');
  assert.equal(showsFoil(save, 'table-07'), true);
  save.owned['table-07'] = 0;
  assert.equal(showsFoil(save, 'table-07'), false);
  save.owned['table-07'] = 1;
  assert.equal(showsFoil(save, 'table-07'), true);
  // With a reserved copy only 1 is usable, so foil needs another copy.
  const busy = makeSave({ 'table-07': 3 });
  busy.match = { player: ['table-07', 'peashooter', 'peashooter'], enemy: ['peashooter', 'peashooter', 'peashooter'], turn: 0, records: [] };
  assert.equal(foilReady(busy, 'table-07', cards).ok, false);
  assert.equal(foilReady(makeSave({ 'table-07': 2 }), 'table-07', cards).ok, false);

  // Melting: values by tier, 1..20 per action, never spend the protected copy.
  const melt = makeSave({ 'small-classic-01': 3, 'p-19': 2, 'z-212': 2, 'z-6': 2, 'z-28': 2 });
  assert.equal(meltPreview({ 'p-19': 1, 'z-6': 1 }, cards).shards, 3 + 20);
  assert.equal(meltShards(melt, { 'small-classic-01': 4 }, cards).ok, false);
  assert.equal(meltShards(melt, { 'small-classic-01': 3 }, cards).ok, false); // only 2 available
  const ok = meltShards(melt, { 'small-classic-01': 2, 'p-19': 1 }, cards);
  assert.equal(ok.ok, true);
  assert.equal(ok.shards, 2 + 3);
  assert.equal(melt.campus.wallet.shards, 5);
  assert.equal(melt.owned['small-classic-01'], 1);
  const many = makeSave({ 'small-classic-01': 25 });
  assert.equal(meltShards(many, { 'small-classic-01': 21 }, cards).ok, false);

  // Crafting: only missing ids, exact shard price, never overdraft.
  const poor = makeSave({}, { wallet: { shards: 5 } });
  assert.equal(craftMissing(poor, 'table-07', cards).ok, false); // 经典 needs 6
  const rich = makeSave({}, { wallet: { shards: 6 } });
  assert.equal(craftCost('table-07', cards), 6);
  const crafted = craftMissing(rich, 'table-07', cards);
  assert.equal(crafted.ok, true);
  assert.equal(rich.campus.wallet.shards, 0);
  assert.equal(rich.owned['table-07'], 1);
  assert.equal(craftReady(rich, 'table-07', cards).reason, '已经拥有，只能兑换缺卡');
  const rareRich = makeSave({}, { wallet: { shards: 14 } });
  assert.equal(craftReady(rareRich, 'p-19', cards).ok, false);
  rareRich.campus.wallet.shards = 15;
  assert.equal(craftMissing(rareRich, 'p-19', cards).ok, true);
  assert.equal(rareRich.owned['p-19'], 1);
  assert.equal(rareRich.campus.wallet.shards, 0);
});

test('C06 seals: computed from current inventory, never revoked, equippable per slot', () => {
  const full = makeSave(allOwned(1));
  const fresh = evaluateSeals(full.campus, full.owned, cards);
  assert.equal(fresh.length, SEALS.length);
  assert.deepEqual(full.campus.unlocks.sort(), SEALS.map(s => s.id).sort());
  assert.deepEqual(evaluateSeals(full.campus, full.owned, cards), [], 'unlock only once');
  // Drop a card and re-add it: nothing is revoked or re-granted.
  delete full.owned['p-19'];
  assert.deepEqual(evaluateSeals(full.campus, full.owned, cards), []);
  assert.equal(full.campus.unlocks.includes('legend'), true);
  full.owned['p-19'] = 1;
  assert.deepEqual(evaluateSeals(full.campus, full.owned, cards), []);
  // 116 -> 117 completion unlocks exactly once.
  const one = pool[10].id;
  const nearly = makeSave(allOwned(1));
  delete nearly.owned[one];
  nearly.campus.unlocks = SEALS.filter(s => s.id !== 'legend').map(s => s.id);
  assert.equal(evaluateSeals(nearly.campus, nearly.owned, cards).includes('legend'), false);
  nearly.owned[one] = 1;
  assert.deepEqual(evaluateSeals(nearly.campus, nearly.owned, cards), ['legend']);
  assert.deepEqual(evaluateSeals(nearly.campus, nearly.owned, cards), []);

  const progress = sealProgress(allOwned(1), cards);
  assert.equal(progress.egypt.total, 23);
  assert.equal(progress.pirate.total, 18);
  assert.equal(progress.blackgold.total, 6);
  assert.equal(progress.warrior.total, 2);
  assert.equal(progress.legend.total, 117);
  assert.equal(progress.leaf.total, 10);
  // Fresh starter save only earns the enrollment seal.
  const starter = makeSave({ 'small-classic-01': 1, 'table-02': 1, 'table-07': 1 });
  assert.deepEqual(evaluateSeals(starter.campus, starter.owned, cards), ['enroll']);
  assert.equal(sealMet('leaf', { 'small-classic-01': 1 }, cards), false);
  const tenPlants = makeSave(Object.fromEntries(pool.filter(c => c.faction === '植物').slice(0, 10).map(c => [c.id, 1])));
  assert.equal(sealMet('leaf', tenPlants.owned, cards), true);
  assert.equal(sealMet('violet', tenPlants.owned, cards), false);

  // Equip: only unlocked, one per slot, can reset.
  const legacy = makeSave({}, { unlocks: ['leaf', 'violet'] });
  assert.equal(equipSeal(legacy.campus, 'egypt').ok, false);
  assert.equal(equipSeal(legacy.campus, 'leaf').ok, true);
  assert.equal(activeSeal(legacy.campus, 'cover').id, 'leaf');
  assert.equal(equipSeal(legacy.campus, 'violet').ok, true);
  assert.equal(activeSeal(legacy.campus, 'cover').id, 'violet');
  assert.equal(unequipSlot(legacy.campus, 'cover').ok, true);
  assert.equal(activeSeal(legacy.campus, 'cover'), null);
  equipSeal(legacy.campus, 'leaf');
  resetEquipped(legacy.campus);
  assert.deepEqual(legacy.campus.equipped, {});
});

test('M07 nine-grid: first line pays one coin once, full sheet stamps once, next day resets', () => {
  assert.equal(TASKS.length, 9);
  assert.equal(LINES.length, 8);
  const save = makeSave();
  const day = 20261216;
  // Edge cells only: no line yet.
  for (const idx of [1, 3, 5, 7]) assert.equal(completeTask(save, TASKS[idx].id, day).coin, 0);
  assert.equal(completedLines(save.campus.daily.tasks).length, 0);
  // Center completes two lines at once: still only one coin.
  const center = completeTask(save, TASKS[4].id, day);
  assert.equal(center.firstLine, true);
  assert.equal(center.coin, 1);
  assert.equal(center.lines.length, 2);
  assert.equal(save.coins, 4);
  assert.equal(completeTask(save, TASKS[0].id, day).coin, 0, 'already claimed today');
  assert.equal(save.coins, 4);
  // Filling the rest stamps the day without extra coins.
  for (const idx of [0, 2, 6]) completeTask(save, TASKS[idx].id, day);
  const full = completeTask(save, TASKS[8].id, day);
  assert.equal(full.coin, 0);
  assert.equal(full.stamp, true);
  assert.equal(save.campus.records.bingoStamps, 1);
  assert.equal(save.coins, 4);
  assert.equal(completeTask(save, TASKS[8].id, day).stamp, false);
  assert.equal(save.campus.records.bingoStamps, 1);
  const sheet = sheetOf(save.campus, day);
  assert.equal(sheet.full, true);
  assert.equal(sheet.rewardPending, false);
  // Next day: sheet resets, first line pays again, stamps accumulate.
  const next = completeTask(save, TASKS[0].id, day + 1);
  assert.equal(next.coin, 0);
  for (const idx of [1, 2]) completeTask(save, TASKS[idx].id, day + 1);
  assert.equal(save.coins, 5);
  assert.equal(sheetOf(save.campus, day + 1).lineClaimed, true);
  assert.equal(sheetOf(save.campus, day + 1).full, false);
  assert.equal(save.campus.records.bingoStamps, 1);
});
