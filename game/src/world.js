// The rules of Voidlight Surveyor, free of drawing and input code, so the
// unit tests and the screenshot autopilot can drive them headlessly.
// A world is plain data. step(state, input, dt) advances it one frame and
// returns the events that happened, as short names.
import { WORLD, MISSION_SECONDS, SHIP, SCORE, PLANET_DEFS, ANOMALY_NAMES } from './config.js';
import { mulberry32, range, shuffle } from './random.js';

export { WORLD, MISSION_SECONDS };

const TAU = Math.PI * 2;
const LOG_CAP = 40;

const distance = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Wrap an angle difference into (-PI, PI].
function wrapDelta(diff) {
  let d = diff;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

// Turn `angle` toward `target` by at most `maxStep` radians.
function turnToward(angle, target, maxStep) {
  return angle + clamp(wrapDelta(target - angle), -maxStep, maxStep);
}

function pushLog(state, line) {
  state.log.push(line);
  if (state.log.length > LOG_CAP) state.log.shift();
}

// --- world generation -----------------------------------------------------

function buildStars(rng) {
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < 90; i += 1) {
      stars.push({
        x: range(rng, 0, WORLD.width),
        y: range(rng, 0, WORLD.height),
        r: range(rng, 0.6, 1.4 + layer * 0.5),
        layer,
        tw: range(rng, 0, TAU),
      });
    }
  }
  return stars;
}

function buildNebulae(rng) {
  const colors = ['#123a5c', '#0f2f4a', '#3a2a12', '#123f36', '#241a3a'];
  const nebulae = [];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: range(rng, 300, WORLD.width - 300),
      y: range(rng, 300, WORLD.height - 300),
      r: range(rng, 420, 800),
      color: colors[i % colors.length],
    });
  }
  return nebulae;
}

// Eight worlds on a loose ring around the star, jittered, each clear of the
// star, the station and each other.
function buildPlanets(rng, star) {
  const angles = shuffle(rng, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i / 8) * TAU));
  return PLANET_DEFS.map((def, i) => {
    const angle = angles[i] + range(rng, -0.18, 0.18);
    const orbit = range(rng, 780, 1680);
    const x = clamp(star.x + Math.cos(angle) * orbit, 220, WORLD.width - 220);
    const y = clamp(star.y + Math.sin(angle) * orbit, 220, WORLD.height - 220);
    return {
      id: i, name: def.name, resource: def.resource, amount: def.amount,
      radius: def.radius, color: def.color, ring: def.ring, blurb: def.blurb,
      x, y, surveyed: false,
    };
  });
}

function buildAsteroids(rng, star, station, planets) {
  const clearOf = (x, y, margin) =>
    distance(x, y, star.x, star.y) > star.radius + margin &&
    distance(x, y, station.x, station.y) > 300 &&
    planets.every((p) => distance(x, y, p.x, p.y) > p.radius + margin);
  const asteroids = [];
  let guard = 0;
  while (asteroids.length < 70 && guard < 4000) {
    guard += 1;
    const x = range(rng, 80, WORLD.width - 80);
    const y = range(rng, 80, WORLD.height - 80);
    if (!clearOf(x, y, 200)) continue;
    asteroids.push({
      x, y,
      radius: range(rng, 8, 26),
      spin: range(rng, -0.4, 0.4),
      angle: range(rng, 0, TAU),
      mineable: rng() < 0.4,
      depleted: false,
    });
  }
  return { asteroids, clearOf };
}

function buildAnomalies(rng, clearOf) {
  const anomalies = [];
  let guard = 0;
  while (anomalies.length < 3 && guard < 2000) {
    guard += 1;
    const x = range(rng, 300, WORLD.width - 300);
    const y = range(rng, 300, WORLD.height - 300);
    if (!clearOf(x, y, 220)) continue;
    anomalies.push({ x, y, name: ANOMALY_NAMES[anomalies.length], found: false });
  }
  return anomalies;
}

function freshShip(station) {
  return {
    x: station.x + 110, y: station.y + 40, vx: 0, vy: 0, angle: -Math.PI / 2,
    hull: SHIP.maxHull, maxHull: SHIP.maxHull,
    fuel: SHIP.maxFuel, maxFuel: SHIP.maxFuel,
    alloy: 0, ice: 0, bio: 0, crystal: 0, gas: 0,
    grace: 0, stranded: 0, scanTarget: null, scanProgress: 0,
    thrusting: false, scooping: false, lowFuelWarned: false,
  };
}

/** Build a fresh world from a seed. Same seed, same sky. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const star = { x: WORLD.width / 2, y: WORLD.height / 2, radius: 230, name: 'Vela Prime' };
  const station = { x: 560, y: 620, radius: 46, name: 'Kestrel Waystation' };
  const planets = buildPlanets(rng, star);
  const { asteroids, clearOf } = buildAsteroids(rng, star, station, planets);
  const anomalies = buildAnomalies(rng, clearOf);
  // Stars and nebulae are drawn from the stream last, in this order.
  const stars = buildStars(rng);
  const nebulae = buildNebulae(rng);
  return {
    seed,
    time: 0,
    timeLeft: MISSION_SECONDS,
    status: 'playing', // 'playing' | 'won' | 'lost'
    loseReason: null,
    score: 0,
    surveyedCount: 0,
    log: ['Mission start: chart all 8 worlds, then dock home at Kestrel Waystation.'],
    star,
    station,
    planets,
    asteroids,
    anomalies,
    stars,
    nebulae,
    upgrades: { tank: false, plating: false, thruster: false },
    docked: false,
    dockCooldown: 0,
    ship: freshShip(station),
  };
}

// --- lookups ---------------------------------------------------------------

function nearestUnsurveyedPlanet(state, maxDist) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.surveyed) continue;
    const d = distance(state.ship.x, state.ship.y, p.x, p.y) - p.radius;
    if (d < maxDist && d < bestD) { best = p; bestD = d; }
  }
  return best;
}

function nearestUnfoundAnomaly(state) {
  for (const a of state.anomalies) {
    if (!a.found && distance(state.ship.x, state.ship.y, a.x, a.y) < SHIP.anomalyRange) return a;
  }
  return null;
}

function nearestMineableRock(state) {
  let best = null;
  let bestD = Infinity;
  for (const rock of state.asteroids) {
    if (!rock.mineable || rock.depleted) continue;
    const d = distance(state.ship.x, state.ship.y, rock.x, rock.y) - rock.radius;
    if (d < SHIP.mineRange && d < bestD) { best = rock; bestD = d; }
  }
  return best;
}

function damageHull(state, amount, reason) {
  const ship = state.ship;
  ship.hull = Math.max(0, ship.hull - amount);
  if (ship.hull <= 0) {
    state.status = 'lost';
    state.loseReason = reason;
    pushLog(state, reason === 'hull'
      ? 'Hull breached. The Vela claims another surveyor.'
      : 'Lost.');
  }
}

// --- one physics substep ---------------------------------------------------

// Steer toward a nav beacon, or turn on the keys. Returns whether the ship
// wants thrust this substep.
function steer(state, input, h) {
  const ship = state.ship;
  let thrust = !!input.thrust;
  if (input.nav) {
    const dx = input.nav.x - ship.x;
    const dy = input.nav.y - ship.y;
    const d = Math.hypot(dx, dy);
    const want = Math.atan2(dy, dx);
    ship.angle = turnToward(ship.angle, want, SHIP.turnRate * h);
    if (ship.angle > Math.PI) ship.angle -= TAU;
    if (ship.angle < -Math.PI) ship.angle += TAU;
    const diff = Math.abs(((want - ship.angle + Math.PI * 3) % TAU) - Math.PI);
    const speed = Math.hypot(ship.vx, ship.vy);
    const cruise = input.cruise ?? SHIP.maxSpeed;
    // Two-phase arrival, only at a final destination (input.arrive): cruise
    // in from afar, then kill the drift first. A drifting ship orbits its
    // beacon forever if it only ever brakes gently, so close in it brakes
    // hard until slow, then creeps. A fly-through waypoint never brakes.
    if (input.arrive && d <= 260 && speed > 70) {
      ship.vx *= Math.exp(-6 * h);
      ship.vy *= Math.exp(-6 * h);
      thrust = false;
    } else {
      const desired = input.arrive && d <= 260
        ? Math.max(0, (d - 25) * 0.6)
        : Math.min(cruise, Math.max(0, (d - 25) * 1.2));
      if (speed > desired + 10) {
        ship.vx *= Math.exp(-3 * h);
        ship.vy *= Math.exp(-3 * h);
      }
      thrust = d > 25 && diff < 0.5 && speed < desired;
    }
  } else if (input.turn) {
    ship.angle += input.turn * SHIP.turnRate * h;
    if (ship.angle > Math.PI) ship.angle -= TAU;
    if (ship.angle < -Math.PI) ship.angle += TAU;
  }
  if (input.brake) {
    ship.vx *= Math.exp(-6 * h);
    ship.vy *= Math.exp(-6 * h);
  }
  return thrust;
}

function applyThrust(state, thrust, h, thrustMul, burnMul) {
  const ship = state.ship;
  ship.thrusting = false;
  if (thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.accel * thrustMul * h;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * thrustMul * h;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * burnMul * h);
    ship.thrusting = true;
  }
  ship.vx *= Math.exp(-SHIP.drag * h);
  ship.vy *= Math.exp(-SHIP.drag * h);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * h;
  ship.y += ship.vy * h;
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.4; }
  if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.4; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.4; }
  if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.4; }
  if (ship.grace > 0) ship.grace -= h;
}

// The star burns up close and trickles solar power a little farther out.
// Returns false when the burn ends the mission.
function starEffects(state, h) {
  const ship = state.ship;
  const starD = distance(ship.x, ship.y, state.star.x, state.star.y);
  if (starD < state.star.radius + 90) {
    damageHull(state, 10 * h, 'hull');
    return state.status === 'playing';
  }
  if (starD < state.star.radius + 500) {
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + SHIP.solarRate * h);
  }
  return true;
}

// Scoop fuel inside the gas giant's ring. Returns whether scooping.
function scoopFuel(state, h, events) {
  const ship = state.ship;
  const gas = state.planets.find((p) => p.resource === 'gas');
  ship.scooping = false;
  if (gas && distance(ship.x, ship.y, gas.x, gas.y) < gas.radius + 70) {
    ship.scooping = true;
    if (ship.fuel < ship.maxFuel) {
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + SHIP.scoopRate * h);
      if (!events.includes('scooped')) events.push('scooped');
    }
  }
  return ship.scooping;
}

// Bodies are solid: push the ship out of planets, the star and the station.
function resolveSolids(state) {
  const ship = state.ship;
  const pushOut = (cx, cy, radius) => {
    const d = distance(ship.x, ship.y, cx, cy);
    const min = radius + SHIP.radius;
    if (d < min && d > 0) {
      const nx = (ship.x - cx) / d;
      const ny = (ship.y - cy) / d;
      ship.x = cx + nx * min;
      ship.y = cy + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= into * nx;
        ship.vy -= into * ny;
      }
    }
  };
  for (const p of state.planets) pushOut(p.x, p.y, p.radius);
  pushOut(state.star.x, state.star.y, state.star.radius);
  pushOut(state.station.x, state.station.y, state.station.radius);
}

// Asteroid impacts: bounce, halve the speed, take 8 hull, gain 1 s grace.
// Returns false when the hit ends the mission.
function resolveRockHits(state, events) {
  const ship = state.ship;
  for (const rock of state.asteroids) {
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d >= rock.radius + SHIP.radius || ship.grace > 0) continue;
    const nx = (ship.x - rock.x) / (d || 1);
    const ny = (ship.y - rock.y) / (d || 1);
    const into = ship.vx * nx + ship.vy * ny;
    if (into < 0) {
      ship.vx -= 2 * into * nx;
      ship.vy -= 2 * into * ny;
    }
    ship.vx *= 0.5;
    ship.vy *= 0.5;
    ship.grace = SHIP.graceSeconds;
    damageHull(state, 8, 'hull');
    events.push('hit');
    pushLog(state, 'Hull strike on an asteroid. −8 hull.');
    return state.status === 'playing';
  }
  return true;
}

// --- interaction (once per step, after the physics substeps) ---------------

function interact(state, input, dt, events) {
  const ship = state.ship;
  if (state.dockCooldown > 0) state.dockCooldown -= dt;
  const planet = nearestUnsurveyedPlanet(state, SHIP.surveyRange);
  const anomaly = planet ? null : nearestUnfoundAnomaly(state);
  const rock = planet || anomaly ? null : nearestMineableRock(state);
  const nearStation = distance(ship.x, ship.y, state.station.x, state.station.y) < SHIP.dockRange;

  if (input.interact && planet) {
    ship.scanTarget = planet;
    ship.scanProgress += dt;
    if (ship.scanProgress >= SHIP.scanSeconds) {
      planet.surveyed = true;
      state.surveyedCount += 1;
      ship[planet.resource] += planet.amount;
      state.score += SCORE.survey;
      pushLog(state, planet.blurb);
      pushLog(state, `Charted ${planet.name} (${state.surveyedCount}/8). +${SCORE.survey} score.`);
      ship.scanTarget = null;
      ship.scanProgress = 0;
      events.push('surveyed');
    }
  } else if (input.interact && anomaly) {
    anomaly.found = true;
    state.score += SCORE.anomaly;
    const next = state.planets.find((p) => !p.surveyed);
    pushLog(state, `${anomaly.name}: a signal with a star chart inside. +${SCORE.anomaly} score.`);
    if (next) pushLog(state, `Chart data points at ${next.name} — nearest uncharted world.`);
    events.push('anomaly');
  } else if (input.interact && rock) {
    rock.depleted = true;
    ship.alloy += 8;
    state.score += SCORE.mine;
    pushLog(state, 'Mined an asteroid. +8 alloy.');
    events.push('mined');
  } else if (input.interact && nearStation && state.dockCooldown <= 0) {
    state.docked = true;
    state.dockCooldown = 1.5;
    ship.fuel = ship.maxFuel;
    ship.hull = Math.min(ship.maxHull, ship.hull + 25);
    events.push('docked');
    if (state.surveyedCount >= 8) {
      state.status = 'won';
      state.score += Math.round(state.timeLeft) * SCORE.winTimeBonus;
      pushLog(state, 'All 8 worlds charted. Docked home. Mission complete.');
      events.push('won');
    } else {
      pushLog(state, `Docked at Kestrel Waystation. Refuelled, hull patched. ${state.surveyedCount}/8 worlds charted.`);
    }
  } else {
    ship.scanTarget = null;
    ship.scanProgress = 0;
  }
  return nearStation;
}

function fuelWarnings(state, dt, nearStation, events) {
  const ship = state.ship;
  if (ship.fuel < 20 && !ship.lowFuelWarned) {
    ship.lowFuelWarned = true;
    pushLog(state, 'Fuel low. Vaporis can refill you — or dock at the waystation.');
    events.push('lowfuel');
  }
  if (ship.fuel >= 25) ship.lowFuelWarned = false;
  const speed = Math.hypot(ship.vx, ship.vy);
  const nearHelp = nearStation || ship.scooping;
  if (ship.fuel <= 0 && speed < 10 && !nearHelp) {
    ship.stranded += dt;
    if (ship.stranded >= SHIP.strandedSeconds) {
      state.status = 'lost';
      state.loseReason = 'stranded';
      pushLog(state, 'Out of fuel, adrift, no rescue in reach.');
      events.push('lost');
    }
  } else {
    ship.stranded = 0;
  }
}

/** One fixed step. Returns the events that happened this step. */
export function step(state, input, dt) {
  const events = [];
  if (state.status !== 'playing') return events;
  const ship = state.ship;
  const thrustMul = state.upgrades.thruster ? 1.3 : 1;
  const burnMul = state.upgrades.thruster ? 0.8 : 1;

  // Substep so a long dt (tests, hitches) never tunnels through a rock.
  const n = Math.max(1, Math.ceil(dt / (1 / 30)));
  const h = dt / n;
  for (let s = 0; s < n; s += 1) {
    state.time += h;
    state.timeLeft = Math.max(0, MISSION_SECONDS - state.time);
    if (state.timeLeft <= 0) {
      state.status = 'lost';
      state.loseReason = 'time';
      pushLog(state, 'Mission clock hit zero. The expedition window closed.');
      events.push('lost');
      return events;
    }
    const thrust = steer(state, input, h);
    applyThrust(state, thrust, h, thrustMul, burnMul);
    if (!starEffects(state, h)) { events.push('lost'); return events; }
    scoopFuel(state, h, events);
    resolveSolids(state);
    if (!resolveRockHits(state, events)) { events.push('lost'); return events; }
  }

  const nearStation = interact(state, input, dt, events);
  fuelWarnings(state, dt, nearStation, events);
  return events;
}

const UPGRADE_COSTS = { tank: 30, plating: 30, thruster: 40 };

/** Spend alloy on a dock upgrade. Returns true when bought. */
export function buyUpgrade(state, key) {
  if (!state.docked || state.upgrades[key] || state.ship.alloy < UPGRADE_COSTS[key]) return false;
  state.ship.alloy -= UPGRADE_COSTS[key];
  state.upgrades[key] = true;
  if (key === 'tank') {
    state.ship.maxFuel += 40;
    state.ship.fuel = state.ship.maxFuel;
  }
  if (key === 'plating') {
    state.ship.maxHull += 25;
    state.ship.hull = Math.min(state.ship.maxHull, state.ship.hull + 25);
  }
  return true;
}
