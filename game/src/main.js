// Harbor Drift GP — game state, input and the fixed-step race loop.
// Eight karts, three laps, one container-port circuit. Drift to charge a
// mini-turbo (white, cyan, orange), spend items by position, and decide
// whether the dockside shortcut is worth the risk. Time-trial mode races
// a ghost of your own best lap, kept in localStorage.

import {
  LAP_LENGTH, ITEM_ROWS, BOOST_PADS, pointAt, SHORTCUT,
} from './track.js';
import {
  PHYS, DRIFT_TIERS, RIVALS, makeKart, placeGrid, aiInput, stepKart,
  updateRubberBand, rollItem, applyHit, collideKarts,
} from './karts.js';
import { draw, fmtTime } from './render.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
canvas.width = W; canvas.height = H;

const audio = new KartAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
};

const state = {
  phase: 'title', // title | countdown | racing | paused | results
  mode: 'race', // race | timetrial
  laps: 3,
  time: 0,
  raceTime: 0,
  countdown: 0,
  karts: [],
  player: null,
  peels: [],
  shells: [],
  particles: [],
  banner: null,
  caption: null,
  muted: false,
  camera: { x: 0, y: 0, zoom: 1 },
  ghostKart: null,
  ghostSamples: null,
  lapSamples: [],
  sampleTimer: 0,
  storedBestLap: parseFloat(store.get('harbor-drift-best-lap')) || Infinity,
  titleButtons: [
    { id: 'race', label: '▶  RACE — 8 KARTS', x: W / 2 - 330, y: 516, w: 320, h: 68, primary: true },
    { id: 'timetrial', label: '◷  TIME TRIAL + GHOST', x: W / 2 + 10, y: 516, w: 320, h: 68, primary: false },
  ],
};
try {
  const ghost = JSON.parse(store.get('harbor-drift-ghost') || 'null');
  if (Array.isArray(ghost) && ghost.length > 20) state.ghostSamples = ghost;
} catch { state.ghostSamples = null; }

function banner(text, sub = '', color = null, secs = 1.6) {
  state.banner = { text, sub, color, until: state.time + secs };
}

function buildField(mode) {
  state.mode = mode;
  state.player = makeKart({ name: 'YOU', color: '#ff9e45', isPlayer: true });
  state.karts = mode === 'timetrial'
    ? [state.player]
    : [state.player, ...RIVALS.map((r) => makeKart({ name: r.name, color: r.color, skill: r.skill }))];
  placeGrid(state.karts);
  state.peels = [];
  state.shells = [];
  state.particles = [];
  for (const box of ITEM_ROWS) box.taken = 0;
  state.raceTime = 0;
  state.lapSamples = [];
  state.ghostKart = state.ghostSamples
    ? { ...makeKart({ name: 'GHOST', color: '#35d6d0' }), isPlayer: false }
    : null;
  snapCamera();
}

function startRace(mode) {
  buildField(mode);
  state.phase = 'countdown';
  state.countdown = 3.4;
  state.caption = null;
  audio.ensure();
}

function snapCamera() {
  const p = state.player;
  state.camera.x = p.x; state.camera.y = p.y; state.camera.zoom = 1.02;
}

// ---------- input ----------
const keys = new Set();
const touch = { left: false, right: false, gas: false, brake: false, drift: false };
let itemQueued = false;

addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  audio.ensure();
  if (e.code === 'Space') itemQueued = true;
  if (e.code === 'KeyM') { state.muted = !state.muted; audio.setMuted(state.muted); }
  if (e.code === 'KeyP' && (state.phase === 'racing' || state.phase === 'countdown')) state.phase = 'paused';
  else if (e.code === 'KeyP' && state.phase === 'paused') state.phase = state.countdown > 0 ? 'countdown' : 'racing';
  if (e.code === 'KeyR' && state.phase !== 'title') startRace(state.mode);
  if (e.code === 'Enter') {
    if (state.phase === 'title') startRace('race');
    else if (state.phase === 'results') startRace(state.mode);
  }
  if (e.code === 'KeyT' && state.phase === 'title') startRace('timetrial');
});
addEventListener('keyup', (e) => keys.delete(e.code));

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  const p = canvasPoint(e);
  if (state.phase === 'title') {
    for (const btn of state.titleButtons) {
      if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) {
        startRace(btn.id);
        return;
      }
    }
  } else if (state.phase === 'results') {
    startRace(state.mode);
  } else if (state.phase === 'racing') {
    itemQueued = true; // click anywhere spends the item
  }
});
for (const btn of document.querySelectorAll('[data-touch]')) {
  const name = btn.dataset.touch;
  const on = (e) => {
    e.preventDefault(); audio.ensure();
    if (name === 'item') itemQueued = true; else touch[name] = true;
  };
  const off = (e) => { e.preventDefault(); if (name !== 'item') touch[name] = false; };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('pointercancel', off);
}

function playerInput() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA') || touch.left;
  const right = keys.has('ArrowRight') || keys.has('KeyD') || touch.right;
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: keys.has('ArrowUp') || keys.has('KeyW') || touch.gas ? 1 : 0,
    brake: keys.has('ArrowDown') || keys.has('KeyS') || touch.brake ? 1 : 0,
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.drift,
  };
}

// ---------- items & hazards ----------
function useItem(kart) {
  if (!kart.item || kart.finished) return;
  const item = kart.item;
  kart.item = null;
  const events = [];
  if (item === 'boost') {
    kart.boostTime = Math.max(kart.boostTime, 1.2);
    kart.boostMul = 1.30;
    if (kart.isPlayer) audio.boost(2);
  } else if (item === 'shield') {
    kart.shieldTime = 4;
    if (kart.isPlayer) audio.shield();
  } else if (item === 'star') {
    kart.starTime = 3;
    kart.boostTime = Math.max(kart.boostTime, 3);
    kart.boostMul = Math.max(kart.boostMul, 1.16);
    if (kart.isPlayer) audio.star();
  } else if (item === 'banana') {
    state.peels.push({
      x: kart.x - Math.cos(kart.angle) * 34,
      y: kart.y - Math.sin(kart.angle) * 34,
      angle: kart.angle + 0.6, owner: kart.id, age: 0,
    });
    if (kart.isPlayer) banner('PEEL DROPPED', '', '#ffd84d', 0.8);
  } else if (item === 'shell') {
    const ahead = state.karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    state.shells.push({
      x: kart.x + Math.cos(kart.angle) * 36,
      y: kart.y + Math.sin(kart.angle) * 36,
      angle: kart.angle, speed: 390, life: 6, owner: kart.id,
      target: ahead || null,
    });
    if (kart.isPlayer) audio.shell();
  }
  handleEvents(events);
}

function burst(x, y, color, count = 14, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + Math.random() * 0.4, maxLife: 0.9,
      size: 2 + Math.random() * 3.4, color,
    });
  }
}

function handleEvents(events) {
  for (const ev of events) {
    const kart = ev.kart;
    if (ev.type === 'driftTier' && kart.isPlayer) {
      audio.tierUp(ev.tier);
      banner(DRIFT_TIERS[ev.tier].name, ev.tier === 2 ? 'RELEASE FOR THE BIG BOOST' : '', DRIFT_TIERS[ev.tier].color, 0.85);
    } else if (ev.type === 'boost') {
      burst(kart.x, kart.y, '#ff9e45', 10, 90);
      if (kart.isPlayer) audio.boost(ev.tier);
    } else if (ev.type === 'spin') {
      burst(kart.x, kart.y, '#ffd84d', 16, 110);
      if (kart.isPlayer) { audio.spin(); banner('SPUN OUT!', '', '#ff5a46', 1.1); }
    } else if (ev.type === 'shieldBlock') {
      burst(kart.x, kart.y, '#35d6d0', 18, 140);
      if (kart.isPlayer) { audio.shieldBlock(); banner('SHIELD BLOCKED IT', 'HOLD YOUR LINE', '#35d6d0', 1.2); }
    } else if (ev.type === 'driftLost' && kart.isPlayer) {
      banner('CHARGE LOST', 'OFF THE TARMAC', '#8fb3bd', 0.8);
    }
  }
}

// ---------- race logic ----------
function updatePositions() {
  const sorted = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
}

function completeLap(kart) {
  const lapTime = state.raceTime - kart.lapStart;
  kart.lastLap = lapTime;
  if (kart.lap >= 1 && lapTime > 5) {
    if (lapTime < kart.bestLap) kart.bestLap = lapTime;
    if (kart.isPlayer) {
      if (lapTime < state.storedBestLap) {
        state.storedBestLap = lapTime;
        store.set('harbor-drift-best-lap', String(lapTime));
        if (state.lapSamples.length > 20) {
          state.ghostSamples = state.lapSamples;
          store.set('harbor-drift-ghost', JSON.stringify(state.lapSamples));
        }
        banner('NEW BEST LAP!', fmtTime(lapTime), '#ff9e45', 1.8);
      } else if (kart.lap < state.laps) {
        banner(`LAP ${kart.lap + 1}`, `last ${fmtTime(lapTime)}`, null, 1.4);
      }
      audio.lap();
    }
  }
  kart.lapStart = state.raceTime;
  if (kart.isPlayer) state.lapSamples = [];
  kart.lap += 1;
  if (kart.lap > state.laps && !kart.finished) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    if (kart.isPlayer) finishRace();
  }
}

function finishRace() {
  updatePositions();
  state.phase = 'results';
  audio.finish();
  const p = state.player;
  for (let i = 0; i < 90; i++) {
    burst(p.x + (Math.random() - 0.5) * 300, p.y + (Math.random() - 0.5) * 200,
      ['#ff9e45', '#35d6d0', '#ffd84d', '#eaf6f8'][i % 4], 2, 160);
  }
}

const STEP = 1 / 60;
function stepRace(dt) {
  const events = [];
  const player = state.player;
  const raceProgress = Math.max(0, Math.min(1, player.progress / (LAP_LENGTH * state.laps)));

  for (const kart of state.karts) {
    updateRubberBand(kart, player.progress, raceProgress, dt);
    let input;
    if (kart.isPlayer) {
      input = playerInput();
      if (itemQueued) { useItem(kart); }
    } else {
      input = aiInput(kart, dt);
      if (kart.item) {
        kart.itemTimer -= dt;
        if (kart.itemTimer <= 0) useItem(kart);
      }
    }
    if (kart.finished) input = { steer: 0, throttle: 0, brake: 1, drift: false };
    stepKart(kart, input, dt, events);

    // Drift sparks from the rear wheels, coloured by charge tier.
    if (kart.drifting) {
      const color = kart.driftTier >= 0 ? DRIFT_TIERS[kart.driftTier].color : '#cfe8ec';
      for (const side of [-13, 13]) {
        const wx = kart.x - Math.cos(kart.angle) * 16 - Math.sin(kart.angle) * side;
        const wy = kart.y - Math.sin(kart.angle) * 16 + Math.cos(kart.angle) * side;
        state.particles.push({
          x: wx, y: wy,
          vx: -kart.vx * 0.25 + (Math.random() - 0.5) * 70,
          vy: -kart.vy * 0.25 + (Math.random() - 0.5) * 70,
          life: 0.32 + Math.random() * 0.25, maxLife: 0.55,
          size: 2 + Math.random() * 3 + (kart.driftTier === 2 ? 1.6 : 0), color,
        });
      }
    }
    if (kart.boostTime > 0 && Math.random() < 0.7) {
      state.particles.push({
        x: kart.x - Math.cos(kart.angle) * 26, y: kart.y - Math.sin(kart.angle) * 26,
        vx: -kart.vx * 0.4 + (Math.random() - 0.5) * 40,
        vy: -kart.vy * 0.4 + (Math.random() - 0.5) * 40,
        life: 0.3, maxLife: 0.3, size: 3.4, color: '#ff9e45',
      });
    }

    // Item boxes.
    if (!kart.item && !kart.finished) {
      for (const box of ITEM_ROWS) {
        if (box.taken > 0) continue;
        if ((box.x - kart.x) ** 2 + (box.y - kart.y) ** 2 < 32 * 32) {
          box.taken = 6;
          kart.item = rollItem(kart.position);
          kart.itemTimer = 1 + Math.random() * 2.4;
          burst(box.x, box.y, '#35d6d0', 12, 100);
          if (kart.isPlayer) {
            audio.pickup();
            banner(kart.item.toUpperCase() + '!', 'SPACE TO USE', '#35d6d0', 0.9);
          }
          break;
        }
      }
    }
    // Boost pads.
    for (const pad of BOOST_PADS) {
      if ((pad.x - kart.x) ** 2 + (pad.y - kart.y) ** 2 < 48 * 48 && kart.boostTime <= 0) {
        kart.boostTime = 0.8; kart.boostMul = 1.28;
        if (kart.isPlayer) audio.boost(1);
      }
    }
    // Lap completion: 13 checkpoints in order per lap.
    if (kart.checkpointsHit >= kart.lap * 13 && kart.progress > (kart.lap - 1) * LAP_LENGTH + LAP_LENGTH * 0.5) {
      completeLap(kart);
      if (state.phase !== 'racing') return;
    }
  }
  itemQueued = false;

  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      collideKarts(state.karts[i], state.karts[j], events);
    }
  }

  // Peels.
  for (const peel of state.peels) {
    peel.age += dt;
    for (const kart of state.karts) {
      if (peel.age < 0.8 && kart.id === peel.owner) continue;
      if ((peel.x - kart.x) ** 2 + (peel.y - kart.y) ** 2 < 24 * 24) {
        const result = applyHit(kart, events);
        if (result !== 'ignored') peel.dead = true;
      }
    }
  }
  state.peels = state.peels.filter((p) => !p.dead && p.age < 45);

  // Shells home on the kart ahead of whoever fired them.
  for (const shell of state.shells) {
    shell.life -= dt;
    if (shell.target && !shell.target.finished) {
      const want = Math.atan2(shell.target.y - shell.y, shell.target.x - shell.x);
      let da = Math.atan2(Math.sin(want - shell.angle), Math.cos(want - shell.angle));
      shell.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, da));
    }
    shell.x += Math.cos(shell.angle) * shell.speed * dt;
    shell.y += Math.sin(shell.angle) * shell.speed * dt;
    if (Math.random() < 0.8) {
      state.particles.push({
        x: shell.x, y: shell.y, vx: 0, vy: 0, life: 0.28, maxLife: 0.28, size: 3, color: '#7ee08a',
      });
    }
    for (const kart of state.karts) {
      if (kart.id === shell.owner && shell.life > 5.4) continue;
      if ((shell.x - kart.x) ** 2 + (shell.y - kart.y) ** 2 < 27 * 27) {
        const result = applyHit(kart, events);
        if (result !== 'ignored') shell.life = 0;
      }
    }
  }
  state.shells = state.shells.filter((s) => s.life > 0);
  for (const box of ITEM_ROWS) if (box.taken > 0) box.taken -= dt;

  handleEvents(events);
  updatePositions();

  // Ghost recording / playback.
  state.sampleTimer -= dt;
  if (state.sampleTimer <= 0) {
    state.sampleTimer = 0.12;
    state.lapSamples.push([Math.round(player.x), Math.round(player.y), Math.round(player.angle * 100) / 100]);
  }
  if (state.ghostKart && state.ghostSamples) {
    const t = state.raceTime - player.lapStart;
    const idx = Math.min(state.ghostSamples.length - 1, Math.floor(t / 0.12));
    const sample = state.ghostSamples[idx];
    if (sample) {
      state.ghostKart.x = sample[0]; state.ghostKart.y = sample[1]; state.ghostKart.angle = sample[2];
    }
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateCamera(dt) {
  const cam = state.camera;
  if (state.phase === 'title') {
    const p = pointAt((state.time * 130) % LAP_LENGTH, 0);
    cam.x += (p.x - cam.x) * Math.min(1, dt * 1.4);
    cam.y += (p.y - cam.y) * Math.min(1, dt * 1.4);
    cam.zoom += (0.82 - cam.zoom) * Math.min(1, dt * 2);
    return;
  }
  const player = state.player;
  const lead = 0.42;
  const tx = player.x + player.vx * lead;
  const ty = player.y + player.vy * lead;
  const k = Math.min(1, dt * 4.2);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  const speedFrac = Math.min(1, Math.abs(player.speed) / PHYS.topSpeed);
  const targetZoom = 1.06 - speedFrac * 0.17;
  cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 2.4);
}

// ---------- screenshot staging (?shot=...) ----------
// Deterministic real-game scenes for the entry screenshots: the same
// renderer and state the player sees, posed at the four story beats.
function stageShot(name) {
  buildField('race');
  state.phase = 'racing';
  const player = state.player;
  const rivals = state.karts.slice(1);
  const place = (kart, s, lat, extra = {}) => {
    const p = pointAt(s, lat);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle + (extra.slip || 0);
    kart.s = ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
    kart.hint = p.index; kart.progress = s;
    kart.speed = extra.speed ?? 235;
    kart.vx = Math.cos(p.angle) * kart.speed;
    kart.vy = Math.sin(p.angle) * kart.speed;
    Object.assign(kart, extra.props || {});
  };

  if (name === 'drift') {
    // Gantry-crane hairpin, orange-tier drift, rivals alongside.
    const s = LAP_LENGTH * 0.725;
    place(player, s, 26, { slip: 0.5, props: { drifting: true, driftTime: 2.2, driftTier: 2, lap: 2, position: 3, item: 'shield' } });
    place(rivals[0], s + 66, -48, { props: { position: 2 } });
    place(rivals[1], s - 58, -30, { slip: 0.34, props: { position: 4, drifting: true, driftTime: 1.4, driftTier: 1 } });
    place(rivals[2], s + 150, 40, { props: { position: 1 } });
    place(rivals[3], s - 150, 52, { props: { position: 5 } });
    place(rivals[4], s - 230, -52, { props: { position: 6 } });
    place(rivals[5], s + 240, -10, { props: { position: 7 } });
    place(rivals[6], s - 330, 10, { props: { position: 8 } });
    state.raceTime = 74.6;
    player.bestLap = 41.8;
    state.caption = 'DRIFT. CHARGE. TAKE THE LEAD.';
    for (let i = 0; i < 70; i++) {
      const back = i * 7;
      state.particles.push({
        x: player.x - Math.cos(player.angle) * (16 + back * 0.7) + (Math.random() - 0.5) * 26,
        y: player.y - Math.sin(player.angle) * (16 + back * 0.7) + (Math.random() - 0.5) * 26,
        vx: 0, vy: 0, life: 0.55 - i * 0.008, maxLife: 0.55,
        size: 3 + Math.random() * 4, color: i < 30 ? '#ff9e45' : i < 52 ? '#35d6d0' : '#f4fbff',
      });
    }
  } else if (name === 'shortcut') {
    // Inside the dockside alley, stealing the overtake.
    const mx = SHORTCUT.ax + (SHORTCUT.bx - SHORTCUT.ax) * 0.52;
    const my = SHORTCUT.ay + (SHORTCUT.by - SHORTCUT.ay) * 0.52;
    const ang = Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax);
    Object.assign(player, {
      x: mx, y: my, angle: ang, speed: 248, lap: 3, position: 2,
      onShortcut: true, item: 'boost', boostTime: 0.7, boostMul: 1.3,
      vx: Math.cos(ang) * 248, vy: Math.sin(ang) * 248, driftTime: 0, drifting: false,
    });
    place(rivals[0], LAP_LENGTH * 0.952, -34, { props: { position: 1 } });
    place(rivals[1], LAP_LENGTH * 0.918, 44, { props: { position: 3 } });
    place(rivals[2], LAP_LENGTH * 0.895, -20, { props: { position: 4 } });
    place(rivals[3], LAP_LENGTH * 0.87, 30, { props: { position: 5 } });
    place(rivals[4], LAP_LENGTH * 0.845, -40, { props: { position: 6 } });
    place(rivals[5], LAP_LENGTH * 0.82, 12, { props: { position: 7 } });
    place(rivals[6], LAP_LENGTH * 0.795, -8, { props: { position: 8 } });
    state.raceTime = 112.3;
    player.bestLap = 40.9;
    state.caption = 'RISK THE SHORTCUT. STEAL THE OVERTAKE.';
  } else if (name === 'shield') {
    // Shield up, peel on the line ahead, shell coming in behind.
    const s = LAP_LENGTH * 0.40;
    place(player, s, -8, { props: { lap: 2, position: 1, shieldTime: 3.2, item: 'banana' } });
    place(rivals[0], s - 96, 42, { props: { position: 2 } });
    place(rivals[1], s - 190, -44, { props: { position: 3 } });
    place(rivals[2], s + 210, 30, { props: { position: 4 } });
    place(rivals[3], s - 300, 8, { props: { position: 5 } });
    place(rivals[4], s + 330, -36, { props: { position: 6 } });
    place(rivals[5], s - 420, -18, { props: { position: 7 } });
    place(rivals[6], s + 460, 16, { props: { position: 8 } });
    const peelAt = pointAt(s + 92, 6);
    state.peels.push({ x: peelAt.x, y: peelAt.y, angle: 0.8, owner: -1, age: 3 });
    const peel2 = pointAt(s + 150, -38);
    state.peels.push({ x: peel2.x, y: peel2.y, angle: 2.1, owner: -1, age: 3 });
    state.shells.push({
      x: player.x - Math.cos(player.angle) * 128, y: player.y - Math.sin(player.angle) * 128 + 26,
      angle: player.angle, speed: 390, life: 4, owner: -1, target: player,
    });
    state.raceTime = 63.8;
    player.bestLap = 41.2;
    state.caption = 'SHIELD THE HIT. HOLD YOUR LINE.';
    burst(player.x, player.y, '#35d6d0', 12, 120);
  } else if (name === 'finish') {
    const s = LAP_LENGTH * 0.995;
    place(player, s, -20, { props: { lap: 3, position: 1, finished: true, finishTime: 121.4, bestLap: 39.7, boostTime: 0.6 } });
    rivals.forEach((rival, i) => {
      place(rival, s - 70 - i * 64, i % 2 ? 42 : -46, { props: { position: i + 2, lap: 3 } });
    });
    state.raceTime = 121.4;
    state.phase = 'results';
    for (let i = 0; i < 70; i++) {
      state.particles.push({
        x: player.x + (Math.random() - 0.5) * 560, y: player.y + (Math.random() - 0.5) * 320,
        vx: 0, vy: 0, life: 0.9, maxLife: 0.9, size: 2.6 + Math.random() * 3,
        color: ['#ff9e45', '#35d6d0', '#ffd84d', '#eaf6f8'][i % 4],
      });
    }
  } else if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.2;
    state.caption = '8 KARTS. ONE HARBOR.';
  }
  snapCamera();
  state.camera.zoom = 0.94;
  if (name === 'finish') state.camera.zoom = 0.9;
}

// ---------- main loop ----------
buildField('race');
if (shot) stageShot(shot);

let last = performance.now();
let accumulator = 0;
let countBeepStage = 4;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shot) {
    // Posed scene: render the same frame the screenshot driver captures.
    draw(ctx, state, W, H);
    return;
  }
  state.time += dt;

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const stage = Math.ceil(state.countdown);
    if (stage < countBeepStage && stage >= 1) { audio.count(false); countBeepStage = stage; }
    if (state.countdown <= 0) {
      state.phase = 'racing';
      countBeepStage = 4;
      audio.count(true);
      banner('GO!', 'DRIFT THE HAIRPIN · MIND THE SHORTCUT', '#7ee08a', 1.3);
      for (const kart of state.karts) kart.lapStart = 0;
    }
  } else if (state.phase === 'racing') {
    accumulator += dt;
    while (accumulator >= STEP && state.phase === 'racing') {
      state.raceTime += STEP;
      stepRace(STEP);
      accumulator -= STEP;
    }
  }
  if (state.phase !== 'paused') updateParticles(dt);
  updateCamera(dt);
  audio.update(
    state.player.speed / PHYS.topSpeed,
    state.player.drifting,
    state.phase === 'racing' || state.phase === 'countdown',
  );
  draw(ctx, state, W, H);
}
requestAnimationFrame(frame);
