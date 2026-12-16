// M03 圆卡弹射: deterministic 360x480 logical field, drag-back launcher, chalk rings.
export const FIELD = { w: 360, h: 480, radius: 16 };
export const START = { x: 180, y: 420 };
export const TARGETS = [
  { x: 180, y: 120 }, { x: 115, y: 145 }, { x: 245, y: 145 }, { x: 135, y: 100 }, { x: 225, y: 100 },
];
export const MAX_DRAG = 100;
export const MIN_DRAG = 5;
export const MAX_ANGLE = 35;
export const SPEED_FACTOR = 8;
export const DECEL = 800;
export const SHOTS = 5;

// Drag vector starts at the card; launching direction is the opposite side.
export function aimFromDrag(dragX, dragY) {
  const d = Math.hypot(dragX, dragY);
  if (d < MIN_DRAG) return { cancel: true, d };
  let deg = Math.atan2(-dragX, dragY) * 180 / Math.PI; // 0 = straight up, + = right
  if (deg === 0) deg = 0; // avoid -0
  deg = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, deg));
  return { cancel: false, d: Math.min(MAX_DRAG, d), angle: deg };
}
export function distanceFor(d) {
  const v = SPEED_FACTOR * d;
  return (v * v) / (2 * DECEL);
}
// Straight line from start; stops at the decelerated distance or the first wall (inset by radius).
export function simulateShot(angleDeg, d, start = START) {
  const rad = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, angleDeg)) * Math.PI / 180;
  const dir = { x: Math.sin(rad), y: -Math.cos(rad) };
  const full = distanceFor(Math.max(0, Math.min(MAX_DRAG, d)));
  const minX = FIELD.radius, maxX = FIELD.w - FIELD.radius;
  const minY = FIELD.radius, maxY = FIELD.h - FIELD.radius;
  let travel = full;
  if (dir.x > 0) travel = Math.min(travel, (maxX - start.x) / dir.x);
  if (dir.x < 0) travel = Math.min(travel, (minX - start.x) / dir.x);
  if (dir.y > 0) travel = Math.min(travel, (maxY - start.y) / dir.y);
  if (dir.y < 0) travel = Math.min(travel, (minY - start.y) / dir.y);
  travel = Math.max(0, travel);
  return { x: start.x + dir.x * travel, y: start.y + dir.y * travel, travel, full, angle: angleDeg, d };
}
export function targetPoints(distance) {
  if (distance <= 12) return 10;
  if (distance <= 30) return 5;
  if (distance <= 54) return 2;
  return 0;
}
export function createSling() {
  return { version: 1, shot: 0, results: [], total: 0, phase: 'aim' };
}
export function fire(state, angleDeg, d) {
  if (state.phase !== 'aim' || state.shot >= SHOTS) return { ok: false };
  const shot = state.shot;
  const outcome = simulateShot(angleDeg, d);
  const target = TARGETS[shot];
  const dist = Math.hypot(outcome.x - target.x, outcome.y - target.y);
  const points = targetPoints(dist);
  state.results.push({ shot, outcome, target, dist, points });
  state.total += points;
  state.shot += 1;
  state.phase = state.shot >= SHOTS ? 'done' : 'aim';
  return { ok: true, ...state.results.at(-1), done: state.phase === 'done' };
}
