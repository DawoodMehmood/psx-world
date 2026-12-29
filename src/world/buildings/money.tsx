import { BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, MeshStandardMaterial, Shape } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { Box, Cyl, GEO, mat, type Vec3 } from '../kit';

/* Coins, banknotes and gold bars, shared by the bank sites, their park and their events. */

export const GOLD = { deep: '#c9860f', rim: '#eda81f', face: '#ffd25a' };

/** Banknotes go by color, as in Pakistan: green 500s, blue 1000s, red 100s. */
export const NOTES = ['#5faa6b', '#4f86c6', '#c9616b'];
const BAND = '#f6f1e2';

/** A five-pointed star of radius 1, facing +z, `depth` thick around z = 0. */
function star(depth: number) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.42 : 1;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}
const STAR = star(1);

/** A coin of radius 1 standing on its edge, its two faces along z: a rim, a paler face and a star, so it shows when it rolls. */
export const COIN: BufferGeometry = (() => {
  const c = new Color();
  const part = (unit: BufferGeometry, color: string) => {
    const g = unit.index ? unit.toNonIndexed() : unit;
    g.deleteAttribute('uv');
    c.set(color);
    g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  };
  return mergeBufferGeometries([
    part(GEO.cyl.clone().scale(1, 0.24, 1).rotateX(Math.PI / 2), GOLD.rim),
    part(GEO.cyl.clone().scale(0.8, 0.27, 0.8).rotateX(Math.PI / 2), GOLD.face),
    part(STAR.clone().scale(0.5, 0.5, 0.32), GOLD.deep),
  ])!;
})();

/** For coins drawn with `COIN`: the colors are in the shape, and gold shines a little. */
export const COIN_PAINT = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, emissive: new Color('#8a5200'), emissiveIntensity: 0.35 });

/** A coin fixed in place, standing on its edge and facing +z, its middle at `at`. Put it inside a `Static`. */
export function CoinSign({ at, r, dull = false }: { at: Vec3; r: number; dull?: boolean }) {
  return (
    <group position={at}>
      <Cyl r={r} h={r * 0.24} rot={[Math.PI / 2, 0, 0]} color={dull ? '#8d8a82' : GOLD.rim} center />
      <Cyl r={r * 0.8} h={r * 0.28} rot={[Math.PI / 2, 0, 0]} color={dull ? '#a09d94' : GOLD.face} center shadow={false} />
      <mesh geometry={STAR} material={mat(dull ? '#77746c' : GOLD.deep)} scale={[r * 0.5, r * 0.5, r * 0.34]} />
    </group>
  );
}

/** Coins lying in a stack, with a dark line between every few. */
export function CoinStack({ at, r = 0.13, h }: { at: Vec3; r?: number; h: number }) {
  return (
    <group position={at}>
      <Cyl r={r} h={h} color={GOLD.rim} low />
      {Array.from({ length: Math.floor(h / 0.09) }, (_, i) => (
        <Cyl key={i} r={r + 0.008} h={0.018} at={[0, 0.06 + i * 0.09, 0]} color={GOLD.deep} low shadow={false} />
      ))}
      <Cyl r={r * 0.78} h={0.02} at={[0, h, 0]} color={GOLD.face} low shadow={false} />
    </group>
  );
}

const BAR: Vec3 = [0.3, 0.11, 0.17];

/** Gold bars piled like bricks, three layers. */
export function BarPile() {
  return (
    <>
      {[3, 2, 1].flatMap((n, layer) =>
        Array.from({ length: n }, (_, i) =>
          [-0.36, -0.12, 0.12, 0.36].map((z) => (
            <group key={`${layer}${i}${z}`} position={[(i - (n - 1) / 2) * 0.32, layer * 0.115, z]}>
              <Box size={BAR} color={GOLD.rim} shadow={!layer} />
              <Box size={[BAR[0] - 0.06, 0.012, BAR[2] - 0.05]} at={[0, BAR[1], 0]} color={GOLD.face} shadow={false} />
            </group>
          )),
        ),
      )}
    </>
  );
}

/** Bricks of banknotes, each with a paper band round its middle. */
export function NotePile({ color }: { color: string }) {
  return (
    <>
      {[-0.3, 0, 0.3].flatMap((x, i) =>
        [-0.24, 0.24].map((z, k) => {
          const h = 0.24 + ((i * 2 + k * 3) % 4) * 0.09;
          return (
            <group key={`${x}${z}`} position={[x, 0, z]}>
              <Box size={[0.26, h, 0.44]} color={color} />
              <Box size={[0.268, h + 0.008, 0.12]} color={BAND} shadow={false} />
            </group>
          );
        }),
      )}
    </>
  );
}

/** Stacks of coins, some taller than others. */
export function CoinPile({ seed }: { seed: number }) {
  return (
    <>
      {[-0.3, 0, 0.3].flatMap((x, i) => [-0.3, 0, 0.3].map((z, k) => <CoinStack key={`${x}${z}`} at={[x, 0, z]} h={0.16 + ((i * 5 + k * 3 + seed) % 5) * 0.09} />))}
    </>
  );
}
