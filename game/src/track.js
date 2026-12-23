// Harbor Drift GP — the circuit.
// A closed Catmull-Rom centreline through a working container port at dusk:
// gantry-crane hairpin, container S-bends, a waterside sweep and the main
// straight. One narrow technical shortcut cuts the final corner: it saves
// roughly two-thirds of a second, has no boost pad, and punishes a wide entry.

export const TRACK_WIDTH = 196;
export const SHORTCUT_WIDTH = 74;

// Control points, counter-clockwise from the start/finish straight.
// Scaled so the centreline runs about 6,800 units: a clean lap takes
// roughly 38-44 seconds, long enough for drift charges to matter.
const CONTROL = [
  [0, 640], [620, 640], [1080, 600], [1400, 420], [1520, 120],
  [1400, -220], [1080, -380], [720, -300], [470, -520], [120, -560],
  [-240, -440], [-460, -160], [-430, 180], [-300, 470], [-140, 600],
].map(([x, y]) => [x * 1.28, y * 1.28]);

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const SAMPLES_PER_SEGMENT = 56;
export const CENTERLINE = [];
for (let i = 0; i < CONTROL.length; i++) {
  const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
  const p1 = CONTROL[i];
  const p2 = CONTROL[(i + 1) % CONTROL.length];
  const p3 = CONTROL[(i + 2) % CONTROL.length];
  for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
    CENTERLINE.push(catmull(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
  }
}
export const N = CENTERLINE.length;

// Cumulative arc length at each sample, plus total lap length.
export const ARC = new Float64Array(N + 1);
for (let i = 1; i <= N; i++) {
  const a = CENTERLINE[i - 1], b = CENTERLINE[i % N];
  ARC[i] = ARC[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
}
export const LAP_LENGTH = ARC[N];

// Unit tangent / normal at a sample index.
export function frameAt(i) {
  const a = CENTERLINE[(i - 2 + N) % N], b = CENTERLINE[(i + 2) % N];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return { tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len };
}

// Point at arc distance s (wraps), offset laterally by `lat`.
export function pointAt(s, lat = 0) {
  let d = ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
  let lo = 0, hi = N;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ARC[mid + 1] < d) lo = mid + 1; else hi = mid; }
  const i = lo % N, f = frameAt(i), p = CENTERLINE[i];
  return { x: p[0] + f.nx * lat, y: p[1] + f.ny * lat, angle: Math.atan2(f.ty, f.tx), index: i };
}

// Curvature ahead: how sharply the centreline turns over the next `span` units.
export function bendAhead(s, span = 260) {
  const a = pointAt(s), b = pointAt(s + span * 0.5), c = pointAt(s + span);
  let d1 = b.angle - a.angle, d2 = c.angle - b.angle;
  const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
  return Math.abs(wrap(d1)) + Math.abs(wrap(d2));
}

// Nearest centreline sample to (x, y), searching a window around `hint`.
// Returns sample index, arc distance s, lateral offset and distance.
export function nearest(x, y, hint = -1) {
  let best = 0, bestD = Infinity;
  const consider = (i) => {
    const p = CENTERLINE[i];
    const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint >= 0) {
    for (let k = -90; k <= 90; k++) consider((hint + k + N) % N);
  } else {
    for (let i = 0; i < N; i += 4) consider(i);
    const coarse = best;
    for (let k = -6; k <= 6; k++) consider((coarse + k + N) % N);
  }
  const f = frameAt(best), p = CENTERLINE[best];
  const lat = (x - p[0]) * f.nx + (y - p[1]) * f.ny;
  const along = (x - p[0]) * f.tx + (y - p[1]) * f.ty;
  return { index: best, s: ARC[best] + along, lat, dist: Math.sqrt(bestD) };
}

// The shortcut: a straight dockside alley from the inside of the final
// corner back onto the start straight. Entry/exit sit inside one checkpoint
// interval, so taking it never skips a checkpoint.
export const SHORTCUT = (() => {
  // Entry just after checkpoint 11 begins, exit on the start straight:
  // the alley cuts the whole final corner (about 0.67 s at top speed) without ever
  // skipping a checkpoint.
  const entry = pointAt(LAP_LENGTH * 0.78, 36);
  const exit = pointAt(LAP_LENGTH * 0.995, -16);
  return { ax: entry.x, ay: entry.y, bx: exit.x, by: exit.y };
})();

export function shortcutDistance(x, y) {
  const { ax, ay, bx, by } = SHORTCUT;
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
}

// Is this point on drivable tarmac (main circuit or the shortcut alley)?
export function surfaceAt(x, y, hint = -1) {
  const near = nearest(x, y, hint);
  const onMain = Math.abs(near.lat) <= TRACK_WIDTH / 2;
  const onShortcut = shortcutDistance(x, y) <= SHORTCUT_WIDTH / 2;
  return { ...near, onRoad: onMain || onShortcut, onShortcut: onShortcut && !onMain };
}

// 13 checkpoints evenly spaced by arc length; a lap only counts when every
// checkpoint has been crossed in order.
export const CHECKPOINTS = 13;
export function checkpointAt(s) {
  const d = ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
  return Math.floor((d / LAP_LENGTH) * CHECKPOINTS) % CHECKPOINTS;
}

// Item box rows: five boxes across the road at four places on the lap.
export const ITEM_ROWS = [0.16, 0.42, 0.66, 0.88].map((frac) => {
  const s = LAP_LENGTH * frac;
  return [-0.72, -0.36, 0, 0.36, 0.72].map((latFrac) => {
    const p = pointAt(s, latFrac * (TRACK_WIDTH / 2 - 22));
    return { x: p.x, y: p.y, s, taken: 0 };
  });
}).flat();

// Boost pads on the waterside sweep exit and the S-bend exit.
export const BOOST_PADS = [0.30, 0.58].map((frac) => {
  const p = pointAt(LAP_LENGTH * frac, 0);
  return { x: p.x, y: p.y, angle: p.angle };
});

// Deterministic harbour dressing: container stacks, cranes, lamps, boats.
// Placed by hand-tuned anchors so nothing sits on the racing surface.
function seeded(seed) {
  let v = seed >>> 0;
  return () => { v = (v * 1664525 + 1013904223) >>> 0; return v / 4294967296; };
}
const rand = seeded(20261223);
export const CONTAINERS = [];
for (let i = 0; i < 130; i++) {
  const s = rand() * LAP_LENGTH;
  const side = rand() < 0.5 ? -1 : 1;
  const lat = side * (TRACK_WIDTH / 2 + 70 + rand() * 260);
  const p = pointAt(s, lat);
  if (shortcutDistance(p.x, p.y) < 120) continue;
  CONTAINERS.push({
    x: p.x, y: p.y, angle: p.angle + (rand() < 0.5 ? 0 : Math.PI / 2),
    hue: [186, 28, 205, 150, 12, 220][Math.floor(rand() * 6)],
    stack: 1 + Math.floor(rand() * 3),
  });
}
export const CRANES = [0.70, 0.78, 0.06].map((frac, i) => {
  const p = pointAt(LAP_LENGTH * frac, i === 2 ? -260 : 300);
  return { x: p.x, y: p.y, angle: p.angle };
});
export const LAMPS = [];
for (let i = 0; i < 44; i++) {
  const p = pointAt((i / 44) * LAP_LENGTH, (i % 2 ? 1 : -1) * (TRACK_WIDTH / 2 + 26));
  LAMPS.push({ x: p.x, y: p.y });
}
export const BOATS = [
  { x: 2280, y: 380, angle: 0.4 }, { x: 2370, y: -160, angle: -0.2 },
  { x: -980, y: 980, angle: 1.2 }, { x: 1150, y: 1260, angle: 0.1 },
];

// World bounds for the minimap.
export const BOUNDS = (() => {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const [x, y] of CENTERLINE) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX: minX - 160, minY: minY - 160, maxX: maxX + 160, maxY: maxY + 160 };
})();
