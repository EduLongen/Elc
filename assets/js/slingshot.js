import * as THREE from "../vendor/three.js";

// Seconds.
const SNAP = 0.05; // from letting go to the ball leaving
const READY = 0.5;
const SETTLED = 0.9;
const EASE = 0.2;

const DEPTH = 0.34; // thickness of the frame, before its rounded edges
const TIP = [1.16, 4.35]; // where each band is tied
const REST = new THREE.Vector3(0, 4.12, 0.34);
const TURN = 0.55; // how much of the way it turns to face its target

const smooth = (t) => t * t * (3 - 2 * t);

/** Half an outline, mirrored to make a symmetrical shape. */
function mirrored(start, curves) {
  const shape = new THREE.Shape();
  shape.moveTo(...start);
  for (const c of curves) shape.bezierCurveTo(...c);
  const ends = [start, ...curves.map((c) => c.slice(4))];
  for (let i = curves.length - 1; i >= 0; i--) {
    const [ax, ay, bx, by] = curves[i];
    shape.bezierCurveTo(-bx, by, -ax, ay, -ends[i][0], ends[i][1]);
  }
  return shape;
}

/** A slingshot on a small stand. It faces away from the camera, along -z. */
export function makeSlingshot({ metal, dark }) {
  const root = new THREE.Group();
  const part = (geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const solid = (shape, depth, bevel, material) => {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 6,
      curveSegments: 28,
    });
    geometry.translate(0, 0, -depth / 2);
    return part(geometry, material);
  };

  // The frame, from the foot of the grip up the outside of the fork, over the
  // tip and down the inside.
  const frame = mirrored([0, 0.16], [
    [0.2, 0.16, 0.36, 0.2, 0.37, 0.42],
    [0.4, 0.95, 0.52, 1.1, 0.42, 1.72],
    [0.36, 2.2, 1.5, 2.3, 1.46, 3.5],
    [1.45, 3.9, 1.43, 4.2, 1.42, 4.45],
    [1.4, 4.68, 0.94, 4.68, 0.92, 4.45],
    [0.91, 4.2, 0.95, 3.9, 0.94, 3.6],
    [0.92, 2.95, 0.4, 2.66, 0, 2.66],
  ]);
  solid(frame, DEPTH, 0.1, metal);

  const grip = mirrored([0, 0.42], [
    [0.14, 0.42, 0.22, 0.46, 0.23, 0.62],
    [0.25, 1, 0.34, 1.15, 0.27, 1.7],
    [0.24, 1.98, 0.14, 2.06, 0, 2.06],
  ]);
  solid(grip, DEPTH + 0.2, 0.06, dark);

  const base = [[0, 0], [1.02, 0], [1.08, 0.05], [1.08, 0.13], [1.02, 0.19], [0, 0.19]];
  part(new THREE.LatheGeometry(base.map(([x, y]) => new THREE.Vector2(x, y)), 64), metal);

  // Each band is a flat ribbon, narrower at the ball.
  const ribbon = new THREE.BoxGeometry(1, 0.34, 0.05);
  const { position } = ribbon.attributes;
  for (let i = 0; i < position.count; i++) if (position.getX(i) > 0) position.setY(i, position.getY(i) * 0.6);
  const bands = [-1, 1].map((side) => {
    const tie = part(new THREE.CylinderGeometry(0.31, 0.31, 0.3, 32), dark);
    tie.scale.z = 1.02;
    tie.position.set(side * TIP[0], TIP[1] - 0.1, 0);
    return { tip: new THREE.Vector3(side * TIP[0], TIP[1] - 0.1, 0.3), side, mesh: part(ribbon, dark) };
  });

  // The strap that goes round the back of the ball.
  const ballRadius = 0.62;
  const strap = part(
    new THREE.CylinderGeometry(ballRadius * 1.05, ballRadius * 1.05, 0.22, 40, 1, true, -Math.PI / 2, Math.PI),
    dark,
  );

  const pouch = REST.clone();
  const start = new THREE.Vector3(); // how far it is pulled, from REST
  const behind = new THREE.Vector3(0, 0, 1);
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  const end = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  let state = "ready"; // ready, held, shot or easing
  let clock = 0;
  let release = null;

  /** Puts the pouch at `share` of the pull. */
  function movePouch(share) {
    pouch.copy(REST).addScaledVector(start, share);
    // The strap sits square to the pull.
    z.copy(behind).addScaledVector(start, Math.max(0, share)).normalize();
    x.set(1, 0, 0).addScaledVector(z, -z.x).normalize();
    y.crossVectors(z, x);
    strap.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    strap.position.copy(pouch);
    const outward = x.clone();
    for (const { tip, side, mesh } of bands) {
      end.copy(pouch).addScaledVector(outward, side * ballRadius);
      mesh.position.lerpVectors(tip, end, 0.5);
      x.subVectors(end, tip);
      mesh.scale.x = x.length() + 0.06;
      x.normalize();
      z.crossVectors(x, y.set(0, 1, 0)).normalize();
      y.crossVectors(z, x);
      mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    }
  }
  movePouch(0);

  return {
    root,
    ballRadius,
    size: [1.9, 2.6], // half its width, and the height beside which to write
    get ready() {
      return state !== "shot" || clock >= READY;
    },
    /** How much of the next ball there is to see, 0 to 1. */
    get loaded() {
      if (state !== "shot" || release) return 1;
      return Math.min(1, Math.max(0, (clock - READY + 0.2) / 0.2));
    },
    ball: (out) => out.copy(pouch).applyMatrix4(root.matrixWorld),
    /** Turns to shoot towards (x, z). */
    face(dx, dz) {
      root.rotation.y = Math.atan2(-dx, -dz) * TURN;
      root.updateWorldMatrix(true, true);
    },
    /** Where the ball will leave from. */
    muzzle: (out) => out.copy(REST).applyMatrix4(root.matrixWorld),
    /** Pulls the ball back by `pull`, in the scene's units. */
    hold(force, pull) {
      state = "held";
      start.copy(pull).applyQuaternion(root.quaternion.clone().invert()).divideScalar(root.scale.x);
      movePouch(1);
    },
    /** Lets go. Calls onRelease as the ball leaves, or keeps the ball if there is none. */
    letGo(onRelease = null) {
      state = onRelease ? "shot" : "easing";
      clock = 0;
      release = onRelease;
    },
    /** Moves the bands. Returns true while they are still moving. */
    update(dt) {
      if (state === "ready" || state === "held") return false;
      clock += dt;
      if (state === "easing") {
        movePouch(1 - smooth(Math.min(1, clock / EASE)));
        if (clock >= EASE) state = "ready";
        return true;
      }
      if (clock < SNAP) {
        movePouch(1 - (clock / SNAP) ** 2);
        return true;
      }
      if (release) {
        release();
        release = null;
      }
      const since = clock - SNAP;
      const over = clock >= SETTLED;
      movePouch(over ? 0 : -0.25 * Math.exp(-7 * since) * Math.sin(36 * since));
      if (over) state = "ready";
      return true;
    },
  };
}
