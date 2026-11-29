// random.js — a tiny seeded generator (mulberry32), so a staged scene or a demo run with the
// same seed always comes out the same, frame for frame.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max) drawn from `random`. */
export function range(random, min, max) {
  return min + random() * (max - min);
}
