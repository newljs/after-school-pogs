// M04 圆卡保龄球: same field/launcher as M03, six upright cards, direct hits + one chain row.
import { FIELD, START, MAX_DRAG, MAX_ANGLE, MIN_DRAG, simulateShot, aimFromDrag } from './slingshot.mjs';

export const PINS = [
  { x: 180, y: 175 }, { x: 150, y: 137 }, { x: 210, y: 137 },
  { x: 120, y: 99 }, { x: 180, y: 99 }, { x: 240, y: 99 },
];
export const HIT_RADIUS = 30;
export const ROW_GAP = 38;
export const RACKS = 3;
export const SHOTS_PER_RACK = 2;

// Distance from a point to a line segment; also returns where along the segment it projects.
function segmentInfo(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const len2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2));
  const cx = ax + vx * t, cy = ay + vy * t;
  return { dist: Math.hypot(px - cx, py - cy), at: t };
}
function biasOf(angle) { return angle > 0.0001 ? 'right' : angle < -0.0001 ? 'left' : 'left'; }

// Direct hits first (entire path), then chains in passing order, same height left first.
export function resolveRoll(angleDeg, d, standing) {
  const path = simulateShot(angleDeg, d);
  const a = START, b = { x: path.x, y: path.y };
  const direct = [];
  PINS.forEach((pin, i) => {
    if (!standing[i]) return;
    const info = segmentInfo(pin.x, pin.y, a.x, a.y, b.x, b.y);
    if (info.dist <= HIT_RADIUS) direct.push({ i, at: info.at });
  });
  direct.sort((p, q) => p.at - q.at || PINS[p.i].x - PINS[q.i].x);
  const down = new Set(direct.map(x => x.i));
  const chained = [];
  const bias = biasOf(angleDeg);
  for (const { i } of direct) {
    const p = PINS[i];
    const candidates = PINS.map((pin, j) => ({ pin, j }))
      .filter(({ pin, j }) => standing[j] && !down.has(j) && Math.abs(pin.y - (p.y - ROW_GAP)) < 0.001 && Math.abs(pin.x - p.x) <= HIT_RADIUS)
      .map(({ pin, j }) => ({ j, dx: Math.abs(pin.x - p.x), pin }));
    if (!candidates.length) continue;
    const minDx = Math.min(...candidates.map(c => c.dx));
    const tied = candidates.filter(c => c.dx === minDx);
    let pick;
    if (tied.length === 1) pick = tied[0];
    else if (bias === 'right') pick = tied.sort((x, y) => y.pin.x - x.pin.x)[0];
    else pick = tied.sort((x, y) => x.pin.x - y.pin.x)[0];
    down.add(pick.j);
    chained.push(pick.j);
  }
  return { path, direct: direct.map(d => d.i), chained, down: [...down] };
}

export function createBowling() {
  return {
    version: 1, rack: 0,
    racks: Array.from({ length: RACKS }, () => ({ down: Array(PINS.length).fill(false), shots: 0, direct: 0, chained: 0, bonus: 0, score: 0 })),
    results: [], total: 0, phase: 'aim',
  };
}
export function rackScore(rack) {
  const pins = rack.down.filter(Boolean).length;
  return pins + rack.bonus;
}
export function roll(state, angleDeg, d) {
  if (state.phase !== 'aim' || state.rack >= RACKS) return { ok: false };
  const rack = state.racks[state.rack];
  const standing = rack.down.map(v => !v);
  const { path, direct, chained, down } = resolveRoll(angleDeg, d, standing);
  const firstShot = rack.shots === 0;
  const before = rack.down.filter(Boolean).length;
  for (const i of down) rack.down[i] = true;
  rack.shots += 1;
  rack.direct += direct.length;
  rack.chained += chained.length;
  const nowDown = rack.down.filter(Boolean).length;
  const newPins = nowDown - before;
  const cleared = nowDown === PINS.length;
  if (cleared && firstShot) rack.bonus = 2;
  rack.score = rackScore(rack);
  const result = { ok: true, rack: state.rack, shot: rack.shots, path, direct, chained,
    newPins, cleared, bonus: cleared && firstShot ? 2 : 0, shotScore: newPins + (cleared && firstShot ? 2 : 0) };
  state.results.push(result);
  state.total = state.racks.reduce((sum, r) => sum + rackScore(r), 0);
  if (cleared || rack.shots >= SHOTS_PER_RACK) {
    state.rack += 1;
    if (state.rack >= RACKS) state.phase = 'done';
  }
  return { ...result, rackDone: cleared || rack.shots >= SHOTS_PER_RACK, done: state.phase === 'done' };
}
export { MAX_DRAG, MAX_ANGLE, MIN_DRAG, aimFromDrag, simulateShot, FIELD };
