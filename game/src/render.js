// Harbor Drift GP — rendering. Orange-and-cyan industrial port at dusk:
// deep ink water and concrete, cyan guide lights, orange hazard paint.
// Bloom is rationed to lamps, drift sparks and exhaust flames so the
// racing line always reads first. Everything is canvas paths; no images.

import {
  CENTERLINE, N, TRACK_WIDTH, SHORTCUT, SHORTCUT_WIDTH, ITEM_ROWS,
  BOOST_PADS, CONTAINERS, CRANES, LAMPS, BOATS, BOUNDS, pointAt, LAP_LENGTH,
} from './track.js';
import { DRIFT_TIERS, ITEMS } from './karts.js';

export const PALETTE = {
  ink: '#08131f', steel: '#24313b', cyan: '#35d6d0', orange: '#ff9e45',
  paper: '#eaf6f8', dim: '#8fb3bd',
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function traceCenterline(ctx, offset = 0) {
  ctx.beginPath();
  for (let i = 0; i <= N; i += 2) {
    const p = CENTERLINE[i % N];
    if (i === 0) ctx.moveTo(p[0], p[1] + offset); else ctx.lineTo(p[0], p[1] + offset);
  }
  ctx.closePath();
}

function drawGround(ctx, cam) {
  // Water base, then the concrete dock slab the circuit sits on.
  const grad = ctx.createLinearGradient(cam.x - 900, cam.y - 700, cam.x + 900, cam.y + 700);
  grad.addColorStop(0, '#0a1c2c'); grad.addColorStop(0.55, PALETTE.ink); grad.addColorStop(1, '#061019');
  ctx.fillStyle = grad;
  ctx.fillRect(cam.x - 1000, cam.y - 800, 2000, 1600);
  // Water shimmer streaks.
  ctx.strokeStyle = 'rgba(53,214,208,0.10)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = cam.y - 760 + ((i * 173) % 1520);
    const x = cam.x - 950 + ((i * 389 + Math.floor(cam.x / 7)) % 1900);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 60 + (i % 5) * 22, y); ctx.stroke();
  }
  // Dock slab.
  ctx.fillStyle = '#16232e';
  roundRect(ctx, BOUNDS.minX - 130, BOUNDS.minY - 130,
    BOUNDS.maxX - BOUNDS.minX + 260, BOUNDS.maxY - BOUNDS.minY + 260, 90);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,158,69,0.35)'; ctx.lineWidth = 5; ctx.stroke();
  // Concrete expansion joints.
  ctx.strokeStyle = 'rgba(143,179,189,0.07)'; ctx.lineWidth = 2;
  for (let x = Math.floor((cam.x - 1000) / 180) * 180; x < cam.x + 1000; x += 180) {
    ctx.beginPath(); ctx.moveTo(x, cam.y - 800); ctx.lineTo(x, cam.y + 800); ctx.stroke();
  }
  for (let y = Math.floor((cam.y - 800) / 180) * 180; y < cam.y + 800; y += 180) {
    ctx.beginPath(); ctx.moveTo(cam.x - 1000, y); ctx.lineTo(cam.x + 1000, y); ctx.stroke();
  }
  for (const boat of BOATS) {
    ctx.save(); ctx.translate(boat.x, boat.y); ctx.rotate(boat.angle);
    ctx.fillStyle = '#1d303d';
    roundRect(ctx, -120, -26, 240, 52, 20); ctx.fill();
    ctx.fillStyle = '#2c4657'; roundRect(ctx, -90, -18, 130, 36, 8); ctx.fill();
    ctx.fillStyle = PALETTE.orange; ctx.fillRect(52, -6, 40, 12);
    ctx.fillStyle = 'rgba(234,246,248,0.8)';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-70 + i * 26, 0, 3.4, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}

function drawContainers(ctx) {
  for (const c of CONTAINERS) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.angle);
    for (let level = 0; level < c.stack; level++) {
      const lift = level * 7;
      ctx.fillStyle = `hsl(${c.hue} 42% ${20 + level * 6}%)`;
      roundRect(ctx, -52 + lift * 0.4, -20 - lift, 104, 40, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(8,19,31,0.55)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(234,246,248,0.13)'; ctx.lineWidth = 2;
      for (let x = -40; x <= 40; x += 16) {
        ctx.beginPath(); ctx.moveTo(x + lift * 0.4, -18 - lift); ctx.lineTo(x + lift * 0.4, 18 - lift); ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawCranes(ctx, time) {
  for (const crane of CRANES) {
    ctx.save(); ctx.translate(crane.x, crane.y); ctx.rotate(crane.angle);
    ctx.lineCap = 'round';
    // Four legs with cross-bracing, drawn as a proper gantry frame.
    ctx.strokeStyle = '#46687c'; ctx.lineWidth = 12;
    for (const [lx, ly] of [[-86, -64], [86, -64], [-86, 64], [86, 64]]) {
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx * 0.72, ly * 0.72); ctx.stroke();
      ctx.fillStyle = '#2c4657';
      ctx.beginPath(); ctx.arc(lx, ly, 11, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(70,104,124,0.8)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-86, -64); ctx.lineTo(86, 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(86, -64); ctx.lineTo(-86, 64); ctx.stroke();
    // Boom across the top with a hanging container load.
    ctx.strokeStyle = PALETTE.orange; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(-128, 0); ctx.lineTo(168, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,217,174,0.85)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-128, -6); ctx.lineTo(168, -6); ctx.stroke();
    const sway = Math.sin(time * 0.6 + crane.x) * 14;
    ctx.strokeStyle = 'rgba(234,246,248,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(118, 0); ctx.lineTo(118 + sway, 58); ctx.stroke();
    ctx.fillStyle = '#27566b';
    roundRect(ctx, 118 + sway - 44, 58, 88, 36, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(53,214,208,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(234,246,248,0.16)';
    for (let x = -32; x <= 32; x += 16) {
      ctx.beginPath(); ctx.moveTo(118 + sway + x, 60); ctx.lineTo(118 + sway + x, 92); ctx.stroke();
    }
    // Operator cab + warning beacon.
    ctx.fillStyle = '#1d303d';
    roundRect(ctx, -34, -24, 52, 40, 6); ctx.fill();
    ctx.fillStyle = 'rgba(53,214,208,0.75)';
    roundRect(ctx, -28, -18, 40, 16, 4); ctx.fill();
    const blink = (Math.sin(time * 3.2 + crane.y) > 0.2) ? 1 : 0.25;
    ctx.fillStyle = `rgba(255,90,70,${blink})`;
    ctx.beginPath(); ctx.arc(168, -12, 7, 0, 7); ctx.fill();
    ctx.restore();
  }
}

function drawTrack(ctx, time) {
  // Shortcut alley first (under the main ribbon at the joins).
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0d1a24'; ctx.lineWidth = SHORTCUT_WIDTH + 22;
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by); ctx.stroke();
  ctx.strokeStyle = '#2b3d49'; ctx.lineWidth = SHORTCUT_WIDTH;
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,158,69,0.75)'; ctx.lineWidth = 4; ctx.setLineDash([18, 16]);
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by); ctx.stroke();
  ctx.setLineDash([]);
  // "SHORTCUT" stencil at the entry.
  ctx.save();
  ctx.translate(SHORTCUT.ax, SHORTCUT.ay);
  ctx.rotate(Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax));
  ctx.fillStyle = 'rgba(255,158,69,0.85)';
  ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('SHORTCUT →', 66, 6);
  ctx.restore();

  // Kerbs: alternating orange / paper segments just outside the tarmac.
  for (let i = 0; i < N; i += 10) {
    const a = CENTERLINE[i], b = CENTERLINE[(i + 10) % N];
    ctx.strokeStyle = (i / 10) % 2 ? 'rgba(255,158,69,0.85)' : 'rgba(234,246,248,0.75)';
    ctx.lineWidth = TRACK_WIDTH + 20;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  // Tarmac.
  ctx.strokeStyle = '#22333f'; ctx.lineWidth = TRACK_WIDTH;
  traceCenterline(ctx); ctx.stroke();
  ctx.strokeStyle = 'rgba(234,246,248,0.05)'; ctx.lineWidth = TRACK_WIDTH - 46;
  traceCenterline(ctx); ctx.stroke();
  // Cyan guide line down the middle, dashed.
  ctx.strokeStyle = 'rgba(53,214,208,0.4)'; ctx.lineWidth = 4; ctx.setLineDash([26, 30]);
  traceCenterline(ctx); ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish checker band + gantry.
  const start = pointAt(0, 0);
  ctx.save(); ctx.translate(start.x, start.y); ctx.rotate(start.angle);
  const half = TRACK_WIDTH / 2;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#eaf6f8' : '#0a1620';
      ctx.fillRect(-11 + row * 11, -half + col * (TRACK_WIDTH / 12), 11, TRACK_WIDTH / 12);
    }
  }
  ctx.fillStyle = '#31485a';
  ctx.fillRect(-9, -half - 66, 18, 62); ctx.fillRect(-9, half + 4, 18, 62);
  ctx.fillStyle = PALETTE.steel;
  roundRect(ctx, -16, -half - 78, 32, TRACK_WIDTH + 156, 8); ctx.fill();
  ctx.strokeStyle = PALETTE.cyan; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.rotate(Math.PI / 2);
  ctx.fillStyle = PALETTE.paper; ctx.font = '800 30px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('HARBOR DRIFT GP', 0, 10);
  ctx.restore();
  ctx.restore();

  // Boost pads: pulsing orange chevrons.
  for (const pad of BOOST_PADS) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    const pulse = 0.65 + 0.35 * Math.sin(time * 6);
    ctx.fillStyle = `rgba(255,158,69,${0.24 * pulse})`;
    roundRect(ctx, -34, -52, 68, 104, 10); ctx.fill();
    ctx.strokeStyle = `rgba(255,158,69,${pulse})`; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-16 + i * 20, -30); ctx.lineTo(8 + i * 20, 0); ctx.lineTo(-16 + i * 20, 30);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Lamps: small cyan pools of light.
  for (const lamp of LAMPS) {
    const g = ctx.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 74);
    g.addColorStop(0, 'rgba(53,214,208,0.30)'); g.addColorStop(1, 'rgba(53,214,208,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 74, 0, 7); ctx.fill();
    ctx.fillStyle = '#c8fbfa';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 4, 0, 7); ctx.fill();
  }
}

function drawItemBoxes(ctx, time) {
  for (const box of ITEM_ROWS) {
    if (box.taken > 0) continue;
    const bob = Math.sin(time * 3 + box.x * 0.05) * 4;
    ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(time * 1.6 + box.y);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    g.addColorStop(0, 'rgba(53,214,208,0.5)'); g.addColorStop(1, 'rgba(53,214,208,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 34, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(13,42,54,0.92)';
    roundRect(ctx, -15, -15, 30, 30, 7); ctx.fill();
    ctx.strokeStyle = PALETTE.cyan; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = PALETTE.orange;
    ctx.font = '800 21px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
}

export function drawKart(ctx, kart, time, isGhost = false) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (isGhost) ctx.globalAlpha = 0.38;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(4, 7, 24, 14, kart.angle, 0, 7); ctx.fill();
  ctx.rotate(kart.angle);
  ctx.scale(1.28, 1.28);
  // Exhaust flame while boosting.
  if (kart.boostTime > 0 || kart.starTime > 0) {
    const flick = 16 + Math.random() * 20;
    const flame = ctx.createLinearGradient(-20, 0, -20 - flick - 16, 0);
    flame.addColorStop(0, '#fff3a6'); flame.addColorStop(0.4, PALETTE.orange); flame.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-19, -6); ctx.lineTo(-22 - flick, 0); ctx.lineTo(-19, 6); ctx.closePath(); ctx.fill();
  }
  // Wheels.
  ctx.fillStyle = '#0a1118';
  for (const [wx, wy] of [[13, -14], [13, 14], [-14, -15], [-14, 15]]) {
    roundRect(ctx, wx - 7, wy - 5, 14, 10, 4); ctx.fill();
  }
  // Body: nose, side pods, rear wing.
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(12, -11); ctx.lineTo(-16, -13); ctx.lineTo(-21, -7);
  ctx.lineTo(-21, 7); ctx.lineTo(-16, 13); ctx.lineTo(12, 11); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(8,19,31,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(10, -8); ctx.lineTo(2, -8); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#13222e';
  roundRect(ctx, -24, -16, 7, 32, 3); ctx.fill(); // rear wing
  ctx.fillStyle = kart.color; ctx.fillRect(-24, -16, 7, 5); ctx.fillRect(-24, 11, 7, 5);
  // Seat, steering wheel and driver: helmet in team colour, dark visor.
  ctx.fillStyle = '#13222e';
  ctx.beginPath(); ctx.ellipse(-5, 0, 10, 8.4, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#0a1118'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(7, 0, 4.2, -1.1, 1.1); ctx.stroke(); // wheel rim
  ctx.fillStyle = kart.isPlayer ? '#fff3e0' : kart.color;
  ctx.beginPath(); ctx.arc(-4, 0, 5.4, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(8,19,31,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#13222e';
  ctx.beginPath(); ctx.ellipse(-0.6, 0, 3.4, 5.2, 0, -1.25, 1.25); ctx.fill(); // visor
  ctx.fillStyle = kart.isPlayer ? PALETTE.orange : '#eaf6f8';
  ctx.fillRect(-9.6, -2, 6, 4); // helmet stripe
  ctx.restore();

  // Shield bubble / star halo (unrotated).
  if (kart.shieldTime > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y);
    const pulse = 1 + Math.sin(time * 7) * 0.05;
    ctx.strokeStyle = 'rgba(53,214,208,0.9)'; ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(53,214,208,0.13)';
    ctx.beginPath(); ctx.arc(0, 0, 34 * pulse, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(234,246,248,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 27 * pulse, time * 2, time * 2 + 2.2); ctx.stroke();
    ctx.restore();
  }
  if (kart.starTime > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y); ctx.rotate(time * 4);
    ctx.fillStyle = 'rgba(255,243,166,0.9)';
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(38, 4); ctx.lineTo(30, 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Name tag for rivals (and a marker over the player).
  ctx.save(); ctx.translate(kart.x, kart.y);
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  if (kart.isPlayer) {
    ctx.fillStyle = PALETTE.orange;
    ctx.beginPath();
    const bob = Math.sin(time * 5) * 3;
    ctx.moveTo(0, -34 + bob); ctx.lineTo(-8, -46 + bob); ctx.lineTo(8, -46 + bob); ctx.closePath(); ctx.fill();
  } else if (!isGhost && !kart.hideTag) {
    ctx.fillStyle = 'rgba(8,19,31,0.62)';
    const w = ctx.measureText(kart.name).width + 12;
    roundRect(ctx, -w / 2, -48, w, 18, 9); ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.fillText(kart.name, 0, -34);
  }
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHazards(ctx, state, time) {
  for (const peel of state.peels) {
    ctx.save(); ctx.translate(peel.x, peel.y); ctx.rotate(peel.angle);
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0.4, 2.6); ctx.arc(0, -4, 7, 2.6, 0.4, true); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,84,0,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  for (const shell of state.shells) {
    ctx.save(); ctx.translate(shell.x, shell.y);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    g.addColorStop(0, 'rgba(126,224,138,0.55)'); g.addColorStop(1, 'rgba(126,224,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#7ee08a';
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
    ctx.strokeStyle = '#eaf6f8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 6.5, time * 9, time * 9 + 4); ctx.stroke();
    ctx.restore();
  }
}

export function fmtTime(sec) {
  if (!Number.isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,19,31,0.72)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(53,214,208,0.35)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawMinimap(ctx, state, W) {
  const mw = 218, mh = 168, x = W - mw - 18, y = 18;
  panel(ctx, x, y, mw, mh);
  const sx = (mw - 28) / (BOUNDS.maxX - BOUNDS.minX);
  const sy = (mh - 28) / (BOUNDS.maxY - BOUNDS.minY);
  const scale = Math.min(sx, sy);
  const ox = x + mw / 2 - ((BOUNDS.minX + BOUNDS.maxX) / 2) * scale;
  const oy = y + mh / 2 - ((BOUNDS.minY + BOUNDS.maxY) / 2) * scale;
  ctx.strokeStyle = 'rgba(234,246,248,0.75)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= N; i += 6) {
    const p = CENTERLINE[i % N];
    const px = ox + p[0] * scale, py = oy + p[1] * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,158,69,0.8)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox + SHORTCUT.ax * scale, oy + SHORTCUT.ay * scale);
  ctx.lineTo(ox + SHORTCUT.bx * scale, oy + SHORTCUT.by * scale);
  ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.isPlayer ? PALETTE.orange : kart.color;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 6 : 4.4, 0, 7);
    ctx.fill();
    if (kart.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
}

function drawHud(ctx, state, W, H) {
  const player = state.player;
  // Position + lap, top-left.
  panel(ctx, 18, 18, 196, 108);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.orange;
  ctx.font = '800 54px system-ui, sans-serif';
  ctx.fillText(ORDINALS[player.position - 1] || `${player.position}`, 34, 76);
  ctx.fillStyle = PALETTE.paper; ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText(state.mode === 'timetrial' ? 'TIME TRIAL' : `LAP ${Math.min(player.lap, state.laps)}/${state.laps}`, 36, 108);
  // Timer, top-centre.
  panel(ctx, W / 2 - 150, 18, 300, 74);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.paper; ctx.font = '800 34px ui-monospace, monospace';
  ctx.fillText(fmtTime(state.raceTime), W / 2, 58);
  ctx.fillStyle = PALETTE.dim; ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(`BEST LAP ${fmtTime(player.bestLap)}`, W / 2, 82);
  drawMinimap(ctx, state, W);

  // Item slot, bottom-left.
  const ix = 18, iy = H - 118;
  panel(ctx, ix, iy, 100, 100);
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.color; ctx.font = '800 46px system-ui, sans-serif';
    ctx.fillText(item.icon, ix + 50, iy + 58);
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText(item.label, ix + 50, iy + 86);
  } else {
    ctx.fillStyle = 'rgba(143,179,189,0.5)'; ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText('?', ix + 50, iy + 60);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText('NO ITEM', ix + 50, iy + 86);
  }
  ctx.fillStyle = PALETTE.dim; ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('SPACE', ix + 50, iy - 8);

  // Speed + drift charge, bottom-right.
  const kmh = Math.round(Math.abs(player.speed) * 0.62);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.paper; ctx.font = '800 46px ui-monospace, monospace';
  ctx.fillText(String(kmh), W - 92, H - 44);
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('km/h', W - 26, H - 44);
  // Drift bar with tier ticks.
  const bw = 260, bx = W - bw - 26, by = H - 118;
  panel(ctx, bx - 14, by - 34, bw + 28, 62);
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(player.drifting ? `DRIFT — ${player.driftTier >= 0 ? DRIFT_TIERS[player.driftTier].name : 'CHARGING'}` : 'DRIFT CHARGE (SHIFT)', bx, by - 12);
  ctx.fillStyle = 'rgba(234,246,248,0.14)';
  roundRect(ctx, bx, by, bw, 14, 7); ctx.fill();
  const frac = Math.min(1, player.driftTime / DRIFT_TIERS[2].after);
  if (frac > 0) {
    const tierColor = player.driftTier >= 0 ? DRIFT_TIERS[player.driftTier].color : '#9fd8dc';
    ctx.fillStyle = tierColor;
    roundRect(ctx, bx, by, bw * frac, 14, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(8,19,31,0.8)';
  for (const tier of DRIFT_TIERS) {
    const tx = bx + bw * (tier.after / DRIFT_TIERS[2].after);
    ctx.fillRect(tx - 1.5, by, 3, 14);
  }
  if (player.onShortcut) {
    ctx.fillStyle = PALETTE.orange; ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SHORTCUT — HOLD YOUR LINE', W / 2, H - 36);
  }
}

function drawBanner(ctx, state, W, H) {
  if (!state.banner || state.time > state.banner.until) return;
  const remain = state.banner.until - state.time;
  ctx.save();
  ctx.globalAlpha = Math.min(1, remain * 2.4);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.banner.color || PALETTE.paper;
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 18;
  ctx.fillText(state.banner.text, W / 2, H * 0.30);
  if (state.banner.sub) {
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillText(state.banner.sub, W / 2, H * 0.30 + 42);
  }
  ctx.restore();
}

function drawCountdown(ctx, state, W, H) {
  const stage = Math.ceil(state.countdown); // 3,2,1 then GO handled by banner
  ctx.save();
  ctx.textAlign = 'center';
  // Gantry lights.
  const cx = W / 2, cy = 168;
  panel(ctx, cx - 108, cy - 34, 216, 68);
  for (let i = 0; i < 3; i++) {
    const lit = state.countdown <= 3 - i;
    ctx.fillStyle = lit ? '#ff5a46' : 'rgba(234,246,248,0.16)';
    ctx.beginPath(); ctx.arc(cx - 58 + i * 58, cy, 21, 0, 7); ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,90,70,0.25)';
      ctx.beginPath(); ctx.arc(cx - 58 + i * 58, cy, 32, 0, 7); ctx.fill();
    }
  }
  ctx.fillStyle = PALETTE.paper; ctx.font = '800 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 16;
  ctx.fillText(String(Math.max(1, stage)), cx, H * 0.42);
  ctx.restore();
}

function drawTitle(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(6,16,25,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.cyan; ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText('DUSK AT THE CONTAINER PORT · 8 KARTS · 3 LAPS', W / 2, 128);
  ctx.fillStyle = PALETTE.paper; ctx.font = '900 96px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(53,214,208,0.45)'; ctx.shadowBlur = 30;
  ctx.fillText('HARBOR DRIFT GP', W / 2, 226);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.orange; ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('DRIFT. CHARGE. TAKE THE LEAD.', W / 2, 282);
  const lines = [
    'WASD / arrows — drive        SHIFT — hold to drift, release for mini-turbo',
    'SPACE / click — use item        P pause · R restart · M mute',
    'Drift sparks: white → cyan → orange. Longer hold, bigger boost.',
    'The dockside shortcut saves time. It forgives nothing.',
  ];
  ctx.fillStyle = PALETTE.paper; ctx.font = '600 22px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 348 + i * 36));
  // Buttons (hit-tested in main.js with the same geometry).
  for (const btn of state.titleButtons) {
    ctx.fillStyle = btn.primary ? PALETTE.orange : 'rgba(36,49,59,0.92)';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 16); ctx.fill();
    ctx.strokeStyle = btn.primary ? '#ffd9ae' : PALETTE.cyan; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = btn.primary ? '#231203' : PALETTE.paper;
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 10);
  }
  if (Number.isFinite(state.storedBestLap)) {
    ctx.fillStyle = PALETTE.dim; ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillText(`Your best lap here: ${fmtTime(state.storedBestLap)} — the ghost remembers.`, W / 2, H - 44);
  }
}

function drawResults(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(6,16,25,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const player = state.player;
  ctx.fillStyle = PALETTE.orange; ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('3 LAPS. ONE BEST LAP TO BEAT.', W / 2, 96);
  ctx.fillStyle = PALETTE.paper; ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillText(player.position === 1 ? 'YOU WIN THE HARBOR!' : `FINISHED ${ORDINALS[player.position - 1].toUpperCase()}`, W / 2, 176);
  ctx.font = '700 25px system-ui, sans-serif'; ctx.fillStyle = PALETTE.cyan;
  ctx.fillText(`Total ${fmtTime(player.finishTime)}   ·   Best lap ${fmtTime(player.bestLap)}`, W / 2, 222);

  // Podium blocks for the top three.
  const sorted = [...state.karts].sort((a, b) => a.position - b.position);
  const heights = [158, 122, 104];
  const order = [1, 0, 2]; // 2nd, 1st, 3rd left to right
  order.forEach((rankIdx, slot) => {
    const kart = sorted[rankIdx];
    if (!kart) return;
    const bw = 190, bh = heights[rankIdx];
    const x = W / 2 + (slot - 1) * (bw + 26) - bw / 2;
    const y = 520 - bh;
    ctx.fillStyle = rankIdx === 0 ? 'rgba(255,158,69,0.9)' : 'rgba(36,49,59,0.95)';
    roundRect(ctx, x, y, bw, bh, 12); ctx.fill();
    ctx.strokeStyle = kart.color; ctx.lineWidth = 4; ctx.stroke();
    // Mini kart on top of the block.
    ctx.save();
    ctx.translate(x + bw / 2, y - 34); ctx.scale(1.5, 1.5);
    const ghostKart = { ...kart, x: 0, y: 0, angle: 0, shieldTime: 0, starTime: 0, boostTime: 0, isPlayer: false, hideTag: true };
    drawKart(ctx, ghostKart, state.time, false);
    ctx.restore();
    ctx.fillStyle = rankIdx === 0 ? '#231203' : PALETTE.paper;
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText(ORDINALS[rankIdx], x + bw / 2, y + 58);
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(kart.isPlayer ? 'YOU' : kart.name, x + bw / 2, y + 94);
  });

  // Full classification.
  ctx.font = '600 21px system-ui, sans-serif';
  sorted.forEach((kart, i) => {
    const y = 566 + i * 0; // single row summary under the podium
    void y;
    const x = W / 2 + (i - 3.5) * 148;
    ctx.fillStyle = kart.isPlayer ? PALETTE.orange : kart.color;
    ctx.fillText(`${i + 1}. ${kart.isPlayer ? 'YOU' : kart.name}`, x, 578);
  });
  ctx.fillStyle = PALETTE.paper; ctx.font = '700 23px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to race again', W / 2, 640);
}

export function draw(ctx, state, W, H) {
  const cam = state.camera;
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, cam);
  drawContainers(ctx);
  drawTrack(ctx, state.time);
  drawItemBoxes(ctx, state.time);
  drawHazards(ctx, state, state.time);
  if (state.ghostKart && state.phase === 'racing') drawKart(ctx, state.ghostKart, state.time, true);
  drawParticles(ctx, state.particles);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);
  drawCranes(ctx, state.time);
  ctx.restore();

  // Vignette.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(3,9,15,0.5)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  if (state.phase === 'title') { drawTitle(ctx, state, W, H); }
  else {
    if (state.phase !== 'results') drawHud(ctx, state, W, H);
    if (state.phase === 'countdown') drawCountdown(ctx, state, W, H);
    if (state.phase === 'paused') {
      ctx.fillStyle = 'rgba(6,16,25,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.fillStyle = PALETTE.paper;
      ctx.font = '900 64px system-ui, sans-serif';
      ctx.fillText('PAUSED', W / 2, H / 2 - 10);
      ctx.font = '600 23px system-ui, sans-serif'; ctx.fillStyle = PALETTE.dim;
      ctx.fillText('P resume · R restart · M mute', W / 2, H / 2 + 36);
    }
    if (state.phase === 'results') drawResults(ctx, state, W, H);
    drawBanner(ctx, state, W, H);
  }
  if (state.caption) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,19,31,0.66)';
    const w = ctx.measureText(state.caption).width;
    void w;
    ctx.font = '900 44px system-ui, sans-serif';
    const tw = ctx.measureText(state.caption).width + 64;
    roundRect(ctx, W / 2 - tw / 2, 104, tw, 68, 16); ctx.fill();
    ctx.strokeStyle = PALETTE.orange; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = PALETTE.paper;
    ctx.fillText(state.caption, W / 2, 150);
    ctx.restore();
  }
  if (state.muted) {
    ctx.fillStyle = PALETTE.dim; ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', W - 26, 206);
  }
}
