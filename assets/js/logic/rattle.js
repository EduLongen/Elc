// Decides which landings are heard. Hundreds of blocks can come down within a
// second; played in full that is noise, so only some get a click, and each is
// softer the more there have been just before it.

const GAP = [0.02, 0.05]; // seconds between clicks, picked at random so they never hum
const CROWD = 0.25; // seconds for a crowd of clicks to be forgotten
const LOUD = 18; // landing speed that gives the loudest click

export function makeRattle(random = Math.random) {
  let next = -Infinity;
  let last = 0;
  let crowd = 0;

  /** The landing to play from this frame's `taps`, with its level from 0 to 1, or null. */
  return (taps, now) => {
    if (!taps.length || now < next) return null;
    const hardest = taps.reduce((a, b) => (b.speed > a.speed ? b : a));
    crowd *= Math.exp(-(now - last) / CROWD);
    const level = Math.min(1, hardest.speed / LOUD) / (1 + 0.14 * crowd);
    crowd += 1;
    last = now;
    next = now + GAP[0] + random() * (GAP[1] - GAP[0]);
    return { ...hardest, level };
  };
}
