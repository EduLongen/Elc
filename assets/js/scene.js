// The home page: a name built from blocks, and something to knock it down with.
import * as THREE from "../vendor/three.js";
import { makeCatapult } from "./catapult.js";
import { along, arrival, pullTo, riseFor, throwBall, touches } from "./logic/aim.js";
import { buildWall, fallen } from "./logic/blocks.js";
import { GRAVITY, World } from "./logic/physics.js";
import { makeSlingshot } from "./slingshot.js";
import { softBox, studioLight } from "./studio.js";

const INK = "#1d1d1f";
const GRAPHITE = "#434347";
const PALE = "#d2d2d7";
const SILVER = "#b9b9c0";
const RUBBER = "#2f2f33";
const BLUE = "#0052cc"; // the ball, the only colour on the page
const DOT = "#8e8e93";

const BALLS = 12;
const BALL_SIZE = 0.65;
const BALL_WEIGHT = 9;
const BLAST = 1.7; // blocks this close to a direct hit come loose with it
const DOTS = 16;
const TILT = 0.15; // camera looks down by this much
const ROOM = 14; // from the name to the wall behind it
const FADE = 0.35; // seconds for old balls to shrink away
const CONTACT = 2.2; // the ball joins the physics this far from the wall
const FEEBLE = 0.12; // weaker pulls than this keep the ball

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function startScene(stage, { words, onShot, onLand }) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 600);

  scene.environment = studioLight(renderer);
  const sun = new THREE.DirectionalLight("#fff", 1.6);
  sun.position.set(-13, 40, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 30, bottom: -30, near: 1, far: 130 });
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.ShadowMaterial({ color: INK, opacity: 0.2, depthWrite: false }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // The wall behind the name is as white as the page, so only shadows show it.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), ground.material);
  backdrop.position.set(0, 100, -ROOM); // it stands on the ground
  backdrop.receiveShadow = true;
  scene.add(backdrop);

  // The wall

  const wall = buildWall(words);
  const total = wall.blocks.length;
  const MOSTLY = Math.ceil(total * 0.7);
  const world = new World(total + BALLS);
  const cubes = new THREE.InstancedMesh(
    softBox(1, 1, 1, 0.09),
    new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.42 }),
    total,
  );
  cubes.castShadow = cubes.receiveShadow = true;
  cubes.frustumCulled = false;
  const tint = new THREE.Color();
  wall.blocks.forEach((b, i) => {
    world.addBox(b.x, b.y, 0, 0.485, b.h / 2 - 0.01, 0.485, true);
    cubes.setColorAt(i, tint.set(b.shelf ? PALE : GRAPHITE).offsetHSL(0, 0, rand(-0.004, 0.004)));
  });
  scene.add(cubes);

  const shots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(BALL_SIZE, 40, 24),
    new THREE.MeshPhysicalMaterial({ color: BLUE, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
    BALLS + 1, // the last one is ready to be thrown
  );
  shots.castShadow = true;
  shots.frustumCulled = false;
  scene.add(shots);
  for (let i = 0; i < BALLS; i++) world.gone[world.addBall(0, -50, 0, BALL_SIZE, BALL_WEIGHT)] = 1;
  let nextBall = 0;
  const fade = new Float64Array(BALLS); // seconds left of each ball shrinking away

  const materials = {
    metal: new THREE.MeshStandardMaterial({
      color: SILVER,
      metalness: 1,
      roughness: 0.27,
      envMap: studioLight(renderer, { walls: 0.8, floor: 0.12 }),
    }),
    dark: new THREE.MeshStandardMaterial({ color: RUBBER, metalness: 0.3, roughness: 0.5 }),
  };
  const weapons = { catapult: makeCatapult(materials), slingshot: makeSlingshot(materials) };
  let weapon = weapons.catapult;
  for (const each of Object.values(weapons)) {
    each.root.visible = each === weapon;
    scene.add(each.root);
  }

  const dots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 16, 10),
    new THREE.MeshBasicMaterial({ color: DOT }),
    DOTS,
  );
  dots.frustumCulled = false;
  dots.visible = false;
  scene.add(dots);

  // Damage

  const loose = new Set();
  const falling = []; // blocks that have lost support, waiting their moment
  let clock = 0;

  function letGo(i) {
    if (loose.has(i)) return;
    loose.add(i);
    if (world.isFixed(i)) world.release(i);
    if (loose.size === MOSTLY) tidyLater();
  }

  world.onHit = (block, by) => {
    if (block >= total) return;
    letGo(block);
    if (by >= total) {
      const p = block * 3;
      const b = by * 3;
      for (let i = 0; i < total; i++) {
        if (!world.isFixed(i)) continue;
        const gap = Math.hypot(world.pos[i * 3] - world.pos[p], world.pos[i * 3 + 1] - world.pos[p + 1]);
        if (gap > BLAST) continue;
        letGo(i);
        for (let k = 0; k < 3; k++) {
          world.vel[i * 3 + k] = world.vel[b + k] * rand(0.1, 0.35) + rand(-1.5, 1.5);
          world.spin[i * 3 + k] = rand(-4, 4);
        }
      }
    }
    for (const i of fallen(wall.blocks, loose)) {
      if (falling.some((f) => f.block === i)) continue;
      const gap = Math.hypot(world.pos[i * 3] - world.pos[block * 3], world.pos[i * 3 + 1] - world.pos[block * 3 + 1]);
      falling.push({ block: i, at: clock + 0.05 + gap * 0.03 + rand(0, 0.12) });
    }
  };

  // What landed since the last frame, for the sound.
  const landings = [];
  world.onTap = (body, speed, x) =>
    landings.push({
      speed,
      x: clamp(x / (wall.cols / 2), -1, 1),
      pitch: body >= total ? 0.8 : wall.blocks[body].shelf ? 1.25 : 1, // bigger things sound deeper
    });

  function crumble() {
    for (let f = falling.length - 1; f >= 0; f--) {
      if (falling[f].at > clock) continue;
      const i = falling[f].block;
      falling.splice(f, 1);
      letGo(i);
      for (let k = 0; k < 3; k++) world.spin[i * 3 + k] = rand(-0.9, 0.9);
      world.vel[i * 3 + 2] = rand(-0.8, 1.2);
    }
  }

  // Flying into place, on arrival and when rebuilding

  let flights = null;
  const home = new THREE.Quaternion();

  function flyHome(from) {
    falling.length = 0;
    airborne.length = 0;
    loose.clear();
    for (let i = 0; i < BALLS; i++) {
      if (!world.gone[total + i] && !calm.matches) fade[i] = FADE;
      world.gone[total + i] = 1;
    }
    flights = calm.matches
      ? null
      : wall.blocks.map((b, i) => ({ ...from(b, i), wait: b.col * 0.014 + b.row * 0.035 }));
    wall.blocks.forEach((b, i) => world.place(i, b.x, b.y, 0, true));
    clock = 0;
    wakeUp();
  }

  const arrive = () =>
    flyHome((b) => ({ p: new THREE.Vector3(b.x, b.y + 26, 0), q: new THREE.Quaternion(), arc: 0 }));

  const rebuild = () =>
    flyHome((b, i) => ({
      p: new THREE.Vector3().fromArray(world.pos, i * 3),
      q: new THREE.Quaternion().fromArray(world.quat, i * 4),
      arc: loose.has(i) ? 3 : 0,
    }));

  // The name rebuilds itself: soon once most of it is down, later if left alone.
  let tidying = 0;
  function tidyLater() {
    clearTimeout(tidying);
    tidying = setTimeout(() => {
      if (pulling) return;
      if (loose.size || world.gone.subarray(total).includes(0)) rebuild();
    }, loose.size >= MOSTLY ? 4000 : 12000);
  }

  // Aiming. A pull is {right, up}: the way the ball will go on the screen, and
  // its length is the force, from 0 to 1.

  const pull = { right: 0, up: 0 };
  const from = [0, 0, 0]; // where the ball leaves the weapon
  let rise = 1;
  let lift = 1; // how far up the screen a ball sent "up" goes, for each unit it travels
  let full = 60; // speed at full force
  let unit = 0.04; // size of one screen pixel where the weapon stands
  let longest = 140; // the longest pull, in pixels
  let big = 1; // size of the ball in the weapon, compared with one at the wall
  let pulling = null;
  let demo = -1; // seconds into showing how it works, or -1

  const force = () => Math.hypot(pull.right, pull.up);

  function velocity() {
    const up = Math.max(pull.up, 0.15 * force()) / lift; // never away from the wall
    return throwBall(pull.right * full, up * full, rise);
  }

  const back = new THREE.Vector3();

  /** Draws the weapon back, the opposite way to the shot and towards the camera. */
  function drawBack(right, up) {
    const share = Math.hypot(right, up);
    const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
    back.set(-right, -up * cos + 0.5 * share * sin, up * sin + 0.5 * share * cos);
    weapon.hold(share, back.multiplyScalar(longest * unit));
  }

  function setPull(right, up) {
    const over = Math.max(1, Math.hypot(right, up));
    pull.right = right / over;
    pull.up = up / over;
    const [x, , z] = velocity();
    weapon.face(x, z);
    weapon.muzzle(spot).toArray(from);
    drawBack(pull.right, pull.up);
    dots.visible = force() >= FEEBLE;
    drawPath();
    wakeUp();
  }

  function showHow() {
    if (!weapon.ready || pulling || dots.visible || flights) return;
    demo = 0;
    wakeUp();
  }

  function drop() {
    dots.visible = false;
    wakeUp();
  }

  const place = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const spot = new THREE.Vector3();

  /** Seconds until the ball gets to depth z, the ground or the side of the screen. */
  const flightTime = (v, z) =>
    Math.min(
      arrival(from, v, GRAVITY, BALL_SIZE, z),
      ...world.walls.map((side) => touches(from, v, GRAVITY, side, BALL_SIZE)),
    );

  function drawPath() {
    const v = velocity();
    const end = Math.min(flightTime(v, 0), 0.15 + (2 * v[1]) / GRAVITY);
    for (let i = 0; i < DOTS; i++) {
      spot.fromArray(along(from, v, GRAVITY, (end * (i + 1)) / DOTS));
      dots.setMatrixAt(i, place.compose(spot, home, size.setScalar(unit * (3.4 - (1.4 * i) / DOTS))));
    }
    dots.instanceMatrix.needsUpdate = true;
  }

  // Balls on their way to the wall. They follow the dotted path exactly, then
  // join the physics just before they arrive.
  const airborne = [];

  function shoot() {
    if (force() < FEEBLE) {
      weapon.letGo();
      drop();
      return;
    }
    const v = velocity();
    weapon.letGo(() => {
      const slot = nextBall;
      nextBall = (nextBall + 1) % BALLS;
      world.gone[total + slot] = 1;
      fade[slot] = 0;
      airborne.push({ slot, from: [...from], v, t: 0, end: flightTime(v, CONTACT) });
      tidyLater();
    });
    onShot();
    drop();
  }

  function flyBalls(dt) {
    for (let i = airborne.length - 1; i >= 0; i--) {
      const ball = airborne[i];
      ball.t += dt;
      const now = along(ball.from, ball.v, GRAVITY, Math.min(ball.t, ball.end));
      if (ball.t >= ball.end) {
        const id = total + ball.slot;
        world.place(id, now[0], Math.max(now[1], BALL_SIZE), now[2], false);
        world.vel.set([ball.v[0], ball.v[1] - GRAVITY * ball.end, Math.max(ball.v[2], -45)], id * 3);
        world.spin.set([rand(-3, 3), rand(-3, 3), -8], id * 3);
      }
      if (ball.t >= ball.end || now[1] < ball.from[1] - 400 * unit) airborne.splice(i, 1);
    }
  }

  // Pointer: press anywhere, pull back, let go.

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !weapon.ready || flights) return;
    demo = -1;
    canvas.setPointerCapture(event.pointerId);
    pulling = { x: event.clientX, y: event.clientY, moved: false };
    canvas.classList.add("pulling");
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!pulling) return;
    const x = event.clientX - pulling.x;
    const y = event.clientY - pulling.y;
    if (!pulling.moved && Math.hypot(x, y) < 4) return;
    pulling.moved = true;
    setPull(-x / longest, y / longest);
  });
  const finish = (fired) => () => {
    if (!pulling) return;
    const { moved } = pulling;
    pulling = null;
    canvas.classList.remove("pulling");
    if (moved && fired) shoot();
    else if (moved) {
      weapon.letGo();
      drop();
    } else {
      weapon.letGo();
      showHow(); // a plain click shows how it works
    }
    tidyLater();
  };
  canvas.addEventListener("pointerup", finish(true));
  canvas.addEventListener("pointercancel", finish(false));

  // Keyboard: move the point the ball will hit.

  const target = [0, 6, 0];

  function aimAtTarget() {
    if (!weapon.ready) return;
    demo = -1;
    const { x, z } = weapon.root.position;
    weapon.face(target[0] - x, -z);
    weapon.muzzle(spot).toArray(from);
    const wanted = pullTo(from, target, rise, GRAVITY);
    setPull(wanted.right / full, (wanted.up * lift) / full);
  }

  // Drawing

  const ray = new THREE.Raycaster();
  const corner = new THREE.Vector2();
  const forward = new THREE.Vector3();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  function fit() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const aspect = width / height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);

    const share = clamp(0.92 - (aspect - 0.6) * 0.28, 0.64, 0.92); // of the width the name takes
    const across = Math.max(wall.cols / share, 27 * aspect);
    const tall = across / aspect;
    const distance = tall / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const middle = wall.height / 2 - tall * 0.05;
    camera.position.set(0, middle + distance * Math.sin(TILT), distance * Math.cos(TILT));
    camera.lookAt(0, middle, 0);
    camera.updateMatrixWorld();

    // Nothing leaves the room: its sides and front are the edges of the screen.
    const high = (camera.fov * Math.PI) / 360;
    const wide = Math.atan(Math.tan(high) * aspect);
    const edges = [
      [Math.cos(wide), 0, -Math.sin(wide)],
      [-Math.cos(wide), 0, -Math.sin(wide)],
      [0, Math.cos(high), -Math.sin(high)],
    ];
    world.walls = edges.map((inward) => {
      spot.fromArray(inward).applyQuaternion(camera.quaternion);
      return { n: spot.toArray(), d: spot.dot(camera.position) };
    });
    world.walls.push({ n: [0, 0, 1], d: -ROOM });

    // The weapon keeps its size on the screen, bottom left.
    const small = Math.min(width, height);
    longest = clamp(small * 0.18, 90, 150);
    corner.set(aspect > 1 ? -0.68 : -0.48, aspect > 1 ? -0.62 : -0.66);
    ray.setFromCamera(corner, camera);
    ray.ray.intersectPlane(floor, spot);
    camera.getWorldDirection(forward);
    unit = ((tall / height) * forward.dot(spot.clone().sub(camera.position))) / distance;
    const scale = clamp(small * 0.041, 25, 36);
    weapon.root.position.copy(spot);
    weapon.root.scale.setScalar(scale * unit);
    weapon.face(-spot.x, -spot.z);
    big = (weapon.ballRadius * scale * unit) / BALL_SIZE;
    stage.style.setProperty("--hint-x", `${((corner.x + 1) / 2) * width + weapon.size[0] * scale}px`);
    stage.style.setProperty("--hint-y", `${((1 - corner.y) / 2) * height - weapon.size[1] * scale}px`);

    // Its shadow has to fit in what the sun can see.
    sun.shadow.camera.bottom = -Math.max(30, spot.z * 0.9 + 8);
    sun.shadow.camera.updateProjectionMatrix();

    // Full force reaches a little past the far corner of the name.
    weapon.muzzle(spot).toArray(from);
    rise = riseFor(from, wall.height);
    lift = Math.sin(rise) * Math.cos(TILT) + Math.cos(rise) * Math.sin(TILT);
    const far = pullTo(from, [wall.cols / 2, wall.height, 0], rise, GRAVITY);
    full = Math.hypot(far.right, far.up * lift) * 1.06;
    wakeUp();
  }

  const q = new THREE.Quaternion();

  function drawBlocks() {
    let flying = false;
    wall.blocks.forEach((b, i) => {
      size.set(0.98, b.h * 0.98, 0.98);
      spot.fromArray(world.pos, i * 3);
      q.fromArray(world.quat, i * 4);
      const f = flights?.[i];
      if (f) {
        const t = clamp((clock - f.wait) / 0.75, 0, 1);
        const ease = 1 - (1 - t) ** 3;
        spot.lerp(f.p, 1 - ease);
        spot.y += Math.sin(Math.PI * ease) * f.arc;
        q.slerp(f.q, 1 - ease);
        if (t < 1) flying = true;
      }
      cubes.setMatrixAt(i, place.compose(spot, q, size));
    });
    cubes.instanceMatrix.needsUpdate = true;
    if (!flying) flights = null;
    return flying;
  }

  function drawBalls() {
    for (let i = 0; i < BALLS; i++) {
      const id = total + i;
      const seen = world.gone[id] ? fade[i] / FADE : 1;
      spot.fromArray(world.pos, id * 3);
      shots.setMatrixAt(i, place.compose(spot, home, size.setScalar(seen)));
    }
    for (const ball of airborne) {
      const near = ball.end === Infinity ? 1 : 1 - ball.t / ball.end;
      spot.fromArray(along(ball.from, ball.v, GRAVITY, ball.t));
      shots.setMatrixAt(ball.slot, place.compose(spot, home, size.setScalar(1 + (big - 1) * near)));
    }
    shots.setMatrixAt(BALLS, place.compose(weapon.ball(spot), home, size.setScalar(big * weapon.loaded)));
    shots.instanceMatrix.needsUpdate = true;
  }

  let frame = 0;
  let last = 0;
  let spare = 0;
  const TICK = 1 / 60;

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : TICK);
    last = now;
    clock += dt;

    for (let i = 0; i < BALLS; i++) fade[i] = Math.max(0, fade[i] - dt);
    flyBalls(dt);
    if (demo >= 0) {
      demo += dt;
      const share = Math.sin(Math.PI * Math.min(1, demo)) ** 2;
      drawBack(0.3 * share, 0.4 * share);
      if (demo >= 1) {
        weapon.letGo();
        demo = -1;
      }
    }
    const swinging = weapon.update(dt) || demo >= 0;
    crumble();
    if (!flights) {
      spare += dt;
      while (spare >= TICK) {
        if (!world.quiet()) world.step(TICK);
        spare -= TICK;
      }
    }
    if (landings.length) onLand(landings.splice(0));

    const flying = drawBlocks();
    drawBalls();
    renderer.render(scene, camera);
    if (flying || swinging || airborne.length || falling.length || !world.quiet()) wakeUp();
    else last = 0;
  }

  /** Draws only while something is moving. */
  function wakeUp() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }

  document.addEventListener("visibilitychange", () => {
    last = 0;
    wakeUp();
  });
  new ResizeObserver(fit).observe(stage);
  fit();
  arrive();
  if (!calm.matches) setTimeout(showHow, 1900);

  return {
    aim: aimAtTarget,
    nudge(x, y) {
      target[0] = clamp(target[0] + x, -wall.cols / 2, wall.cols / 2);
      target[1] = clamp(target[1] + y, 1, wall.height);
      aimAtTarget();
    },
    shoot() {
      if (!weapon.ready || flights) return;
      aimAtTarget();
      shoot();
    },
    choose(name) {
      if (weapons[name] === weapon) return;
      demo = -1;
      weapon.letGo();
      weapon.root.visible = false;
      weapon = weapons[name];
      weapon.root.visible = true;
      fit();
      showHow();
    },
    cancel() {
      if (!dots.visible) return;
      weapon.letGo();
      drop();
    },
  };
}
