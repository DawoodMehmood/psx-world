import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref } from 'react';
import { useThree, type ThreeElements } from '@react-three/fiber';
import { BatchedMesh, BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, type Material, type Mesh, type Object3D } from 'three';
import { fillPaint, plainGlow, VERTEX_COLOR_MATERIAL } from './paint';

/*
 * Everything in the city that moves as one piece (a person, a car, a bucket, a
 * wheel) is a small merged mesh of its own: over a thousand of them, all in the
 * same paint. Three.js would hand each to the graphics card separately. Here
 * they are handed over together, in one call per shadow mode, each still at its
 * own place.
 *
 * The meshes stay in the scene, not drawn, to say where each one is and to take
 * clicks. Copies of a shape (every worker in the same helmet) are stored once.
 *
 * The other half is small groups of one simple shape: the windows of a wall, the
 * puffs of a chimney, the legs of a crew. `<Many>` draws them all over the city
 * as one instanced mesh per shape and shadow mode.
 */

/** What a shape looks like, point by point and color by color: the same key means the same shape. */
export function shapeKey(geometry: BufferGeometry): string {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (const name of ['position', 'normal', 'color']) {
    const { array } = geometry.attributes[name];
    const bits = new Uint32Array(array.buffer, array.byteOffset, array.byteLength >> 2);
    for (let i = 0; i < bits.length; i++) {
      a = Math.imul(a ^ bits[i], 0x01000193);
      b = Math.imul(b ^ (bits[i] >>> 7) ^ a, 0x85ebca6b);
    }
  }
  return `${geometry.attributes.position.count}|${a >>> 0}|${b >>> 0}`;
}

interface Shape {
  id: number;
  geometry: BufferGeometry;
  users: number;
}

const FIRST_VERTICES = 1 << 17;
const FIRST_INSTANCES = 512;

/** One drawing call's worth of movers: those with the same shadow mode. */
class Batch {
  readonly mesh: BatchedMesh;
  private shapes = new Map<string, Shape>();
  private movers = new Map<Mesh, number>();
  private used = 0;
  private room = FIRST_VERTICES;

  constructor(material: Material, cast: boolean, receive: boolean) {
    this.mesh = new BatchedMesh(FIRST_INSTANCES, FIRST_VERTICES, 0, material);
    this.mesh.castShadow = cast;
    this.mesh.receiveShadow = receive;
    // solid things need no sorting, and each mover is checked against the view by itself
    this.mesh.sortObjects = false;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.raycast = () => {};
  }

  private shape(geometry: BufferGeometry): Shape {
    const key = shapeKey(geometry);
    const known = this.shapes.get(key);
    if (known) return known;
    const count = geometry.attributes.position.count;
    if (this.used + count > this.room) this.makeRoom(count);
    const shape = { id: this.mesh.addGeometry(geometry), geometry, users: 0 };
    this.used += count;
    this.shapes.set(key, shape);
    return shape;
  }

  /** Drops the shapes nobody uses any more, and grows if that is not enough. */
  private makeRoom(count: number) {
    let dropped = false;
    for (const [key, shape] of this.shapes) {
      if (shape.users) continue;
      this.mesh.deleteGeometry(shape.id);
      this.used -= shape.geometry.attributes.position.count;
      this.shapes.delete(key);
      dropped = true;
    }
    if (dropped) this.mesh.optimize();
    // with a third to spare, or it would soon be full again
    while ((this.used + count) * 1.33 > this.room) this.room *= 2;
    if (this.room > this.mesh.geometry.attributes.position?.count) this.mesh.setGeometrySize(this.room, 0);
  }

  add(mover: Mesh) {
    const shape = this.shape(mover.geometry);
    // the copy is never drawn or uploaded; this only lets it go from memory
    mover.geometry = shape.geometry;
    shape.users++;
    if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) this.mesh.setInstanceCount(this.mesh.maxInstanceCount * 2);
    const id = this.mesh.addInstance(shape.id);
    this.movers.set(mover, id);
    mover.visible = false;
    return () => {
      shape.users--;
      this.movers.delete(mover);
      this.mesh.deleteInstance(id);
    };
  }

  /** Puts every mover where its mesh is now. Call it once the scene has been laid out for the frame. */
  update() {
    for (const [mover, id] of this.movers) {
      const shown = isShown(mover.parent);
      this.mesh.setVisibleAt(id, shown);
      if (shown) this.mesh.setMatrixAt(id, mover.matrixWorld);
    }
  }
}

/** Whether an object and everything it is in are visible. */
function isShown(o: Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** More copies than this are worth a mesh of their own, such as the forest. */
const OWN_MESH = 400;

/** One group of copies (or a single mesh) that a crowd draws, and where it stood when last looked at. */
class Member {
  world: Float32Array;
  paint: Float32Array;
  /** How many are drawn now. */
  n = 0;
  private place = new Matrix4();
  private seen = { matrix: -1, color: -1, material: null as Material | null };

  constructor(readonly mesh: Mesh) {
    const room = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).instanceMatrix.count : 1;
    this.world = new Float32Array(room * 16);
    this.paint = new Float32Array(room * 4);
  }

  /** Works out again where the copies are and their colors, if anything changed. Returns whether it did. */
  read(): boolean {
    const { mesh, seen } = this;
    const many = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh) : null;
    const n = isShown(mesh) ? (many ? many.count : 1) : 0;
    const matrix = many ? many.instanceMatrix.version : 0;
    const color = many?.instanceColor ? many.instanceColor.version : 0;
    const same = n === this.n && matrix === seen.matrix && color === seen.color && mesh.material === seen.material && this.place.equals(mesh.matrixWorld);
    if (same || (n === 0 && this.n === 0)) return false;
    this.n = n;
    this.place.copy(mesh.matrixWorld);
    seen.matrix = matrix;
    seen.color = color;
    seen.material = mesh.material as Material;
    const glow = plainGlow(seen.material) ?? 0;
    const paint = (seen.material as Material & { color: Color }).color;
    for (let i = 0; i < n; i++) {
      if (many) M.fromArray(many.instanceMatrix.array, i * 16).premultiply(this.place);
      else M.copy(this.place);
      M.toArray(this.world, i * 16);
      C.copy(paint);
      if (many?.instanceColor) C.multiply(OWN.fromArray(many.instanceColor.array, i * 3));
      fillPaint(this.paint, C, glow, i, 1);
    }
    return true;
  }
}

const M = new Matrix4();
const C = new Color();
const OWN = new Color();

/** Every small group of one shape and shadow mode in the city, drawn as one instanced mesh. */
export class Crowd {
  mesh: InstancedMesh;
  private members: Member[] = [];

  constructor(private shape: BufferGeometry, private cast: boolean, private receive: boolean) {
    this.mesh = this.build(256);
  }

  private build(room: number) {
    const geometry = new BufferGeometry();
    geometry.setIndex(this.shape.index);
    geometry.setAttribute('position', this.shape.attributes.position);
    geometry.setAttribute('normal', this.shape.attributes.normal);
    geometry.setAttribute('color', new InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(DynamicDrawUsage));
    const mesh = new InstancedMesh(geometry, VERTEX_COLOR_MATERIAL, room);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    mesh.castShadow = this.cast;
    mesh.receiveShadow = this.receive;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.raycast = () => {};
    return mesh;
  }

  add(mesh: Mesh) {
    const member = new Member(mesh);
    this.members.push(member);
    // on no layer it is not drawn, but its own `visible` is still the owner's to use
    const { mask } = mesh.layers;
    mesh.layers.disableAll();
    return () => {
      mesh.layers.mask = mask;
      this.members.splice(this.members.indexOf(member), 1);
      this.moved = true;
    };
  }
  /** A member left, so those after it have moved up. */
  private moved = false;

  update() {
    // the stretch of copies to send again: from the first change to the last one, or to the end when any moved up or down
    let from = Infinity;
    let to = 0;
    let shifted = this.moved;
    if (shifted) from = 0;
    this.moved = false;
    let at = 0;
    for (const m of this.members) {
      const was = m.n;
      if (m.read()) {
        from = Math.min(from, at);
        to = at + m.n;
        if (m.n !== was) shifted = true;
      }
      at += m.n;
    }
    this.mesh.count = at;
    this.mesh.visible = at > 0;
    if (from === Infinity || at === 0) return;
    if (at > this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      this.mesh = this.build(Math.max(at, old.instanceMatrix.count * 2));
      this.mesh.count = at;
      old.parent?.add(this.mesh);
      old.removeFromParent();
      drop(old);
      from = 0;
      shifted = true;
    }
    if (shifted) to = at;
    const paint = this.mesh.geometry.attributes.color as InstancedBufferAttribute;
    const place = this.mesh.instanceMatrix;
    let start = 0;
    for (const m of this.members) {
      if (m.n && start + m.n > from && start < to) {
        place.array.set(m.world.subarray(0, m.n * 16), start * 16);
        paint.array.set(m.paint.subarray(0, m.n * 4), start * 4);
      }
      start += m.n;
    }
    for (const a of [place, paint]) {
      a.addUpdateRange(from * a.itemSize, (to - from) * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

function drop(mesh: InstancedMesh) {
  mesh.geometry.dispose();
  mesh.dispose();
}

export class Movers {
  private batches = new Map<string, Batch>();
  private crowds = new Map<string, Crowd>();
  constructor(private scene: Object3D) {}

  /** Draws a small instanced mesh, or a single simple one, with every other of its shape. Returns a function that takes it out again. */
  join(mesh: Mesh): () => void {
    const many = mesh as InstancedMesh;
    const glow = plainGlow(mesh.material as Material);
    // a glow stays its own color when the copies are tinted, which a crowd cannot do
    if (glow === null || (many.isInstancedMesh && (many.instanceMatrix.count > OWN_MESH || (glow > 0 && many.instanceColor)))) return () => {};
    const key = `${mesh.geometry.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
    let crowd = this.crowds.get(key);
    if (!crowd) {
      this.crowds.set(key, (crowd = new Crowd(mesh.geometry, mesh.castShadow, mesh.receiveShadow)));
      this.scene.add(crowd.mesh);
    }
    return crowd.add(mesh);
  }

  /** Puts the crowds back in the scene after `dispose` (React mounts everything twice in development). */
  attach() {
    for (const c of this.crowds.values()) this.scene.add(c.mesh);
  }

  /** Draws `mover` with the others instead of by itself. Returns a function that takes it out again. */
  add(mover: Mesh): () => void {
    const material = mover.material as Material;
    const key = `${material.uuid}|${mover.castShadow}|${mover.receiveShadow}`;
    let batch = this.batches.get(key);
    if (!batch) {
      this.batches.set(key, (batch = new Batch(material, mover.castShadow, mover.receiveShadow)));
      this.scene.add(batch.mesh);
    }
    return batch.add(mover);
  }

  update() {
    for (const b of this.batches.values()) b.update();
    for (const c of this.crowds.values()) c.update();
  }

  dispose() {
    for (const b of this.batches.values()) {
      this.scene.remove(b.mesh);
      b.mesh.dispose();
    }
    this.batches.clear();
    for (const c of this.crowds.values()) {
      this.scene.remove(c.mesh);
      drop(c.mesh);
    }
  }
}

export const MoversContext = createContext<Movers | null>(null);

/** Everything `<Static moving>` inside it is drawn together. Goes once round a whole scene. */
export function MoverBatches({ children }: { children: ReactNode }) {
  const scene = useThree((s) => s.scene);
  const movers = useMemo(() => new Movers(scene), [scene]);
  useLayoutEffect(() => {
    // three.js calls this when every object has its place for the frame and nothing is drawn yet
    movers.attach();
    const was = scene.onBeforeRender;
    scene.onBeforeRender = () => movers.update();
    return () => {
      scene.onBeforeRender = was;
      movers.dispose();
    };
  }, [scene, movers]);
  return <MoversContext.Provider value={movers}>{children}</MoversContext.Provider>;
}

/**
 * An `<instancedMesh>` that is drawn together with every other of its shape in the city. Use it as the plain one: set its
 * matrices, colors, `count` and `visible` as usual. One with a paint of its own, or many copies, is drawn by itself.
 * A glowing one must not tint its copies.
 */
export function Many({ ref, ...props }: ThreeElements['instancedMesh'] & { ref?: Ref<InstancedMesh> }) {
  return <instancedMesh ref={useJoin(ref)} {...props} />;
}

/** One simple shape that moves by itself, such as a rod or a bucket on a belt: a `<mesh>` drawn with every other of its shape. */
export function Lone({ ref, ...props }: ThreeElements['mesh'] & { ref?: Ref<Mesh> }) {
  return <mesh ref={useJoin(ref)} {...props} />;
}

/** A ref that also puts what it is given in the crowd of its shape, and takes it out when it goes. */
function useJoin<T extends Mesh>(ref: Ref<T> | undefined) {
  const movers = useContext(MoversContext);
  const leave = useRef<(() => void) | null>(null);
  return useCallback(
    (mesh: T | null) => {
      leave.current?.();
      leave.current = mesh && movers ? movers.join(mesh) : null;
      if (typeof ref === 'function') ref(mesh);
      else if (ref) ref.current = mesh;
    },
    [ref, movers],
  );
}
