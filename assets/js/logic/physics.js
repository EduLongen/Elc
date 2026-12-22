// A small rigid-body world for boxes and balls on flat ground, between walls.
//
// Contacts come from comparing the faces of two boxes, then testing corners.
// Impulses are solved in turns until neighbours agree. Every body is treated as
// equally easy to spin in any direction, which is exact for cubes and balls and
// close enough for the thin shelf blocks.

export const GRAVITY = 22;

const GROUND = { n: [0, 1, 0], d: 0 };

const FIXED = 0;
const AWAKE = 1;
const ASLEEP = 2;

const TURNS = 8;
const SUBSTEPS = 2;
const SLOP = 0.01; // overlap that is left alone, so resting contacts stay put
const PUSH = 0.18; // share of the remaining overlap corrected per substep
const BOUNCE = 0.18;
const WALL_BOUNCE = 0.22;
const ROLL = 2.2; // how quickly a rolling ball slows down
const GRIP = 0.55;
const BREAK = 4.5; // closing speed that knocks a fixed block loose
const STILL = 0.35; // slower than this for long enough means asleep
const NAP = 0.4;
const WAKE = 1.1; // closing speed that wakes a sleeper
const TAP = 2; // closing speed that can be heard
const HUSH = 0.09; // one landing touches down on several corners, but is one tap

export class World {
  constructor(capacity) {
    this.count = 0;
    this.pos = new Float64Array(capacity * 3);
    this.quat = new Float64Array(capacity * 4);
    this.vel = new Float64Array(capacity * 3);
    this.spin = new Float64Array(capacity * 3);
    this.half = new Float64Array(capacity * 3);
    this.axes = new Float64Array(capacity * 9); // each body's x, y and z directions
    this.mass = new Float64Array(capacity);
    this.reach = new Float64Array(capacity); // radius of the enclosing ball
    this.ball = new Uint8Array(capacity);
    this.state = new Uint8Array(capacity);
    this.calm = new Float64Array(capacity);
    this.gone = new Uint8Array(capacity);
    this.tapped = new Float64Array(capacity).fill(-1); // when each body last made a sound
    this.time = 0;
    /** Walls as {n, d}: everything stays where n · position > d. */
    this.walls = [];
    this.contacts = [];
    this.used = 0;
    /** Called with the block and the body that knocked it loose. */
    this.onHit = () => {};
    /** Called with a body that has just landed on something, how fast, and where along x. */
    this.onTap = () => {};
  }

  add(x, y, z, state) {
    const i = this.count++;
    this.pos.set([x, y, z], i * 3);
    this.quat[i * 4 + 3] = 1;
    this.state[i] = state;
    return i;
  }

  addBox(x, y, z, hx, hy, hz, fixed = false) {
    const i = this.add(x, y, z, fixed ? FIXED : AWAKE);
    this.half.set([hx, hy, hz], i * 3);
    this.mass[i] = 8 * hx * hy * hz;
    this.reach[i] = Math.hypot(hx, hy, hz);
    this.turn(i);
    return i;
  }

  addBall(x, y, z, radius, mass) {
    const i = this.add(x, y, z, AWAKE);
    this.half.fill(radius, i * 3, i * 3 + 3);
    this.mass[i] = mass;
    this.reach[i] = radius;
    this.ball[i] = 1;
    this.turn(i);
    return i;
  }

  /** Puts a body somewhere, upright and at rest. */
  place(i, x, y, z, fixed) {
    this.pos.set([x, y, z], i * 3);
    this.quat.set([0, 0, 0, 1], i * 4);
    this.vel.fill(0, i * 3, i * 3 + 3);
    this.spin.fill(0, i * 3, i * 3 + 3);
    this.state[i] = fixed ? FIXED : AWAKE;
    this.calm[i] = 0;
    this.gone[i] = 0;
    this.turn(i);
  }

  release(i) {
    this.state[i] = AWAKE;
    this.calm[i] = 0;
  }

  isFixed(i) {
    return this.state[i] === FIXED;
  }

  quiet() {
    for (let i = 0; i < this.count; i++) if (this.state[i] === AWAKE && !this.gone[i]) return false;
    return true;
  }

  step(dt) {
    const h = dt / SUBSTEPS;
    this.time += dt;
    for (let s = 0; s < SUBSTEPS; s++) {
      for (let i = 0; i < this.count; i++) {
        if (this.state[i] === AWAKE) this.vel[i * 3 + 1] -= GRAVITY * h;
      }
      this.used = 0;
      this.findContacts(h);
      for (let t = 0; t < TURNS; t++) {
        for (let c = 0; c < this.used; c++) this.solve(this.contacts[c]);
      }
      this.moveAll(h);
    }
    this.rest(dt);
  }

  // Motion

  turn(i) {
    const [x, y, z, w] = this.quat.subarray(i * 4, i * 4 + 4);
    const a = this.axes;
    const o = i * 9;
    a[o] = 1 - 2 * (y * y + z * z);
    a[o + 1] = 2 * (x * y + w * z);
    a[o + 2] = 2 * (x * z - w * y);
    a[o + 3] = 2 * (x * y - w * z);
    a[o + 4] = 1 - 2 * (x * x + z * z);
    a[o + 5] = 2 * (y * z + w * x);
    a[o + 6] = 2 * (x * z + w * y);
    a[o + 7] = 2 * (y * z - w * x);
    a[o + 8] = 1 - 2 * (x * x + y * y);
  }

  moveAll(h) {
    const { pos, quat, vel, spin } = this;
    for (let i = 0; i < this.count; i++) {
      if (this.state[i] !== AWAKE) continue;
      const p = i * 3;
      const q = i * 4;
      const rolling = this.ball[i] && pos[p + 1] < this.half[p] + 0.02;
      const drag = 1 - (rolling ? ROLL : 0.6) * h;
      if (rolling) {
        vel[p] *= drag;
        vel[p + 2] *= drag;
      }
      for (let k = 0; k < 3; k++) {
        pos[p + k] += vel[p + k] * h;
        spin[p + k] *= drag;
      }
      const wx = spin[p] * h * 0.5;
      const wy = spin[p + 1] * h * 0.5;
      const wz = spin[p + 2] * h * 0.5;
      const x = quat[q];
      const y = quat[q + 1];
      const z = quat[q + 2];
      const w = quat[q + 3];
      const nx = x + wx * w + wy * z - wz * y;
      const ny = y + wy * w + wz * x - wx * z;
      const nz = z + wz * w + wx * y - wy * x;
      const nw = w - wx * x - wy * y - wz * z;
      const size = Math.hypot(nx, ny, nz, nw);
      quat[q] = nx / size;
      quat[q + 1] = ny / size;
      quat[q + 2] = nz / size;
      quat[q + 3] = nw / size;
      this.turn(i);
    }
  }

  rest(dt) {
    const { vel, spin, calm } = this;
    for (let i = 0; i < this.count; i++) {
      if (this.state[i] !== AWAKE) continue;
      const p = i * 3;
      const moving = Math.hypot(vel[p], vel[p + 1], vel[p + 2]) + Math.hypot(spin[p], spin[p + 1], spin[p + 2]) * 0.5;
      calm[i] = moving < STILL ? calm[i] + dt : 0;
      if (calm[i] > NAP) {
        this.state[i] = ASLEEP;
        vel.fill(0, p, p + 3);
        spin.fill(0, p, p + 3);
      }
    }
  }

  // Contacts

  findContacts(h) {
    const grid = new Map();
    const big = [];
    const { pos } = this;
    for (let i = 0; i < this.count; i++) {
      if (this.gone[i]) continue;
      if (this.state[i] === AWAKE) {
        this.flatContacts(i, GROUND, BOUNCE, h);
        for (const wall of this.walls) this.flatContacts(i, wall, WALL_BOUNCE, h);
      }
      if (this.ball[i]) {
        big.push(i);
        continue;
      }
      const key = this.cell(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      const list = grid.get(key);
      if (list) list.push(i);
      else grid.set(key, [i]);
    }
    for (let i = 0; i < this.count; i++) {
      if (this.gone[i] || this.ball[i] || this.state[i] !== AWAKE) continue;
      const p = i * 3;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const list = grid.get(this.cell(pos[p] + dx * 2, pos[p + 1] + dy * 2, pos[p + 2] + dz * 2));
            if (!list) continue;
            for (const j of list) if (j !== i && (this.state[j] !== AWAKE || j > i)) this.pair(i, j, h);
          }
        }
      }
    }
    for (const i of big) {
      for (let j = 0; j < this.count; j++) {
        if (j === i || this.gone[j] || (this.ball[j] && j < i)) continue;
        if (this.state[i] === AWAKE || this.state[j] === AWAKE) this.ballPair(i, j, h);
      }
    }
  }

  cell(x, y, z) {
    return (Math.floor(x / 2) + 512) * 1048576 + (Math.floor(y / 2) + 512) * 1024 + Math.floor(z / 2) + 512;
  }

  /** Keeps a body on the inner side of a flat surface: the ground or a wall. */
  flatContacts(i, { n: [nx, ny, nz], d }, bounce, h) {
    const { pos, half, axes } = this;
    const p = i * 3;
    const x = pos[p];
    const y = pos[p + 1];
    const z = pos[p + 2];
    const gap = x * nx + y * ny + z * nz - d;
    if (gap > this.reach[i] + 0.05) return;
    if (this.ball[i]) {
      if (gap < half[p]) this.contact(i, -1, nx, ny, nz, x - nx * gap, y - ny * gap, z - nz * gap, half[p] - gap, h, bounce);
      return;
    }
    const o = i * 9;
    for (let c = 0; c < 8; c++) {
      const sx = (c & 1 ? 1 : -1) * half[p];
      const sy = (c & 2 ? 1 : -1) * half[p + 1];
      const sz = (c & 4 ? 1 : -1) * half[p + 2];
      const cx = x + axes[o] * sx + axes[o + 3] * sy + axes[o + 6] * sz;
      const cy = y + axes[o + 1] * sx + axes[o + 4] * sy + axes[o + 7] * sz;
      const cz = z + axes[o + 2] * sx + axes[o + 5] * sy + axes[o + 8] * sz;
      const depth = d - (cx * nx + cy * ny + cz * nz);
      if (depth < 0) continue;
      this.contact(i, -1, nx, ny, nz, cx + nx * depth, cy + ny * depth, cz + nz * depth, depth, h, bounce);
    }
  }

  /** Half the width of a box measured along a direction. */
  extent(i, nx, ny, nz) {
    const { half, axes } = this;
    const p = i * 3;
    const o = i * 9;
    let sum = 0;
    for (let k = 0; k < 3; k++) {
      sum += half[p + k] * Math.abs(axes[o + k * 3] * nx + axes[o + k * 3 + 1] * ny + axes[o + k * 3 + 2] * nz);
    }
    return sum;
  }

  pair(a, b, h) {
    const { pos, axes } = this;
    const pa = a * 3;
    const pb = b * 3;
    const dx = pos[pa] - pos[pb];
    const dy = pos[pa + 1] - pos[pb + 1];
    const dz = pos[pa + 2] - pos[pb + 2];
    const near = this.reach[a] + this.reach[b];
    if (dx * dx + dy * dy + dz * dz > near * near) return;

    // The face the boxes overlap least along is the one they touch with.
    let least = Infinity;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let owner = b;
    for (let k = 0; k < 6; k++) {
      const body = k < 3 ? b : a;
      const o = body * 9 + (k % 3) * 3;
      const ax = axes[o];
      const ay = axes[o + 1];
      const az = axes[o + 2];
      const gap = dx * ax + dy * ay + dz * az;
      const overlap = this.extent(a, ax, ay, az) + this.extent(b, ax, ay, az) - Math.abs(gap);
      if (overlap <= 0) return;
      // Prefer the face already chosen unless this one is clearly better.
      if (overlap < least - 0.002) {
        const flip = gap < 0 ? -1 : 1;
        least = overlap;
        owner = body;
        nx = ax * flip;
        ny = ay * flip;
        nz = az * flip;
      }
    }
    if (this.wakes(a, b, nx, ny, nz) === false) return;

    const flat = owner; // has the touching face
    const other = owner === b ? a : b; // its corners press into that face
    const toward = owner === b ? 1 : -1;
    const face = this.extent(flat, nx, ny, nz);
    const { half } = this;
    const pf = flat * 3;
    const po = other * 3;
    const of = flat * 9;
    const oo = other * 9;
    let found = 0;
    for (let c = 0; c < 8; c++) {
      const sx = (c & 1 ? 1 : -1) * half[po];
      const sy = (c & 2 ? 1 : -1) * half[po + 1];
      const sz = (c & 4 ? 1 : -1) * half[po + 2];
      const x = pos[po] + axes[oo] * sx + axes[oo + 3] * sy + axes[oo + 6] * sz;
      const y = pos[po + 1] + axes[oo + 1] * sx + axes[oo + 4] * sy + axes[oo + 7] * sz;
      const z = pos[po + 2] + axes[oo + 2] * sx + axes[oo + 5] * sy + axes[oo + 8] * sz;
      const rx = x - pos[pf];
      const ry = y - pos[pf + 1];
      const rz = z - pos[pf + 2];
      const depth = face - (rx * nx + ry * ny + rz * nz) * toward;
      if (depth <= 0) continue;
      let inside = true;
      for (let k = 0; k < 3 && inside; k++) {
        const along = rx * axes[of + k * 3] + ry * axes[of + k * 3 + 1] + rz * axes[of + k * 3 + 2];
        inside = Math.abs(along) <= half[pf + k] + 0.02;
      }
      if (!inside) continue;
      this.contact(a, b, nx, ny, nz, x, y, z, Math.min(depth, least), h);
      found++;
    }
    if (!found) {
      const t = this.extent(b, nx, ny, nz) - least / 2;
      const x = (pos[pa] + pos[pb]) / 2;
      const y = (pos[pa + 1] + pos[pb + 1]) / 2;
      const z = (pos[pa + 2] + pos[pb + 2]) / 2;
      const fix = t - ((x - pos[pb]) * nx + (y - pos[pb + 1]) * ny + (z - pos[pb + 2]) * nz);
      this.contact(a, b, nx, ny, nz, x + nx * fix, y + ny * fix, z + nz * fix, least, h);
    }
  }

  ballPair(a, b, h) {
    const { pos, half, axes } = this;
    const pa = a * 3;
    const pb = b * 3;
    const r = half[pa];
    const dx = pos[pa] - pos[pb];
    const dy = pos[pa + 1] - pos[pb + 1];
    const dz = pos[pa + 2] - pos[pb + 2];
    const near = r + this.reach[b];
    if (dx * dx + dy * dy + dz * dz > near * near) return;

    let x = pos[pb];
    let y = pos[pb + 1];
    let z = pos[pb + 2];
    let skin = this.ball[b] ? half[pb] : 0;
    if (!this.ball[b]) {
      const o = b * 9;
      for (let k = 0; k < 3; k++) {
        const ax = axes[o + k * 3];
        const ay = axes[o + k * 3 + 1];
        const az = axes[o + k * 3 + 2];
        const limit = half[pb + k];
        const along = Math.max(-limit, Math.min(limit, dx * ax + dy * ay + dz * az));
        x += ax * along;
        y += ay * along;
        z += az * along;
      }
    }
    let nx = pos[pa] - x;
    let ny = pos[pa + 1] - y;
    let nz = pos[pa + 2] - z;
    const far = Math.hypot(nx, ny, nz);
    if (far > r + skin) return;
    if (far < 1e-6) {
      const size = Math.hypot(dx, dy, dz) || 1;
      nx = dx / size;
      ny = dy / size || 1e-3;
      nz = dz / size;
    } else {
      nx /= far;
      ny /= far;
      nz /= far;
    }
    if (this.wakes(a, b, nx, ny, nz) === false) return;
    this.contact(a, b, nx, ny, nz, x + nx * skin, y + ny * skin, z + nz * skin, r + skin - far, h);
  }

  /** A hard enough knock frees a fixed block or wakes a sleeping one. */
  wakes(a, b, nx, ny, nz) {
    const { vel, state } = this;
    const pa = a * 3;
    const pb = b * 3;
    const closing = -((vel[pa] - vel[pb]) * nx + (vel[pa + 1] - vel[pb + 1]) * ny + (vel[pa + 2] - vel[pb + 2]) * nz);
    for (const [i, by] of [[a, b], [b, a]]) {
      if (state[i] === FIXED && closing > BREAK) {
        this.release(i);
        this.onHit(i, by);
      } else if (state[i] === ASLEEP && closing > WAKE) {
        this.release(i);
      }
    }
    return state[a] === AWAKE || state[b] === AWAKE;
  }

  contact(a, b, nx, ny, nz, x, y, z, depth, h, bounce = BOUNCE) {
    const { pos, contacts } = this;
    const c = (contacts[this.used] ??= {});
    this.used++;
    c.a = a;
    c.b = b;
    c.nx = nx;
    c.ny = ny;
    c.nz = nz;
    c.ax = x - pos[a * 3];
    c.ay = y - pos[a * 3 + 1];
    c.az = z - pos[a * 3 + 2];
    c.bx = b < 0 ? 0 : x - pos[b * 3];
    c.by = b < 0 ? 0 : y - pos[b * 3 + 1];
    c.bz = b < 0 ? 0 : z - pos[b * 3 + 2];

    // Two directions across the surface, for friction.
    if (Math.abs(nx) > 0.7) {
      const s = 1 / Math.hypot(ny, nx);
      c.tx = -ny * s;
      c.ty = nx * s;
      c.tz = 0;
    } else {
      const s = 1 / Math.hypot(ny, nz);
      c.tx = 0;
      c.ty = -nz * s;
      c.tz = ny * s;
    }
    c.ux = ny * c.tz - nz * c.ty;
    c.uy = nz * c.tx - nx * c.tz;
    c.uz = nx * c.ty - ny * c.tx;

    c.ma = this.lightness(a);
    c.mb = b < 0 ? 0 : this.lightness(b);
    c.ia = this.twist(a);
    c.ib = b < 0 ? 0 : this.twist(b);
    c.kn = this.ease(c, nx, ny, nz);
    c.kt = this.ease(c, c.tx, c.ty, c.tz);
    c.ku = this.ease(c, c.ux, c.uy, c.uz);
    const closing = -this.speed(c, nx, ny, nz);
    if (closing > TAP) this.tap(a, b, closing, x);
    c.want = Math.min(4, (PUSH / h) * Math.max(0, depth - SLOP)) + (closing > 2 ? closing * bounce : 0);
    c.n = 0;
    c.t = 0;
    c.u = 0;
  }

  tap(a, b, speed, x) {
    const quiet = this.time - this.tapped[a] > HUSH;
    this.tapped[a] = this.time;
    if (b >= 0) this.tapped[b] = this.time;
    if (quiet) this.onTap(a, speed, x);
  }

  lightness(i) {
    return this.state[i] === AWAKE ? 1 / this.mass[i] : 0;
  }

  twist(i) {
    const size = this.half[i * 3];
    const shape = this.ball[i] ? 0.4 * size * size : (2 / 3) * size * size;
    return this.lightness(i) / shape;
  }

  /** How readily the two bodies give way along a direction, inverted. */
  ease(c, x, y, z) {
    const cross = (rx, ry, rz) => (ry * z - rz * y) ** 2 + (rz * x - rx * z) ** 2 + (rx * y - ry * x) ** 2;
    return 1 / (c.ma + c.mb + c.ia * cross(c.ax, c.ay, c.az) + c.ib * cross(c.bx, c.by, c.bz));
  }

  /** Speed of a against b at the contact, along a direction. */
  speed(c, x, y, z) {
    const { vel, spin } = this;
    const a = c.a * 3;
    let vx = vel[a] + spin[a + 1] * c.az - spin[a + 2] * c.ay;
    let vy = vel[a + 1] + spin[a + 2] * c.ax - spin[a] * c.az;
    let vz = vel[a + 2] + spin[a] * c.ay - spin[a + 1] * c.ax;
    if (c.b >= 0) {
      const b = c.b * 3;
      vx -= vel[b] + spin[b + 1] * c.bz - spin[b + 2] * c.by;
      vy -= vel[b + 1] + spin[b + 2] * c.bx - spin[b] * c.bz;
      vz -= vel[b + 2] + spin[b] * c.by - spin[b + 1] * c.bx;
    }
    return vx * x + vy * y + vz * z;
  }

  push(c, x, y, z) {
    const { vel, spin } = this;
    const a = c.a * 3;
    vel[a] += x * c.ma;
    vel[a + 1] += y * c.ma;
    vel[a + 2] += z * c.ma;
    spin[a] += (c.ay * z - c.az * y) * c.ia;
    spin[a + 1] += (c.az * x - c.ax * z) * c.ia;
    spin[a + 2] += (c.ax * y - c.ay * x) * c.ia;
    if (c.b < 0) return;
    const b = c.b * 3;
    vel[b] -= x * c.mb;
    vel[b + 1] -= y * c.mb;
    vel[b + 2] -= z * c.mb;
    spin[b] -= (c.by * z - c.bz * y) * c.ib;
    spin[b + 1] -= (c.bz * x - c.bx * z) * c.ib;
    spin[b + 2] -= (c.bx * y - c.by * x) * c.ib;
  }

  solve(c) {
    const before = c.n;
    c.n = Math.max(0, c.n + (c.want - this.speed(c, c.nx, c.ny, c.nz)) * c.kn);
    const n = c.n - before;
    this.push(c, c.nx * n, c.ny * n, c.nz * n);

    const limit = GRIP * c.n;
    const t0 = c.t;
    c.t = Math.max(-limit, Math.min(limit, c.t - this.speed(c, c.tx, c.ty, c.tz) * c.kt));
    const t = c.t - t0;
    this.push(c, c.tx * t, c.ty * t, c.tz * t);
    const u0 = c.u;
    c.u = Math.max(-limit, Math.min(limit, c.u - this.speed(c, c.ux, c.uy, c.uz) * c.ku));
    const u = c.u - u0;
    this.push(c, c.ux * u, c.uy * u, c.uz * u);
  }
}
