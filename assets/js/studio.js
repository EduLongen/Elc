// Shapes and light shared by everything in the scene.
import * as THREE from "../vendor/three.js";

/** A box with softened edges. */
export function softBox(width, height, depth, radius) {
  const geometry = new THREE.BoxGeometry(width, height, depth, 3, 3, 3);
  const { position, normal } = geometry.attributes;
  const half = { x: width / 2, y: height / 2, z: depth / 2 };
  const v = new THREE.Vector3();
  const core = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    for (const k of ["x", "y", "z"]) {
      const flat = half[k] - radius;
      if (Math.abs(v[k]) < half[k] * 0.98) v[k] = Math.sign(v[k]) * flat;
      core[k] = Math.min(flat, Math.max(-flat, v[k]));
    }
    v.sub(core).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
    position.setXYZ(i, core.x + v.x * radius, core.y + v.y * radius, core.z + v.z * radius);
  }
  return geometry;
}

/**
 * What shiny things reflect: a pale room with a large lamp above and one to
 * the left. A darker floor gives polished metal more contrast.
 */
export function studioLight(renderer, { walls = 0.55, floor = 0.9 } = {}) {
  const room = new THREE.Scene();
  const add = (geometry, brightness, side = THREE.FrontSide) => {
    const color = new THREE.Color().setRGB(brightness, brightness, brightness * 1.02);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side }));
    room.add(mesh);
    return mesh;
  };
  add(new THREE.BoxGeometry(40, 40, 40), walls, THREE.BackSide);
  add(new THREE.BoxGeometry(26, 0.5, 20), 5).position.set(0, 18, 4);
  add(new THREE.BoxGeometry(0.5, 18, 14), 3).position.set(-18, 4, 8);
  add(new THREE.BoxGeometry(40, 0.5, 40), floor).position.set(0, -19, 0);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.03);
  generator.dispose();
  return texture;
}
