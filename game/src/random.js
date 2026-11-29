// A seeded random source (mulberry32) so every deterministic scene — screenshots,
// probes, replays — draws the same numbers from the same seed. The game never calls
// Math.random for anything that affects the simulation; Math.random is only for
// cosmetic jitter that the shot scenes do not depend on.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
