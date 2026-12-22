// Shooting. The weapon stands in front of the wall (the wall is at z = 0),
// so a pull has two parts: `right` and `up` as seen on the screen, whose length
// is the speed. A ball sent "up" also travels towards the wall; `rise` is how
// steeply it climbs on the way.

const HEADROOM = 6; // how far above the wall a perfectly straight shot would pass

export const riseFor = (from, top) => Math.atan2(top + HEADROOM - from[1], from[2]);

/** The ball's velocity after a pull. */
export const throwBall = (right, up, rise) => [right, up * Math.sin(rise), -up * Math.cos(rise)];

/** The pull that sends a ball from one point through another. */
export function pullTo(from, to, rise, gravity) {
  const depth = from[2] - to[2];
  const time = Math.sqrt((2 * (depth * Math.tan(rise) - (to[1] - from[1]))) / gravity);
  return { right: (to[0] - from[0]) / time, up: depth / (time * Math.cos(rise)), time };
}

/** Where the ball is after t seconds. */
export const along = (from, velocity, gravity, t) =>
  from.map((v, i) => v + velocity[i] * t - (i === 1 ? (gravity * t * t) / 2 : 0));

/**
 * When the ball gets to the wall or comes down on the ground, whichever is
 * first. Infinity if it never climbs as high as the ground.
 */
export function arrival(from, velocity, gravity, ground, wall) {
  const climb = velocity[1] ** 2 + 2 * gravity * (from[1] - ground);
  if (climb < 0) return Infinity;
  const landing = (velocity[1] + Math.sqrt(climb)) / gravity;
  const hit = velocity[2] < 0 ? (from[2] - wall) / -velocity[2] : Infinity;
  if (hit >= landing) return landing;
  return along(from, velocity, gravity, hit)[1] < ground ? Infinity : hit;
}

/** When a ball this big touches a wall given as {n, d}, or Infinity if it never does. */
export function touches(from, velocity, gravity, { n, d }, radius) {
  const dot = (v) => n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
  const gap = dot(from) - d - radius;
  const speed = dot(velocity);
  const bend = (n[1] * gravity) / 2; // gravity counts too if the wall leans
  if (gap <= 0) return speed < 0 ? 0 : Infinity;
  if (Math.abs(bend) < 1e-9) return speed < 0 ? gap / -speed : Infinity;
  const root = Math.sqrt(speed * speed + 4 * bend * gap);
  const times = [(speed + root) / (2 * bend), (speed - root) / (2 * bend)].filter((t) => t > 0);
  return Math.min(Infinity, ...times); // no real root gives NaN, which the filter drops
}
