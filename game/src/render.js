// Everything the eye sees, drawn on canvas: the starfield, the worlds, the
// ship, the particles and the minimap. The HUD numbers live in the DOM;
// this file only paints the sky.
import { WORLD, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_DOCK = 'dock';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';

export function createCamera() {
  return { x: 0, y: 0, zoom: 1, shake: 0 };
}

function fitZoom(view) {
  return Math.max(0.55, Math.min(view.w / 1200, view.h / 850, 1.15));
}

function toScreen(cam, view, x, y) {
  return {
    x: view.w / 2 + (x - cam.x) * cam.zoom,
    y: view.h / 2 + (y - cam.y) * cam.zoom,
  };
}

function label(ctx, text, x, y, size, color, weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function offscreen(s, r, view, pad) {
  return s.x < -r - pad || s.x > view.w + r + pad || s.y < -r - pad || s.y > view.h + r + pad;
}

function paintNebulae(ctx, state, cam, view) {
  for (const n of state.nebulae) {
    const sx = (n.x - cam.x) * 0.25 + view.w / 2;
    const sy = (n.y - cam.y) * 0.25 + view.h / 2;
    const r = n.r * 0.25 * cam.zoom;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    circle(ctx, sx, sy, r);
    ctx.fill();
  }
}

function paintStars(ctx, state, cam, view, now) {
  for (const s of state.stars) {
    const par = 0.35 + s.layer * 0.22;
    const sx = view.w / 2 + (s.x - cam.x * par) * cam.zoom;
    const sy = view.h / 2 + (s.y - cam.y * par) * cam.zoom;
    if (sx < -4 || sx > view.w + 4 || sy < -4 || sy > view.h + 4) continue;
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(now / 700 + s.tw);
    ctx.fillStyle = s.layer === 2 ? '#cfe4ff' : '#ffffff';
    circle(ctx, sx, sy, s.r * cam.zoom);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintPlanet(ctx, state, cam, view, p, now) {
  const s = toScreen(cam, view, p.x, p.y);
  const r = p.radius * cam.zoom;
  if (offscreen(s, r, view, 80)) return;
  if (p.ring) {
    ctx.strokeStyle = 'rgba(232, 185, 106, 0.55)';
    ctx.lineWidth = Math.max(2, 7 * cam.zoom);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, r * 1.7, r * 0.42, -0.35, 0, TAU);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.35, r * 0.1, s.x, s.y, r);
  g.addColorStop(0, p.color);
  g.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = g;
  circle(ctx, s.x, s.y, r);
  ctx.fill();
  // Night side.
  ctx.fillStyle = 'rgba(3, 6, 16, 0.35)';
  circle(ctx, s.x + r * 0.25, s.y + r * 0.2, r * 0.85);
  ctx.fill();
  // Survey ring.
  ctx.strokeStyle = p.surveyed ? PALETTE.cyan : 'rgba(255, 180, 84, 0.75)';
  ctx.lineWidth = p.surveyed ? 2 : 1.5;
  ctx.setLineDash(p.surveyed ? [] : [6, 6]);
  circle(ctx, s.x, s.y, r + 10 * cam.zoom);
  ctx.stroke();
  ctx.setLineDash([]);
  label(ctx, p.surveyed ? `✓ ${p.name}` : p.name, s.x, s.y - r - 18 * cam.zoom,
    Math.max(12, 13 * cam.zoom), p.surveyed ? PALETTE.cyan : PALETTE.ink);
  // Scan progress arc while surveying.
  const ship = state.ship;
  if (ship.scanTarget === p && ship.scanProgress > 0) {
    ctx.strokeStyle = PALETTE.cyan;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 18 * cam.zoom, -Math.PI / 2,
      -Math.PI / 2 + (ship.scanProgress / 1.2) * TAU);
    ctx.stroke();
    label(ctx, 'SCANNING…', s.x, s.y + r + 30, 12, PALETTE.cyan);
  }
  // Scoop shimmer on the gas giant.
  if (p.resource === 'gas' && ship.scooping) {
    ctx.strokeStyle = `rgba(110, 231, 255, ${0.4 + 0.3 * Math.sin(now / 120)})`;
    ctx.lineWidth = 3;
    circle(ctx, s.x, s.y, r + 26 * cam.zoom);
    ctx.stroke();
  }
}

function paintStation(ctx, state, cam, view) {
  const s = toScreen(cam, view, state.station.x, state.station.y);
  const r = state.station.radius * cam.zoom;
  ctx.fillStyle = '#1b2a4a';
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 2;
  circle(ctx, s.x, s.y, r);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.amber;
  circle(ctx, s.x, s.y, r * 0.35);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 180, 84, 0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU + 0.4;
    ctx.beginPath();
    ctx.moveTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r);
    ctx.lineTo(s.x + Math.cos(a) * (r + 12 * cam.zoom), s.y + Math.sin(a) * (r + 12 * cam.zoom));
    ctx.stroke();
  }
  label(ctx, 'KESTREL WAYSTATION', s.x, s.y - r - 16 * cam.zoom,
    Math.max(12, 13 * cam.zoom), PALETTE.amber);
}

function paintStar(ctx, state, cam, view, now) {
  const s = toScreen(cam, view, state.star.x, state.star.y);
  const r = state.star.radius * cam.zoom;
  const pulse = 1 + 0.02 * Math.sin(now / 500);
  const halo = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 3.2 * pulse);
  halo.addColorStop(0, 'rgba(255, 214, 140, 0.9)');
  halo.addColorStop(0.25, 'rgba(255, 170, 80, 0.45)');
  halo.addColorStop(1, 'rgba(255, 140, 60, 0)');
  ctx.fillStyle = halo;
  circle(ctx, s.x, s.y, r * 3.2 * pulse);
  ctx.fill();
  const core = ctx.createRadialGradient(s.x - r * 0.2, s.y - r * 0.2, 0, s.x, s.y, r);
  core.addColorStop(0, '#fff6d8');
  core.addColorStop(0.6, '#ffb454');
  core.addColorStop(1, '#e2603a');
  ctx.fillStyle = core;
  circle(ctx, s.x, s.y, r);
  ctx.fill();
  label(ctx, 'VELA PRIME — hot. Keep clear.', s.x, s.y - r * 1.15,
    Math.max(12, 13 * cam.zoom), '#ffd68c');
}

function paintAsteroids(ctx, state, cam, view, now) {
  for (const rock of state.asteroids) {
    const s = toScreen(cam, view, rock.x, rock.y);
    const r = rock.radius * cam.zoom;
    if (offscreen(s, r, view, 20)) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(rock.angle + now * 0.0001 * rock.spin);
    ctx.fillStyle = rock.depleted ? '#3a4358' : rock.mineable ? '#8a6f4d' : '#5a6478';
    ctx.strokeStyle = rock.mineable && !rock.depleted ? 'rgba(255, 180, 84, 0.8)' : 'rgba(160, 175, 205, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU;
      const rr = r * (0.75 + 0.25 * Math.sin(i * 2.7 + rock.angle));
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (rock.mineable && !rock.depleted) {
      label(ctx, '◆', s.x, s.y - r - 6, 11, PALETTE.amber, 400);
    }
  }
}

function paintAnomalies(ctx, state, cam, view, now) {
  for (const a of state.anomalies) {
    if (a.found) continue;
    const s = toScreen(cam, view, a.x, a.y);
    const pulse = 10 + 4 * Math.sin(now / 240);
    ctx.strokeStyle = `rgba(125, 255, 168, ${0.6 + 0.3 * Math.sin(now / 240)})`;
    ctx.lineWidth = 2;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-pulse / 2, -pulse / 2, pulse, pulse);
    ctx.restore();
    label(ctx, `? ${a.name}`, s.x, s.y - 20, 12, PALETTE.good);
  }
}

function paintShip(ctx, state, cam, view, now) {
  const ship = state.ship;
  const s = toScreen(cam, view, ship.x, ship.y);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const fl = 16 + 8 * Math.sin(now / 40) + Math.random() * 6;
    const g = ctx.createLinearGradient(-12, 0, -12 - fl, 0);
    g.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    g.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-12 - fl, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a survey skiff silhouette. It flashes while the grace window runs.
  ctx.fillStyle = ship.grace > 0 && Math.floor(now / 90) % 2 === 0 ? '#9fd8ff' : '#dfe8ff';
  ctx.strokeStyle = '#2b3a5c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.cyan;
  circle(ctx, 4, 0, 3.2);
  ctx.fill();
  ctx.restore();
  // Low-fuel blink under the ship.
  if (ship.fuel < 20 && Math.floor(now / 400) % 2 === 0) {
    label(ctx, 'LOW FUEL', s.x, s.y + 30, 12, PALETTE.danger, 700);
  }
}

function paintParticles(ctx, particles, cam, view) {
  for (const p of particles) {
    const s = toScreen(cam, view, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    circle(ctx, s.x, s.y, p.size * cam.zoom);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintNav(ctx, state, cam, view, nav) {
  if (!nav) return;
  const s = toScreen(cam, view, nav.x, nav.y);
  const ship = toScreen(cam, view, state.ship.x, state.ship.y);
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.5)';
  ctx.setLineDash([5, 7]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(s.x, s.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = PALETTE.cyan;
  circle(ctx, s.x, s.y, 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s.x - 15, s.y);
  ctx.lineTo(s.x + 15, s.y);
  ctx.moveTo(s.x, s.y - 15);
  ctx.lineTo(s.x, s.y + 15);
  ctx.stroke();
}

/** Paint one frame of the world. `view` is {w, h} in CSS pixels. */
export function drawWorld(ctx, state, cam, view, now, nav, particles) {
  cam.zoom = fitZoom(view);
  const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake : 0;
  const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake : 0;
  const c = { ...cam, x: cam.x + shakeX, y: cam.y + shakeY };
  const g = ctx.createRadialGradient(view.w / 2, view.h / 2, 0, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.75);
  g.addColorStop(0, PALETTE.spaceEdge);
  g.addColorStop(1, PALETTE.space);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
  paintNebulae(ctx, state, c, view);
  paintStars(ctx, state, c, view, now);
  paintStar(ctx, state, c, view, now);
  for (const p of state.planets) paintPlanet(ctx, state, c, view, p, now);
  paintStation(ctx, state, c, view);
  paintAsteroids(ctx, state, c, view, now);
  paintAnomalies(ctx, state, c, view, now);
  paintNav(ctx, state, c, view, nav);
  paintShip(ctx, state, c, view, now);
  paintParticles(ctx, particles, c, view);
}

/** The corner radar: the whole Expanse at a glance. */
export function drawMinimap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(5, 9, 20, 0.9)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.3)';
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  const sx = (x) => (x / WORLD.width) * w;
  const sy = (y) => (y / WORLD.height) * h;
  ctx.fillStyle = '#ffb454';
  circle(ctx, sx(state.star.x), sy(state.star.y), 5);
  ctx.fill();
  for (const p of state.planets) {
    ctx.fillStyle = p.surveyed ? PALETTE.cyan : '#e8eefc';
    circle(ctx, sx(p.x), sy(p.y), p.surveyed ? 3.5 : 3);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.amber;
  ctx.fillRect(sx(state.station.x) - 3, sy(state.station.y) - 3, 6, 6);
  for (const a of state.anomalies) {
    if (a.found) continue;
    ctx.fillStyle = PALETTE.good;
    ctx.fillRect(sx(a.x) - 2, sy(a.y) - 2, 4, 4);
  }
  const ship = state.ship;
  ctx.save();
  ctx.translate(sx(ship.x), sy(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
