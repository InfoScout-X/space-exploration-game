// Voidlight Surveyor — every shared number lives here.
// Balance is tuned in this file alone: the rules (world.js) and the
// painter (render.js) both read from it, so one edit moves both.
export const WORLD = { width: 6000, height: 4200 };

// The mission clock: eight minutes. The route, not the clock, is the puzzle.
export const MISSION_SECONDS = 480;
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  accel: 150, // px/s^2 on full thrust
  turnRate: 3.4, // rad/s
  brake: 0.92, // fraction of velocity kept per step while braking
  drag: 0.12, // per second of gentle drift
  maxSpeed: 330,
  fuelBurn: 5, // per second of thrust
  maxHull: 100,
  maxFuel: 150,
  scoopRate: 26, // fuel/s inside the gas giant's scoop ring
  solarRate: 2.5, // fuel/s in sunlight near the star — a trickle, never a plan
  scanSeconds: 1.2, // holding E beside a world to chart it
  surveyRange: 95, // extra px beyond a planet's edge
  mineRange: 90,
  dockRange: 150,
  anomalyRange: 130,
  graceSeconds: 1, // invulnerable just after a hit
  strandedSeconds: 5, // adrift with no fuel and no speed before the call
};

export const SCORE = { survey: 100, mine: 15, anomaly: 150, winTimeBonus: 2 };

export const UPGRADES = {
  tank: { name: 'Extended Tank', cost: 30, desc: '+40 max fuel' },
  plating: { name: 'Hull Plating', cost: 30, desc: '+25 max hull, patch 25' },
  thruster: { name: 'Ion Thruster', cost: 40, desc: '+30% thrust, −20% burn' },
};

// Deep-space palette: navy ground, warm amber for fuel and warning, cyan
// for scans and interface. No violet anywhere.
export const PALETTE = {
  space: '#050914',
  spaceEdge: '#0a1226',
  amber: '#ffb454',
  amberDim: '#8a6428',
  cyan: '#6ee7ff',
  cyanDim: '#2b7d94',
  ink: '#e8eefc',
  muted: '#93a1c0',
  danger: '#ff5d5d',
  good: '#7dffa8',
  panel: 'rgba(8, 14, 32, 0.82)',
  panelLine: 'rgba(110, 231, 255, 0.25)',
};

// The eight worlds. Each carries one resource, one discovery line for the
// log, and a colour that reads as a place at a glance.
export const PLANET_DEFS = [
  { name: 'Solace', resource: 'bio', amount: 12, radius: 64, color: '#4fae62', ring: false,
    blurb: 'Solace: meadows under a green sky. Biomass samples secured.' },
  { name: 'Emberfall', resource: 'alloy', amount: 14, radius: 58, color: '#e2603a', ring: false,
    blurb: 'Emberfall: rivers of cooling lava, rich alloy veins.' },
  { name: 'Tideglass', resource: 'ice', amount: 14, radius: 60, color: '#7fd4e8', ring: false,
    blurb: 'Tideglass: a frozen ocean, a kilometre of clear ice.' },
  { name: 'Hollowspire', resource: 'crystal', amount: 10, radius: 52, color: '#9fd8ff', ring: false,
    blurb: 'Hollowspire: crystal caves humming at 432 Hz.' },
  { name: 'Vaporis', resource: 'gas', amount: 0, radius: 110, color: '#e8b96a', ring: true,
    blurb: 'Vaporis: a ringed gas giant. Scoop fuel from its upper clouds.' },
  { name: 'Rustvale', resource: 'alloy', amount: 12, radius: 56, color: '#c98a4b', ring: false,
    blurb: 'Rustvale: dune seas over buried machine-cities.' },
  { name: 'Thornwood', resource: 'bio', amount: 12, radius: 62, color: '#6fae4f', ring: false,
    blurb: 'Thornwood: a jungle that glows after dark.' },
  { name: 'The Pale', resource: 'crystal', amount: 10, radius: 48, color: '#cfd6e4', ring: false,
    blurb: 'The Pale: a dead world, one intact archive crystal.' },
];

export const RESOURCE_LABEL = {
  alloy: 'Alloy', ice: 'Ice', bio: 'Biomass', crystal: 'Crystal', gas: 'Gas',
};

export const ANOMALY_NAMES = ['Signal Choir', 'Fold Scar', 'Drift Relic'];
