// Harbor Drift GP — kart physics, drift charging, AI rivals and items.
// Every kart, player or AI, runs the same fixed-step physics. The AI gets
// no teleport and no hidden grip: only a capped rubber-band (below) and
// honest mistakes, so a position lost is a position you can win back.

import {
  LAP_LENGTH, TRACK_WIDTH, pointAt, bendAhead, surfaceAt, checkpointAt,
} from './track.js';

// --- Handling constants (units are world pixels, speeds per second) ---
export const PHYS = {
  topSpeed: 262,        // flat-out on tarmac
  accel: 152,
  brake: 302,
  coastDrag: 42,        // lifting off
  offRoadDrag: 190,     // extra drag on the dock concrete
  offRoadCap: 0.42,     // off-road top speed as a fraction of topSpeed
  steerRate: 2.1,       // radians per second at full lock, scaled by speed
  driftSteerMul: 1.18,  // extra rotation while drifting
  driftKeep: 0.96,      // speed kept the moment a drift starts
  driftDrag: 24,        // gentle bleed while holding a drift
  driftMinSpeed: 0.45,  // fraction of topSpeed needed to start a drift
  driftMinSteer: 0.35,
  driftHoldTime: 0.18,  // hold drift+steer this long before it bites
};

// Three drift charge tiers: hold longer, release for a bigger mini-turbo.
// Sparks run white -> cyan -> orange so the tier reads at a glance.
export const DRIFT_TIERS = [
  { after: 0.6, boostTime: 0.45, boostMul: 1.12, color: '#f4fbff', name: 'SPARK' },
  { after: 1.2, boostTime: 0.75, boostMul: 1.18, color: '#35d6d0', name: 'CHARGED' },
  { after: 2.0, boostTime: 1.05, boostMul: 1.24, color: '#ff9e45', name: 'ORANGE!' },
];

export const ITEMS = {
  boost: { label: 'TURBO', color: '#ff9e45', icon: '»' },
  shield: { label: 'SHIELD', color: '#35d6d0', icon: '◯' },
  banana: { label: 'PEEL', color: '#ffd84d', icon: '◠' },
  shell: { label: 'SHELL', color: '#7ee08a', icon: '◎' },
  star: { label: 'STAR', color: '#fff3a6', icon: '★' },
};

// Item odds tilt by race position: leaders defend, tail-enders get tools
// to climb. Rows are [boost, shield, banana, shell, star].
const ITEM_TABLE = [
  [0.18, 0.34, 0.38, 0.08, 0.02], // 1st
  [0.26, 0.26, 0.28, 0.16, 0.04],
  [0.32, 0.20, 0.20, 0.22, 0.06],
  [0.36, 0.16, 0.14, 0.26, 0.08],
  [0.38, 0.12, 0.10, 0.30, 0.10],
  [0.40, 0.10, 0.08, 0.30, 0.12],
  [0.42, 0.08, 0.06, 0.30, 0.14],
  [0.44, 0.06, 0.04, 0.30, 0.16], // 8th
];
export function rollItem(position, rand = Math.random) {
  const row = ITEM_TABLE[Math.max(0, Math.min(7, position - 1))];
  let r = rand();
  const keys = ['boost', 'shield', 'banana', 'shell', 'star'];
  for (let i = 0; i < keys.length; i++) { r -= row[i]; if (r <= 0) return keys[i]; }
  return 'boost';
}

export const RIVALS = [
  { name: 'MARA', color: '#35d6d0', skill: 1.00 },
  { name: 'JUNIPER', color: '#7ee08a', skill: 0.99 },
  { name: 'OTTO', color: '#ffd84d', skill: 0.98 },
  { name: 'VESK', color: '#c792ff', skill: 0.975 },
  { name: 'PIP', color: '#ff7d9c', skill: 0.965 },
  { name: 'SABLE', color: '#9db4c8', skill: 0.955 },
  { name: 'RUE', color: '#ff5a46', skill: 0.945 },
];

let kartSeq = 0;
export function makeKart({ name, color, isPlayer = false, skill = 1 }) {
  kartSeq += 1;
  return {
    id: kartSeq, name, color, isPlayer, skill,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    hint: -1, s: 0, lat: 0, onRoad: true, onShortcut: false,
    progress: 0, lap: 1, nextCheckpoint: 1, checkpointsHit: 0,
    position: 8, finished: false, finishTime: 0,
    driftHeld: 0, drifting: false, driftTime: 0, driftDir: 0, driftTier: -1,
    boostTime: 0, boostMul: 1, shieldTime: 0, starTime: 0,
    spinTime: 0, protectTime: 0, item: null, itemTimer: 0,
    aiOffset: 0, aiOffsetTarget: 0, aiThink: 0, aiError: 0, aiErrorTimer: 0,
    aiDriftTimer: 0, aiDriftDir: 0,
    rubberTop: 1, rubberAccel: 1, lapStart: 0, bestLap: Infinity, lastLap: 0,
    sparkSeed: Math.random() * 10,
  };
}

// Place the field on the grid. The player starts 6th of 8: close enough to
// fight, far enough that the first lap is a climb, not a procession.
export function placeGrid(karts) {
  // Player slots in 6th: five rivals ahead, two behind.
  const rivals = karts.filter((k) => !k.isPlayer);
  const player = karts.find((k) => k.isPlayer);
  const order = player
    ? [...rivals.slice(0, 5), player, ...rivals.slice(5)]
    : rivals;
  order.forEach((kart, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    const s = -40 - row * 64;
    const p = pointAt(s, col === 0 ? -44 : 44);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = 0; kart.vy = 0; kart.speed = 0;
    kart.hint = p.index; kart.s = ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
    kart.progress = s; kart.lap = 1; kart.nextCheckpoint = 1;
    kart.position = i + 1; kart.finished = false;
    kart.drifting = false; kart.driftTime = 0; kart.driftTier = -1;
    kart.boostTime = 0; kart.shieldTime = 0; kart.starTime = 0;
    kart.spinTime = 0; kart.item = null; kart.bestLap = Infinity;
  });
  return order;
}

// Capped rubber-banding. A 120-unit dead zone, full effect at 800 units,
// at most ±3% top speed and ±6% acceleration, smoothed over 1.5 s, and
// halved over the final 10% of the race so finishes stay honest.
export function updateRubberBand(kart, playerProgress, raceProgress, dt) {
  if (kart.isPlayer) { kart.rubberTop = 1; kart.rubberAccel = 1; return; }
  const gap = playerProgress - kart.progress; // >0: AI behind the player
  const mag = Math.max(0, Math.min(1, (Math.abs(gap) - 120) / 680));
  const fade = raceProgress > 0.9 ? 0.5 : 1;
  const sign = gap > 0 ? 1 : -1;
  const targetTop = 1 + sign * mag * 0.03 * fade;
  const targetAccel = 1 + sign * mag * 0.06 * fade;
  const k = Math.min(1, dt / 1.5);
  kart.rubberTop += (targetTop - kart.rubberTop) * k;
  kart.rubberAccel += (targetAccel - kart.rubberAccel) * k;
}

// AI driving: aim at a lookahead point on the centreline with a personal
// lateral offset, brake for the bend ahead, drift the long corners.
// Reaction delay (350-650 ms) and 1-2 line errors per lap keep them human.
export function aiInput(kart, dt, rand = Math.random) {
  kart.aiThink -= dt;
  if (kart.aiThink <= 0) {
    kart.aiThink = 0.35 + rand() * 0.3;
    kart.aiOffsetTarget = (rand() * 2 - 1) * (TRACK_WIDTH / 2 - 46);
    if (rand() < 0.012) { // a genuine mistake: run wide for a moment
      kart.aiError = (rand() < 0.5 ? -1 : 1) * (TRACK_WIDTH / 2 - 18);
      kart.aiErrorTimer = 0.9 + rand() * 0.7;
    }
  }
  kart.aiErrorTimer -= dt;
  const wantOffset = kart.aiErrorTimer > 0 ? kart.aiError : kart.aiOffsetTarget;
  kart.aiOffset += (wantOffset - kart.aiOffset) * Math.min(1, dt * 1.6);

  const lookahead = 90 + kart.speed * 0.55;
  const target = pointAt(kart.s + lookahead, kart.aiOffset);
  let da = Math.atan2(target.y - kart.y, target.x - kart.x) - kart.angle;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  const steer = Math.max(-1, Math.min(1, da * 2.1));

  const bend = bendAhead(kart.s, 300);
  const cornerSpeed = PHYS.topSpeed * Math.max(0.42, 1 - bend * 0.52) * kart.skill;
  const throttle = kart.speed < cornerSpeed ? 1 : 0;
  const brake = kart.speed > cornerSpeed * 1.14 ? 1 : 0;
  // Commit to a drift on the long corners: turn in hard and hold it for
  // about a second, the same input a player makes, so rivals visibly
  // charge their sparks and cash the mini-turbo on exit too.
  if (kart.aiDriftTimer <= 0 && bend > 0.55 && kart.speed > PHYS.topSpeed * 0.58 && Math.abs(da) > 0.12 && Math.abs(kart.lat) < 62) {
    kart.aiDriftTimer = 0.55 + (kart.skill - 0.94) * 4;
    kart.aiDriftDir = Math.sign(da);
  }
  kart.aiDriftTimer -= dt;
  const drift = kart.aiDriftTimer > 0 && kart.speed > PHYS.topSpeed * 0.42 && Math.abs(kart.lat) < 84;
  const finalSteer = drift
    ? kart.aiDriftDir * Math.max(Math.abs(steer), 0.62)
    : steer;
  return { steer: finalSteer, throttle: drift ? 1 : throttle, brake: drift ? 0 : brake, drift, useItem: false };
}

// One fixed physics step. `input` = {steer -1..1, throttle, brake, drift}.
// Events are pushed into `events` for sound/particles: driftTier, boost,
// wall, spinEnd. Returns nothing; mutates the kart.
export function stepKart(kart, input, dt, events) {
  const top = PHYS.topSpeed * kart.skill * kart.rubberTop
    * (kart.boostTime > 0 ? kart.boostMul : 1)
    * (kart.starTime > 0 ? 1.16 : 1)
    * (kart.onRoad ? 1 : PHYS.offRoadCap);

  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.angle += dt * 9;
    kart.speed = Math.max(0, kart.speed - 260 * dt);
    if (kart.spinTime <= 0 && events) events.push({ type: 'spinEnd', kart });
  } else {
    // Drift entry: fast enough, steering hard enough, held long enough.
    const wantsDrift = input.drift && Math.abs(input.steer) > PHYS.driftMinSteer
      && kart.speed > PHYS.topSpeed * PHYS.driftMinSpeed && kart.onRoad;
    if (!kart.drifting) {
      kart.driftHeld = wantsDrift ? kart.driftHeld + dt : 0;
      if (kart.driftHeld >= PHYS.driftHoldTime) {
        kart.drifting = true;
        kart.driftDir = Math.sign(input.steer);
        kart.driftTime = kart.driftHeld; // charge counts from turn-in
        kart.driftTier = -1;
        kart.speed *= PHYS.driftKeep;
      }
    }
    if (kart.drifting) {
      if (!input.drift || kart.speed < PHYS.topSpeed * 0.3) {
        // Release: cash the charge in as a mini-turbo.
        if (kart.driftTier >= 0) {
          const tier = DRIFT_TIERS[kart.driftTier];
          kart.boostTime = Math.max(kart.boostTime, tier.boostTime);
          kart.boostMul = tier.boostMul;
          if (events) events.push({ type: 'boost', kart, tier: kart.driftTier });
        }
        kart.drifting = false; kart.driftTime = 0; kart.driftTier = -1; kart.driftHeld = 0;
      } else {
        kart.driftTime += dt;
        kart.speed = Math.max(0, kart.speed - PHYS.driftDrag * dt);
        let tier = -1;
        DRIFT_TIERS.forEach((t, i) => { if (kart.driftTime >= t.after) tier = i; });
        if (tier > kart.driftTier) {
          kart.driftTier = tier;
          if (events) events.push({ type: 'driftTier', kart, tier });
        }
      }
    }

    const speedFrac = Math.min(1, kart.speed / (PHYS.topSpeed * 0.62));
    const steerAuthority = PHYS.steerRate * (0.35 + 0.65 * speedFrac)
      * (kart.drifting ? PHYS.driftSteerMul : 1);
    // While drifting, steering into the slide tightens it; counter-steering
    // opens the line up without cancelling the charge.
    const steerInput = kart.drifting
      ? (Math.sign(input.steer) === kart.driftDir
        ? kart.driftDir * (0.42 + 0.38 * Math.abs(input.steer))
        : kart.driftDir * 0.22)
      : input.steer;
    if (kart.speed > 4 || input.throttle) {
      kart.angle += steerInput * steerAuthority * dt * (input.brake && kart.speed < 30 ? -0.6 : 1);
    }

    if (input.throttle) {
      kart.speed += PHYS.accel * kart.rubberAccel * dt * (kart.speed < top ? 1 : 0.25);
    } else if (input.brake) {
      kart.speed -= PHYS.brake * dt;
      if (kart.speed < -70) kart.speed = -70; // gentle reverse
    } else {
      kart.speed -= Math.sign(kart.speed) * Math.min(Math.abs(kart.speed), PHYS.coastDrag * dt);
    }
    if (!kart.onRoad && kart.speed > 0) kart.speed -= PHYS.offRoadDrag * dt * 0.35;
    if (kart.speed > top) kart.speed = Math.max(top, kart.speed - 240 * dt);
    if (kart.boostTime > 0) kart.boostTime -= dt;
  }

  // Velocity blends toward the kart's nose; drifting keeps a slip angle.
  const grip = kart.drifting ? 3.2 : 9;
  const tx = Math.cos(kart.angle) * kart.speed;
  const ty = Math.sin(kart.angle) * kart.speed;
  const blend = Math.min(1, grip * dt);
  kart.vx += (tx - kart.vx) * blend;
  kart.vy += (ty - kart.vy) * blend;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Track position, lap progress and checkpoints.
  const surf = surfaceAt(kart.x, kart.y, kart.hint);
  kart.hint = surf.index;
  kart.lat = surf.lat;
  const wasOnRoad = kart.onRoad;
  kart.onRoad = surf.onRoad;
  kart.onShortcut = surf.onShortcut;
  let ds = surf.s - kart.s;
  if (ds > LAP_LENGTH / 2) ds -= LAP_LENGTH;
  if (ds < -LAP_LENGTH / 2) ds += LAP_LENGTH;
  // The shortcut legitimately advances arc length faster than ground speed,
  // but cap it so cutting across the infield never fakes progress.
  const cap = Math.max(30, Math.abs(kart.speed) * dt * 2.6);
  ds = Math.max(-cap, Math.min(cap, ds));
  kart.s = surf.s;
  kart.progress += ds;
  if (wasOnRoad && !kart.onRoad && kart.drifting) {
    kart.drifting = false; kart.driftTime = 0; kart.driftTier = -1; // wall/off cancels charge
    if (events) events.push({ type: 'driftLost', kart });
  }
  // Checkpoints in order; the shortcut may legitimately skip one, but a
  // jump of more than three (cutting across the infield) counts for none.
  const cp = checkpointAt(kart.s);
  const ahead = (cp - kart.nextCheckpoint + 13) % 13;
  if (ahead <= 2) {
    kart.checkpointsHit += ahead + 1;
    kart.nextCheckpoint = (cp + 1) % 13;
  }
  if (kart.shieldTime > 0) kart.shieldTime -= dt;
  if (kart.starTime > 0) kart.starTime -= dt;
  if (kart.protectTime > 0) kart.protectTime -= dt;
}

// Apply a hit (banana / shell / star contact). Shield or star shrugs it
// off; a landed hit spins the kart and drops speed to 55%.
export function applyHit(kart, events) {
  if (kart.protectTime > 0 || kart.spinTime > 0) return 'ignored';
  if (kart.starTime > 0) return 'star';
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    kart.protectTime = 1;
    if (events) events.push({ type: 'shieldBlock', kart });
    return 'blocked';
  }
  kart.spinTime = 0.65;
  kart.speed *= 0.55;
  kart.drifting = false; kart.driftTime = 0; kart.driftTier = -1;
  kart.protectTime = 1.65;
  if (events) events.push({ type: 'spin', kart });
  return 'spun';
}

// Kart-to-kart contact: a soft shove apart; a star kart bowls rivals over.
export function collideKarts(a, b, events) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (d2 > 34 * 34 || d2 === 0) return;
  const d = Math.sqrt(d2), push = (34 - d) / 2;
  const nx = dx / d, ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  if (a.starTime > 0 && b.starTime <= 0) applyHit(b, events);
  if (b.starTime > 0 && a.starTime <= 0) applyHit(a, events);
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    a.vx += nx * rel * 0.4; a.vy += ny * rel * 0.4;
    b.vx -= nx * rel * 0.4; b.vy -= ny * rel * 0.4;
  }
}
