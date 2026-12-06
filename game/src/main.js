// Voidlight Surveyor: the loop, the screens and the HUD wiring.
// Rules live in world.js, drawing in render.js, sound in audio.js; this file
// only runs the game and talks to the page.
import { createWorld, step, buyUpgrade, MISSION_SECONDS } from './world.js';
import { SHIP, UPGRADES } from './config.js';
import {
  createCamera, drawWorld, drawMinimap,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_DOCK, SCREEN_OVER, SCREEN_WIN,
} from './render.js';
import { createInput, touchNav } from './input.js';
import * as sfx from './audio.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const minimap = $('minimap');
const probe = $('probe');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '20261206');
const shotName = params.get('shot');
const FIXED_STEP = 1 / 60;
const DEFAULT_SEED = 20261206;

const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message || e.error)));

let world = createWorld(seed);
let screen = SCREEN_TITLE;
let best = 0;
let cam = createCamera();
let particles = [];
let navTarget = null;
let lastLogShown = 0;
let scanSoundAt = 0;
let shakeUntil = 0;

const input = createInput(canvas, (sx, sy) => {
  const z = cam.zoom;
  return {
    x: cam.x + (sx - canvas.clientWidth / 2) / z,
    y: cam.y + (sy - canvas.clientHeight / 2) / z,
  };
});

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function fmtTime(s) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function setBar(el, frac, dangerAt) {
  el.style.width = `${Math.max(0, Math.min(100, frac * 100))}%`;
  el.classList.toggle('low', frac < dangerAt);
}

function spawnBurst(x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.6 + Math.random() * 0.5, maxLife: 1.1,
      size: 2 + Math.random() * 3, color,
    });
  }
}

function hintForShip() {
  const ship = world.ship;
  const near = (x, y, r) => Math.hypot(ship.x - x, ship.y - y) < r;
  if (near(world.station.x, world.station.y, SHIP.dockRange)) {
    return world.surveyedCount >= 8 ? 'Press E — dock home and finish!' : 'Press E — dock: refuel, patch, upgrade';
  }
  for (const p of world.planets) {
    if (!p.surveyed && near(p.x, p.y, p.radius + SHIP.surveyRange)) return `Hold E — scan ${p.name}`;
  }
  for (const a of world.anomalies) {
    if (!a.found && near(a.x, a.y, SHIP.anomalyRange)) return `Press E — read ${a.name}`;
  }
  for (const r of world.asteroids) {
    if (r.mineable && !r.depleted && near(r.x, r.y, r.radius + SHIP.mineRange)) return 'Press E — mine this rock';
  }
  if (ship.scooping) return 'Scooping fuel from Vaporis…';
  if (ship.fuel < 20) return 'LOW FUEL — reach Vaporis or the waystation';
  return 'W A D / arrows to fly · click sky to set a course · E to interact';
}

function refreshLog() {
  if (world.log.length === lastLogShown) return;
  lastLogShown = world.log.length;
  const logEl = $('log');
  logEl.innerHTML = '';
  for (const line of world.log.slice(-5)) {
    const li = document.createElement('li');
    li.textContent = line;
    logEl.appendChild(li);
  }
  $('last-event').textContent = world.log[world.log.length - 1] || '';
}

function updateHud() {
  const ship = world.ship;
  $('hull-num').textContent = `${Math.ceil(ship.hull)} / ${ship.maxHull}`;
  $('fuel-num').textContent = `${Math.ceil(ship.fuel)} / ${ship.maxFuel}`;
  setBar($('hull-bar'), ship.hull / ship.maxHull, 0.3);
  setBar($('fuel-bar'), ship.fuel / ship.maxFuel, 0.25);
  $('score').textContent = String(world.score);
  $('timer').textContent = fmtTime(world.timeLeft);
  $('timer').classList.toggle('low', world.timeLeft < 60);
  $('surveyed').textContent = `${world.surveyedCount} / 8`;
  $('res-alloy').textContent = String(ship.alloy);
  $('res-ice').textContent = String(ship.ice);
  $('res-bio').textContent = String(ship.bio);
  $('res-crystal').textContent = String(ship.crystal);
  $('res-gas').textContent = String(Math.floor(ship.gas));
  $('speed').textContent = `${Math.round(Math.hypot(ship.vx, ship.vy))} m/s`;
  $('hint-action').textContent = hintForShip();
  refreshLog();
  drawMinimap(minimap, world);
}

function show(id) {
  for (const el of document.querySelectorAll('.overlay')) el.classList.add('hidden');
  if (id) $(id).classList.remove('hidden');
}

function fillEnd(won) {
  $('end-title').textContent = won ? 'MISSION COMPLETE' : 'MISSION FAILED';
  $('end-title').classList.toggle('good', won);
  $('end-title').classList.toggle('bad', !won);
  const reason = won
    ? 'All 8 worlds charted. The Vela Expanse is on the map — and you came home.'
    : world.loseReason === 'time'
      ? 'The mission clock hit zero before you docked home.'
      : world.loseReason === 'stranded'
        ? 'Out of fuel, adrift, with no rescue in reach.'
        : 'Hull breached. The Vela claims another surveyor.';
  $('end-reason').textContent = reason;
  $('end-score').textContent = String(world.score);
  $('end-surveyed').textContent = `${world.surveyedCount} / 8`;
  $('end-time').textContent = fmtTime(MISSION_SECONDS - world.timeLeft);
  $('end-best').textContent = String(Math.max(best, world.score));
  if (won) sfx.winFanfare();
  else sfx.loseDrone();
}

function renderDock() {
  $('dock-alloy').textContent = String(world.ship.alloy);
  for (const key of Object.keys(UPGRADES)) {
    const btn = $(`up-${key}`);
    const def = UPGRADES[key];
    btn.disabled = world.upgrades[key] || world.ship.alloy < def.cost;
    btn.querySelector('.up-name').textContent = def.name;
    btn.querySelector('.up-desc').textContent = world.upgrades[key] ? 'Installed' : `${def.desc} — ${def.cost} alloy`;
  }
}

function setScreen(next) {
  screen = next;
  if (next === SCREEN_TITLE) show('title-screen');
  else if (next === SCREEN_PAUSE) show('pause-screen');
  else if (next === SCREEN_DOCK) { show('dock-screen'); renderDock(); }
  else if (next === SCREEN_OVER) { fillEnd(false); show('end-screen'); }
  else if (next === SCREEN_WIN) { fillEnd(true); show('end-screen'); }
  else show(null);
}

function startGame() {
  world = createWorld(seed === DEFAULT_SEED ? (Math.random() * 1e9) | 0 : seed);
  particles = [];
  navTarget = null;
  lastLogShown = 0;
  cam = createCamera();
  cam.x = world.ship.x;
  cam.y = world.ship.y;
  setScreen(SCREEN_PLAY);
  sfx.unlockAudio();
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev === 'hit') {
      sfx.hitThud();
      spawnBurst(world.ship.x, world.ship.y, '#ffb454', 14, 160);
      shakeUntil = performance.now() + 180;
    } else if (ev === 'surveyed') {
      sfx.surveyDone();
      spawnBurst(world.ship.x, world.ship.y, '#6ee7ff', 18, 120);
    } else if (ev === 'mined') {
      sfx.mineClink();
      spawnBurst(world.ship.x, world.ship.y, '#ffb454', 8, 90);
    } else if (ev === 'anomaly') {
      sfx.surveyDone();
    } else if (ev === 'docked') {
      sfx.dockClunk();
      if (world.status === 'playing') setScreen(SCREEN_DOCK);
    } else if (ev === 'lowfuel') {
      sfx.alarm();
    } else if (ev === 'won') {
      setScreen(SCREEN_WIN);
    } else if (ev === 'lost') {
      setScreen(SCREEN_OVER);
    }
  }
}

function frameInput() {
  // Keyboard steering cancels a mouse course.
  if (input.thrust || input.turn !== 0 || input.brake) navTarget = null;
  if (input.pressed.has('nav')) {
    navTarget = input.nav;
    input.pressed.delete('nav');
  }
  const touch = touchNav(input, {
    x: canvas.clientWidth / 2 + (world.ship.x - cam.x) * cam.zoom,
    y: canvas.clientHeight / 2 + (world.ship.y - cam.y) * cam.zoom,
  });
  let nav = navTarget;
  if (touch) {
    const z = cam.zoom;
    nav = {
      x: cam.x + (touch.x - canvas.clientWidth / 2) / z,
      y: cam.y + (touch.y - canvas.clientHeight / 2) / z,
    };
  }
  return {
    thrust: input.thrust, turn: input.turn, brake: input.brake,
    interact: input.interact || false, nav,
  };
}

function handleGlobalKeys() {
  if (input.pressed.has('mute')) {
    input.pressed.delete('mute');
    sfx.toggleMute();
    $('mute-btn').textContent = sfx.isMuted() ? 'Sound: off' : 'Sound: on';
  }
  if (input.pressed.has('restart')) {
    input.pressed.delete('restart');
    startGame();
    return true;
  }
  if (input.pressed.has('pause')) {
    input.pressed.delete('pause');
    if (screen === SCREEN_PLAY) setScreen(SCREEN_PAUSE);
    else if (screen === SCREEN_PAUSE) setScreen(SCREEN_PLAY);
  }
  if (input.pressed.has('confirm') && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
    input.pressed.delete('confirm');
    startGame();
    return true;
  }
  return false;
}

function stepPlay(dt, now) {
  let acc = stepPlay.acc + dt;
  let guard = 0;
  while (acc >= FIXED_STEP && guard < 5) {
    const events = step(world, frameInput(), FIXED_STEP);
    handleEvents(events);
    acc -= FIXED_STEP;
    guard += 1;
    if (screen !== SCREEN_PLAY) break;
  }
  stepPlay.acc = acc;
  if (screen !== SCREEN_PLAY) return;
  // Thrust audio follows the ship.
  if (world.ship.thrusting) sfx.startThrust();
  else sfx.stopThrust();
  if (world.ship.scanTarget && now - scanSoundAt > 300) {
    scanSoundAt = now;
    sfx.scanTick();
  }
  // Exhaust sparks while thrusting.
  if (world.ship.thrusting && Math.random() < 0.6) {
    const a = world.ship.angle + Math.PI;
    particles.push({
      x: world.ship.x + Math.cos(a) * 14, y: world.ship.y + Math.sin(a) * 14,
      vx: Math.cos(a) * 60, vy: Math.sin(a) * 60,
      life: 0.4, maxLife: 0.4, size: 2, color: '#ffb454',
    });
  }
}
stepPlay.acc = 0;

let last = performance.now();

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (handleGlobalKeys()) return;

  if (screen === SCREEN_PLAY) {
    stepPlay(dt, now);
  } else if (screen === SCREEN_TITLE) {
    // The title drifts over a living sky. The mission clock does not run
    // until the player launches.
    cam.x += Math.sin(now / 9000) * 0.12;
    cam.y += Math.cos(now / 11000) * 0.12;
  }

  // Camera follows the ship.
  cam.x += (world.ship.x - cam.x) * 0.08;
  cam.y += (world.ship.y - cam.y) * 0.08;
  cam.shake = now < shakeUntil ? 7 : 0;

  // Particles age.
  particles = particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    return p.life > 0;
  });

  const view = { w: canvas.clientWidth, h: canvas.clientHeight };
  drawWorld(ctx, world, cam, view, now, screen === SCREEN_PLAY ? navTarget : null, particles);
  updateHud();
  updateProbe(now);
}

let probeAt = 0;
function updateProbe(now) {
  if (now - probeAt < 500) return;
  probeAt = now;
  probe.textContent = JSON.stringify({
    errors, screen, status: world.status,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight,
    score: world.score, surveyed: world.surveyedCount,
  });
}

// Buttons.
$('start-btn').addEventListener('click', () => { sfx.unlockAudio(); startGame(); });
$('resume-btn').addEventListener('click', () => setScreen(SCREEN_PLAY));
$('restart-btn').addEventListener('click', () => startGame());
$('restart-btn2').addEventListener('click', () => startGame());
$('again-btn').addEventListener('click', () => startGame());
$('pause-btn').addEventListener('click', () => {
  if (screen === SCREEN_PLAY) setScreen(SCREEN_PAUSE);
  else if (screen === SCREEN_PAUSE) setScreen(SCREEN_PLAY);
});
$('mute-btn').addEventListener('click', () => {
  const m = sfx.toggleMute();
  $('mute-btn').textContent = m ? 'Sound: off' : 'Sound: on';
});
$('leave-btn').addEventListener('click', () => {
  world.docked = false;
  world.dockCooldown = 1.5;
  setScreen(SCREEN_PLAY);
});
for (const key of Object.keys(UPGRADES)) {
  $(`up-${key}`).addEventListener('click', () => {
    if (buyUpgrade(world, key)) {
      sfx.surveyDone();
      renderDock();
      updateHud();
    }
  });
}
$('interact-btn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  input.interact = true;
  // A tap is a press: release after one frame's worth of steps.
  setTimeout(() => { input.interact = false; }, 120);
});
canvas.addEventListener('pointerdown', () => sfx.unlockAudio());

// Stage a screenshot scene when asked (?shot=start|play|end&seed=N).
if (shotName) {
  const staged = stageShot(shotName, world, step);
  best = staged.best;
  cam.x = world.ship.x;
  cam.y = world.ship.y;
  setScreen(staged.screen);
} else {
  cam.x = world.ship.x;
  cam.y = world.ship.y;
  setScreen(SCREEN_TITLE);
}

requestAnimationFrame(loop);
