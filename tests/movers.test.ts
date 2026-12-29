import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Movers, shapeKey } from '../src/world/movers';
import { plainGlow, VERTEX_COLOR_MATERIAL } from '../src/world/paint';
import { mergeStatics } from '../src/world/Static';

const paint = (hex: number, glow = 0) => {
  const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0, flatShading: true });
  if (glow) m.emissive.set(hex);
  m.emissiveIntensity = glow;
  m.userData.fixedGlow = glow;
  return m;
};
const BOX = new THREE.BoxGeometry(1, 1, 1);

/** A moving thing: a group with the mesh `<Static moving single>` would make of it. */
const mover = (hex: number, size = 1) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size, size, size), paint(hex)));
  g.updateMatrixWorld(true);
  const { merged } = mergeStatics([g], new THREE.Matrix4(), true);
  g.add(merged);
  return { g, mesh: merged.children[0] as THREE.Mesh };
};
const row = (n: number, hex = 0xff0000, glow = 0, geometry: THREE.BufferGeometry = BOX) => {
  const m = new THREE.InstancedMesh(geometry, paint(hex, glow), n);
  for (let i = 0; i < n; i++) m.setMatrixAt(i, new THREE.Matrix4().setPosition(i, 0, 0));
  return m;
};
const frame = (scene: THREE.Scene, movers: Movers) => {
  scene.updateMatrixWorld();
  movers.update();
};
const crowds = (scene: THREE.Scene) => scene.children.filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh && !(o.layers.mask === 0));
const xOf = (m: THREE.InstancedMesh) => Array.from({ length: m.count }, (_, i) => m.instanceMatrix.array[i * 16 + 12]);

describe('moving things drawn together', () => {
  it('draws them all in one mesh, each where its group is', () => {
    const scene = new THREE.Scene();
    const movers = new Movers(scene);
    const things = [mover(0xff0000), mover(0xff0000), mover(0x00ff00, 2)];
    things.forEach(({ g, mesh }) => (scene.add(g), movers.add(mesh)));
    things[1].g.position.x = 7;
    frame(scene, movers);
    const batches = scene.children.filter((o): o is THREE.BatchedMesh => (o as THREE.BatchedMesh).isBatchedMesh);
    expect(batches).toHaveLength(1);
    expect(batches[0].instanceCount).toBe(3);
    const at = new THREE.Matrix4();
    expect(batches[0].getMatrixAt(1, at).elements[12]).toBe(7);
    things[1].g.visible = false;
    frame(scene, movers);
    expect([0, 1, 2].map((i) => batches[0].getVisibleAt(i))).toEqual([true, false, true]);
  });

  it('keeps one copy of a shape, and tells shapes and colors apart', () => {
    const [a, b, c, d] = [mover(0xff0000), mover(0xff0000), mover(0x00ff00), mover(0xff0000, 2)].map((m) => shapeKey(m.mesh.geometry));
    expect(a).toBe(b);
    expect(new Set([a, c, d]).size).toBe(3);
  });

  it('makes room as things come, and reuses it when they have gone', () => {
    const scene = new THREE.Scene();
    const movers = new Movers(scene);
    for (let round = 0; round < 3; round++) {
      const things = Array.from({ length: 700 }, (_, i) => mover(i * 37 + round));
      const leave = things.map(({ mesh }) => movers.add(mesh));
      frame(scene, movers);
      const batch = scene.children.find((o): o is THREE.BatchedMesh => (o as THREE.BatchedMesh).isBatchedMesh)!;
      expect(batch.instanceCount).toBe(700);
      leave.forEach((f) => f());
      expect(batch.instanceCount).toBe(0);
    }
  });
});

describe('small groups of one shape drawn as a crowd', () => {
  it('puts every group in one mesh, in its place and with its own color and glow', () => {
    const scene = new THREE.Scene();
    const movers = new Movers(scene);
    const [a, b] = [row(2, 0xff0000), row(3, 0x0000ff, 0.6)];
    b.position.x = 100;
    [a, b].forEach((m) => (scene.add(m), movers.join(m)));
    frame(scene, movers);
    const [crowd] = crowds(scene);
    expect(crowds(scene)).toHaveLength(1);
    expect(xOf(crowd)).toEqual([0, 1, 100, 101, 102]);
    const color = crowd.geometry.attributes.color.array;
    expect(Array.from(color.slice(0, 4))).toEqual([1, 0, 0, 0]);
    expect(color[2 * 4 + 2]).toBe(1);
    expect(color[2 * 4 + 3]).toBeCloseTo(0.6);
  });

  it('follows counts, visibility and moves, and closes up when one leaves', () => {
    const scene = new THREE.Scene();
    const movers = new Movers(scene);
    const rows = [row(3), row(3), row(3)];
    rows.forEach((m, i) => (m.position.setX(i * 10), scene.add(m)));
    const leave = rows.map((m) => movers.join(m));
    frame(scene, movers);
    const [crowd] = crowds(scene);
    rows[0].count = 1;
    frame(scene, movers);
    expect(xOf(crowd)).toEqual([0, 10, 11, 12, 20, 21, 22]);
    rows[1].visible = false;
    rows[2].position.x = 50;
    frame(scene, movers);
    expect(xOf(crowd)).toEqual([0, 50, 51, 52]);
    rows[1].visible = true;
    leave[0]();
    frame(scene, movers);
    expect(xOf(crowd)).toEqual([10, 11, 12, 50, 51, 52]);
    // and it is an ordinary mesh again
    expect(rows[0].layers.mask).toBe(1);
  });

  it('grows past its first size without losing anyone', () => {
    const scene = new THREE.Scene();
    const movers = new Movers(scene);
    for (let i = 0; i < 5; i++) {
      const m = row(200);
      m.position.x = i * 1000;
      scene.add(m);
      movers.join(m);
      frame(scene, movers);
    }
    expect(crowds(scene)).toHaveLength(1);
    const xs = xOf(crowds(scene)[0]);
    expect(xs).toHaveLength(1000);
    expect(xs[0]).toBe(0);
    expect(xs[999]).toBe(4199);
  });

  it('takes tinted copies, and leaves alone what it cannot draw the same', () => {
    const scene = new THREE.Scene();
    const movers = new Movers(scene);
    const tinted = row(1, 0xffffff);
    tinted.setColorAt(0, new THREE.Color(0, 1, 0));
    const glowing = row(1, 0xffffff, 0.5);
    glowing.setColorAt(0, new THREE.Color(0, 1, 0));
    const forest = row(1200);
    const glass = row(1);
    (glass.material as THREE.Material).transparent = true;
    [tinted, glowing, forest, glass].forEach((m) => (scene.add(m), movers.join(m)));
    frame(scene, movers);
    expect([tinted, glowing, forest, glass].map((m) => m.layers.mask)).toEqual([0, 1, 1, 1]);
    const crowd = scene.children.find((o) => (o as THREE.InstancedMesh).material === VERTEX_COLOR_MATERIAL) as THREE.InstancedMesh;
    expect(Array.from(crowd.geometry.attributes.color.array.slice(0, 4))).toEqual([0, 1, 0, 0]);
  });
});

describe('plainGlow', () => {
  it('accepts a fixed glow, and not one that may change', () => {
    expect(plainGlow(paint(0xffcc00, 0.6))).toBe(0.6);
    const changing = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, emissive: 0xffaa00 });
    expect(plainGlow(changing)).toBeNull();
  });
});
