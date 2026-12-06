// The screenshot scenes behind ?shot=start|play|end.
// Each one plays the real rules forward from a fresh world, steered by a
// simple autopilot (fly to the nearest uncharted world, scan it, refuel at
// the gas giant when low, dock home when done), so the frame is what a real
// game looks like and the same seed always gives the same frame.
import { STEP, SHIP, WORLD, MISSION_SECONDS } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 32;
const END_LIMIT_SECONDS = 600;
const CRUISE = 230; // pilot cruise speed: slow enough to dodge, fast enough to finish
const EDGE = 120; // pilot points stay this far inside the world edge
const STAR_CLEARANCE = 460; // how close to the star a straight leg may pass

const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

/** Distance from point P to segment AB; used to keep the pilot off the star. */
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return dist(px, py, ax + t * dx, ay + t * dy);
}

// Only a rock roughly ahead of the ship's motion counts: one beside or
// behind it is no threat, and chasing those wastes fuel.
function rockAhead(state, maxD) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  const fx = speed > 30 ? ship.vx / speed : Math.cos(ship.angle);
  const fy = speed > 30 ? ship.vy / speed : Math.sin(ship.angle);
  let best = null;
  let bestD = Infinity;
  for (const rock of state.asteroids) {
    const dx = rock.x - ship.x;
    const dy = rock.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d >= maxD || d >= bestD) continue;
    if (d > 1 && (dx * fx + dy * fy) / d < 0.35) continue;
    best = rock;
    bestD = d;
  }
  return best;
}

/** Keep a pilot point inside the world, so a waypoint past the wall can never latch. */
function clampPoint(p) {
  return {
    x: Math.max(EDGE, Math.min(WORLD.width - EDGE, p.x)),
    y: Math.max(EDGE, Math.min(WORLD.height - EDGE, p.y)),
  };
}

/** A fixed parking spot beside a body: outside its edge, on its far side from the star. */
function standoff(state, body, gap) {
  const dx = body.x - state.star.x;
  const dy = body.y - state.star.y;
  const len = Math.hypot(dx, dy) || 1;
  return clampPoint({
    x: body.x + (dx / len) * (body.radius + gap),
    y: body.y + (dy / len) * (body.radius + gap),
  });
}

function starDetour(state, dest) {
  const mx = (state.ship.x + dest.x) / 2;
  const my = (state.ship.y + dest.y) / 2;
  const dx = dest.x - state.ship.x;
  const dy = dest.y - state.ship.y;
  const len = Math.hypot(dx, dy) || 1;
  // Both ways around the star; take the one closer to the destination,
  // so the detour never drags the ship off course.
  const a = clampPoint({ x: mx + (-dy / len) * 620, y: my + (dx / len) * 620 });
  const b = clampPoint({ x: mx - (-dy / len) * 620, y: my - (dx / len) * 620 });
  return dist(a.x, a.y, dest.x, dest.y) < dist(b.x, b.y, dest.x, dest.y) ? a : b;
}

/**
 * Fly to `dest` (a {x, y} point). The only planned detour is around the
 * star. A rock ahead is avoided by nudging the aim point sideways around
 * it: the ship curves past while still flying at the destination, instead
 * of stopping for a detour that burns fuel.
 * `key` names the errand: a new errand drops the old latched waypoint.
 */
function flyTo(state, dest, key) {
  if (state._wpKey !== key) {
    state._wp = null;
    state._wpKey = key;
  }
  let point = dest;
  let arrive = true;
  if (state._wp) {
    // A waypoint that cannot be reached in time is dropped, never chased.
    if (dist(state.ship.x, state.ship.y, state._wp.x, state._wp.y) < 140 || state.time - (state._wpAt || 0) > 8) {
      state._wp = null;
    } else {
      point = state._wp;
      arrive = false;
    }
  }
  if (!state._wp && segDist(state.star.x, state.star.y, state.ship.x, state.ship.y, dest.x, dest.y) < STAR_CLEARANCE) {
    state._wp = starDetour(state, dest);
    state._wpAt = state.time;
    point = state._wp;
    arrive = false;
  }
  const rock = rockAhead(state, 220);
  if (rock) {
    const dx = point.x - state.ship.x;
    const dy = point.y - state.ship.y;
    const len = Math.hypot(dx, dy) || 1;
    let px = -dy / len;
    let py = dx / len;
    if (px * (rock.x - state.ship.x) + py * (rock.y - state.ship.y) > 0) { px = -px; py = -py; }
    point = clampPoint({ x: point.x + px * 260, y: point.y + py * 260 });
  }
  return { thrust: false, turn: 0, brake: false, interact: false, nav: point, cruise: CRUISE, arrive };
}

function nearestUncharted(state) {
  let target = null;
  let targetD = Infinity;
  for (const p of state.planets) {
    if (p.surveyed) continue;
    const d = dist(state.ship.x, state.ship.y, p.x, p.y);
    if (d < targetD) { target = p; targetD = d; }
  }
  return target;
}

/**
 * One autopilot decision. Returns the input for this step.
 * Waypoints and dodge moves latch until reached, so the pilot never
 * oscillates between two targets and burns its fuel in circles.
 */
export function autopilot(state) {
  const ship = state.ship;
  const gas = state.planets.find((p) => p.resource === 'gas');

  // Refuel first: no fuel, no mission. Once refuelling starts, stay at the
  // gas giant until the tank is nearly full; start early, the giant is far.
  if (state._refuel || ship.fuel < 60) {
    if (ship.fuel > 130) {
      state._refuel = false;
    } else {
      state._refuel = true;
      const d = dist(ship.x, ship.y, gas.x, gas.y) - gas.radius;
      if (d < 70) return { thrust: false, turn: 0, brake: true, interact: false, nav: null };
      return flyTo(state, standoff(state, gas, 40), 'gas');
    }
  }

  // Next uncharted world, nearest first: the route is the decision.
  const target = nearestUncharted(state);
  if (!target) {
    const d = dist(ship.x, ship.y, state.station.x, state.station.y);
    if (d < SHIP.dockRange - 20) return { thrust: false, turn: 0, brake: true, interact: true, nav: null };
    return flyTo(state, { x: state.station.x, y: state.station.y }, 'home');
  }
  const d = dist(ship.x, ship.y, target.x, target.y) - target.radius;
  if (d < SHIP.surveyRange - 15) {
    state._wp = null;
    return { thrust: false, turn: 0, brake: true, interact: true, nav: null };
  }
  return flyTo(state, standoff(state, target, 55), `planet-${target.id}`);
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * `stepFn` is the world's step function, passed in so this file stays free
 * of the rules module's import cycle.
 */
export function stageShot(name, world, stepFn) {
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      stepFn(world, { thrust: i < 45, turn: 0, brake: false, interact: false, nav: null }, STEP);
    }
    // The drift is for the picture; the mission itself has not started, so
    // the clock and the tank go back to full for the title screen.
    world.time = 0;
    world.timeLeft = MISSION_SECONDS;
    world.ship.fuel = world.ship.maxFuel;
    world.ship.vx = 0;
    world.ship.vy = 0;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    if (world.status !== 'playing') break;
    stepFn(world, autopilot(world), STEP);
  }
  const best = world.score;
  if (world.status === 'won') return { screen: SCREEN_WIN, best };
  if (world.status === 'lost') return { screen: SCREEN_OVER, best };
  return { screen: SCREEN_PLAY, best };
}
