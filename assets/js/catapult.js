import * as THREE from "../vendor/three.js";
import { softBox } from "./studio.js";

// Arm angles, measured from straight ahead.
const REST = 2.7;
const DRAW = 0.36; // how much further back a full pull takes it
const LET_GO = 1.15; // resting against the pad

// Seconds.
const SWING = 0.13;
const LOWER = SWING + 0.3; // the arm starts back down
const READY = LOWER + 0.45;
const SETTLED = SWING + 1.2;
const EASE = 0.25;

const PIVOT = [-0.5, 1.3];
const ARM = 4.1;
const BOWL = 0.88;
const WHEEL = 0.8;
const HALF = 1.05; // from the middle to each side frame

const smooth = (t) => t * t * (3 - 2 * t);

/** A small metal catapult. It faces along +x. */
export function makeCatapult({ metal, dark }) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // rocks back after a throw
  root.add(body);

  const part = (geometry, material, parent = body) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  /** A round bar between two points. */
  const bar = (from, to, radius, material = metal, parent = body) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mesh = part(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 20), material, parent);
    mesh.position.lerpVectors(a, b, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    return mesh;
  };
  const across = (x, y, half, radius, material) => bar([x, y, -half], [x, y, half], radius, material);

  const wheels = [];
  for (const side of [-1, 1]) {
    const z = side * HALF;
    part(softBox(5, 0.34, 0.26, 0.09), metal).position.set(0, 0.98, z);
    bar([-0.35, 1.05, z], [0.85, 3.3, z], 0.11);
    bar([2.05, 1.05, z], [0.85, 3.3, z], 0.11);
    for (const x of [-1.75, 1.75]) {
      const wheel = new THREE.Group();
      wheel.position.set(x, WHEEL, z + side * 0.36);
      part(new THREE.TorusGeometry(WHEEL - 0.1, 0.1, 14, 44), dark, wheel);
      bar([0, 0, -0.14], [0, 0, 0.14], 0.17, metal, wheel);
      for (let i = 0; i < 3; i++) {
        const [c, s] = [Math.cos((i * Math.PI) / 3) * 0.66, Math.sin((i * Math.PI) / 3) * 0.66];
        bar([-c, -s, 0], [c, s, 0], 0.045, metal, wheel);
      }
      body.add(wheel);
      wheels.push(wheel);
    }
    // The caps that hold the twisted rope.
    bar([...PIVOT, z + side * 0.12], [...PIVOT, z + side * 0.28], 0.36, metal);
  }
  for (const x of [-1.75, 1.75]) across(x, WHEEL, HALF + 0.3, 0.07, metal);
  across(-2.3, 0.98, HALF, 0.1, metal);
  across(2.3, 0.98, HALF, 0.1, metal);
  across(0.85, 3.3, HALF + 0.18, 0.11, metal);
  across(0.85, 3.3, 0.62, 0.21, dark); // the pad the arm strikes
  across(...PIVOT, HALF, 0.24, dark); // the rope

  const arm = new THREE.Group();
  arm.position.set(...PIVOT, 0);
  const pole = part(new THREE.CylinderGeometry(0.1, 0.19, ARM - 0.3, 20), metal, arm);
  pole.rotation.z = -Math.PI / 2;
  pole.position.x = (ARM - 0.3) / 2;
  const profile = [];
  for (let i = 0; i <= 12; i++) profile.push([BOWL, (i / 12) * 1.1]);
  for (let i = 12; i >= 0; i--) profile.push([BOWL - 0.07, (i / 12) * 1.1]);
  const bowl = part(
    new THREE.LatheGeometry(profile.map(([r, a]) => new THREE.Vector2(r * Math.sin(a), -r * Math.cos(a))), 40),
    metal,
    arm,
  );
  bowl.rotation.x = Math.PI; // the arm lies on its back when loaded
  bowl.position.set(ARM, 0.07 - BOWL, 0);
  body.add(arm);

  const ballRadius = 0.76;
  const seat = new THREE.Vector3(ARM, -ballRadius, 0);
  let state = "ready"; // ready, held, shot or easing
  let clock = 0;
  let drawn = 0;
  let release = null;

  const setArm = (angle) => {
    arm.rotation.z = angle;
    arm.updateWorldMatrix(true, false);
  };
  setArm(REST);

  function shotAngle() {
    const held = REST + DRAW * drawn;
    if (clock < SWING) return held + (LET_GO - held) * (clock / SWING) ** 2;
    const since = clock - SWING;
    const shake = Math.exp(-14 * since) * Math.sin(45 * since) * 0.07;
    return LET_GO + shake + (REST - LET_GO) * smooth(Math.min(1, Math.max(0, (clock - LOWER) / (READY - LOWER))));
  }

  return {
    root,
    ballRadius,
    size: [3.4, 2.4], // half its width, and the height beside which to write
    get ready() {
      return state !== "shot" || clock >= READY;
    },
    /** How much of the next ball there is to see, 0 to 1. */
    get loaded() {
      if (state !== "shot" || release) return 1;
      return Math.min(1, Math.max(0, (clock - READY + 0.2) / 0.2));
    },
    ball: (out) => out.copy(seat).applyMatrix4(arm.matrixWorld),
    /** Turns to throw towards (x, z). */
    face(x, z) {
      root.rotation.y = Math.atan2(-z, x);
      root.updateWorldMatrix(true, true);
    },
    /** Where the ball will leave from. */
    muzzle(out) {
      const angle = arm.rotation.z;
      setArm(LET_GO);
      out.copy(seat).applyMatrix4(arm.matrixWorld);
      setArm(angle);
      return out;
    },
    hold(force) {
      state = "held";
      drawn = force;
      setArm(REST + DRAW * force);
    },
    /** Lets go. Calls onRelease as the ball leaves, or keeps the ball if there is none. */
    letGo(onRelease = null) {
      state = onRelease ? "shot" : "easing";
      clock = 0;
      release = onRelease;
    },
    /** Moves the arm. Returns true while anything is still moving. */
    update(dt) {
      if (state === "ready" || state === "held") return false;
      clock += dt;
      if (state === "easing") {
        setArm(REST + DRAW * drawn * (1 - smooth(Math.min(1, clock / EASE))));
        if (clock >= EASE) state = "ready";
        return true;
      }
      if (release && clock >= SWING) {
        release();
        release = null;
      }
      const since = Math.max(0, clock - SWING);
      const kick = clock < SETTLED ? (0.4 + 0.6 * drawn) * Math.exp(-4 * since) : 0;
      body.position.x = -0.8 * kick * Math.sin(8 * since);
      body.rotation.z = 0.05 * kick * Math.sin(13 * since);
      for (const wheel of wheels) wheel.rotation.z = -body.position.x / WHEEL;
      setArm(shotAngle());
      if (clock >= SETTLED) state = "ready";
      return true;
    },
  };
}
