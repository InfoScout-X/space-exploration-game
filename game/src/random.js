// Seeded randomness for Voidlight Surveyor.
// mulberry32: a tiny deterministic generator. The game never calls
// Math.random while building a world, so one seed always builds one sky —
// screenshots and tests replay the exact same system.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// A value in [min, max) from the seeded stream.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// One element of a list, chosen by the seeded stream.
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// Fisher–Yates shuffle driven by the seeded stream; the input is untouched.
export function shuffle(rng, list) {
  const shuffled = list.slice();
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }
  return shuffled;
}
