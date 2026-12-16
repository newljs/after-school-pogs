// C03 wishlist rules: up to 5 distinct missing ids. Pure functions over campus + owned.
export const WISH_LIMIT = 5;

export function wishList(campus) {
  return campus.wish;
}
// Toggle a missing card. Returns {ok, added?, removed?, full?}.
export function toggleWish(campus, id, owned) {
  const has = (owned[id] ?? 0) > 0;
  const at = campus.wish.indexOf(id);
  if (at >= 0) {
    campus.wish.splice(at, 1);
    return { ok: true, removed: true, id };
  }
  if (has) return { ok: false, reason: '已经拥有，不需要许愿' };
  if (campus.wish.length >= WISH_LIMIT) return { ok: false, full: true, reason: '心愿单已满 5 个' };
  campus.wish.push(id);
  return { ok: true, added: true, id };
}
// Replace the slot at index with another missing id (when full).
export function replaceWish(campus, index, id, owned) {
  if (!Number.isInteger(index) || index < 0 || index >= campus.wish.length) return { ok: false };
  if ((owned[id] ?? 0) > 0 || campus.wish.includes(id)) return { ok: false, reason: '只能换成另一张缺卡' };
  campus.wish[index] = id;
  return { ok: true, id };
}
// Cards obtained since the last check leave the wishlist; returns ids removed.
export function reconcileWish(campus, owned) {
  const done = campus.wish.filter(id => (owned[id] ?? 0) > 0);
  if (done.length) campus.wish = campus.wish.filter(id => !done.includes(id));
  return done;
}
// Holds / reserved / tradable summary shown in the card detail dialog.
export function copySummary(save, id, reserved) {
  const held = save.owned?.[id] ?? 0;
  const out = reserved ?? 0;
  return { held, reserved: out, tradable: Math.max(0, held - out - 1) };
}
