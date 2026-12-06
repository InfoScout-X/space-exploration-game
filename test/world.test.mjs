// Seams under test (public API of src/world.js):
//  - createWorld(seed): deterministic system generation
//  - step(state, input, dt): fixed-step rules (thrust/fuel, survey, mine, damage, win/lose)
// Each test pins behaviour with literals worked out from the spec, not by
// re-computing what the code does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, WORLD, MISSION_SECONDS } from '../game/src/world.js';

const idle = () => ({ thrust: false, turn: 0, brake: false, interact: false, nav: null });

test('same seed builds the same system; different seed differs', () => {
  const a = createWorld(7);
  const b = createWorld(7);
  const c = createWorld(8);
  assert.equal(a.planets.length, 8);
  assert.equal(a.anomalies.length, 3);
  assert.equal(a.asteroids.length, 70);
  assert.deepEqual(
    a.planets.map((p) => [p.name, Math.round(p.x), Math.round(p.y)]),
    b.planets.map((p) => [p.name, Math.round(p.x), Math.round(p.y)]),
  );
  assert.notDeepEqual(
    a.planets.map((p) => Math.round(p.x)),
    c.planets.map((p) => Math.round(p.x)),
  );
  assert.equal(a.station.name, 'Kestrel Waystation');
  assert.equal(a.star.name, 'Vela Prime');
});

test('thrust burns fuel and moves the ship; no thrust burns nothing', () => {
  const w = createWorld(1);
  const fuel0 = w.ship.fuel;
  step(w, { ...idle(), thrust: true }, 1);
  assert.ok(w.ship.fuel < fuel0, 'fuel must drop while thrusting');
  assert.ok(w.ship.vx !== 0 || w.ship.vy !== 0, 'ship must gain velocity');
  const fuel1 = w.ship.fuel;
  step(w, idle(), 1);
  assert.equal(w.ship.fuel, fuel1, 'idle must not burn fuel');
});

test('surveying a planet marks it, banks its resource and logs it', () => {
  const w = createWorld(2);
  const p = w.planets[0];
  // Park the ship inside survey range, motionless.
  w.ship.x = p.x + p.radius + 40; w.ship.y = p.y;
  w.ship.vx = 0; w.ship.vy = 0;
  const before = w.score;
  for (let i = 0; i < 120; i += 1) step(w, { ...idle(), interact: true }, 1 / 60);
  assert.equal(p.surveyed, true);
  assert.equal(w.surveyedCount, 1);
  assert.ok(w.score > before, 'survey must add score');
  assert.ok(w.log.some((l) => l.includes(p.name)), 'log must name the planet');
  assert.ok(w.ship[p.resource] > 0, 'survey must bank the planet resource');
});

test('mining a rock banks alloy and depletes the rock', () => {
  const w = createWorld(3);
  const rock = w.asteroids.find((a) => a.mineable);
  assert.ok(rock, 'world must hold mineable rocks');
  w.ship.x = rock.x + 40; w.ship.y = rock.y; w.ship.vx = 0; w.ship.vy = 0;
  const alloy0 = w.ship.alloy;
  step(w, { ...idle(), interact: true }, 1 / 60);
  assert.ok(w.ship.alloy > alloy0, 'mining must add alloy');
  assert.equal(rock.depleted, true);
});

test('ramming an asteroid damages the hull and grants a grace window', () => {
  const w = createWorld(4);
  const rock = w.asteroids[0];
  w.ship.x = rock.x; w.ship.y = rock.y; w.ship.vx = 0; w.ship.vy = 0;
  const hull0 = w.ship.hull;
  step(w, idle(), 1 / 60);
  assert.ok(w.ship.hull < hull0, 'collision must damage hull');
  const hull1 = w.ship.hull;
  step(w, idle(), 1 / 60);
  assert.equal(w.ship.hull, hull1, 'grace window must block a second hit at once');
});

test('scooping at the gas giant refills fuel', () => {
  const w = createWorld(5);
  const gas = w.planets.find((p) => p.resource === 'gas');
  w.ship.fuel = 10;
  w.ship.x = gas.x + gas.radius + 30; w.ship.y = gas.y; w.ship.vx = 0; w.ship.vy = 0;
  step(w, idle(), 1);
  assert.ok(w.ship.fuel > 10, 'scoop must refill fuel near the gas giant');
});

test('surveying all eight worlds then docking wins the mission', () => {
  const w = createWorld(6);
  for (const p of w.planets) {
    w.ship.x = p.x + p.radius + 40; w.ship.y = p.y; w.ship.vx = 0; w.ship.vy = 0;
    for (let i = 0; i < 120; i += 1) step(w, { ...idle(), interact: true }, 1 / 60);
  }
  assert.equal(w.surveyedCount, 8);
  w.ship.x = w.station.x + 40; w.ship.y = w.station.y; w.ship.vx = 0; w.ship.vy = 0;
  step(w, { ...idle(), interact: true }, 1 / 60);
  assert.equal(w.status, 'won');
});

test('the mission clock running out loses the mission', () => {
  const w = createWorld(7);
  step(w, idle(), MISSION_SECONDS + 1);
  assert.equal(w.status, 'lost');
  assert.equal(w.loseReason, 'time');
});

test('a hull of zero loses the mission', () => {
  const w = createWorld(8);
  w.ship.hull = 1;
  const rock = w.asteroids[0];
  w.ship.x = rock.x; w.ship.y = rock.y; w.ship.vx = 0; w.ship.vy = 0;
  step(w, idle(), 1 / 60);
  assert.equal(w.status, 'lost');
  assert.equal(w.loseReason, 'hull');
});

test('world stays inside its bounds and planets keep clear of the star', () => {
  const w = createWorld(9);
  for (const p of w.planets) {
    assert.ok(p.x > 0 && p.x < WORLD.width && p.y > 0 && p.y < WORLD.height);
    const d = Math.hypot(p.x - w.star.x, p.y - w.star.y);
    assert.ok(d > w.star.radius + p.radius + 120, 'planet must clear the star');
  }
});
