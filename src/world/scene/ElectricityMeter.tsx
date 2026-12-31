import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Color, ExtrudeGeometry, LatheGeometry, MeshStandardMaterial, PlaneGeometry, Shape, SRGBColorSpace, TorusGeometry, Vector2, type Group } from 'three';
import { Bend, Box, Cyl, GEO, mat, type Vec3 } from '../kit';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { BARS, LIT } from './NoteCounter';
import { PLINTH } from './parkPlan';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;
/** One number wheel, and the turn from each figure to the next. */
const WHEELS = { r: 0.46, w: 0.29 };
const STEP = (Math.PI * 2) / 10;
const COVER = new MeshStandardMaterial({ color: '#dff1f5', transparent: true, opacity: 0.12, depthWrite: false, flatShading: true });

/** One number wheel: the ten figures round its rim, 0 to the front. */
function NumberWheel({ last }: { last: boolean }) {
  const side = WHEELS.r * Math.tan(STEP / 2) * 2;
  return (
    <>
      {LIT.map((bars, n) => (
        <group key={n} rotation={[n * STEP, 0, 0]}>
          <Box size={[WHEELS.w - 0.03, side, 0.1]} at={[0, -side / 2, WHEELS.r - 0.05]} color={last ? RED : '#1d2226'} shadow={false} />
          {BARS.map(([x, y, lying], b) =>
            bars[b] === '1' ? <Box key={b} size={lying ? [0.13, 0.034, 0.02] : [0.036, 0.1, 0.02]} at={[x * 0.55, y * 0.5 - (lying ? 0.017 : 0.05), WHEELS.r + 0.005]} color="#ffffff" shadow={false} /> : null,
          )}
        </group>
      ))}
    </>
  );
}

/** The middle of its round face, and how far the face stands forward. Everything on the face is placed from here. */
const ROUND = { y: 2.42, r: 1.27, z: 0.25 };
/** The white plate, right up to the rim. */
const PLATE = new ExtrudeGeometry(new Shape().absarc(0, 0, 1.14, 0, Math.PI * 2, false), { depth: 0.04, bevelEnabled: false, curveSegments: 32 });
const RIM = new TorusGeometry(ROUND.r, 0.15, 8, 32);
const RIM_INNER = new TorusGeometry(ROUND.r - 0.13, 0.045, 6, 32);
/** The glass over the face, bulging forward along y. */
const DOME_GLASS = new LatheGeometry(
  [
    [1.2, 0],
    [1.17, 0.3],
    [1.02, 0.46],
    [0, 0.5],
  ].map(([r, y]) => new Vector2(r, y)),
  28,
);
const PRINT = new PlaneGeometry(2.3, 2.3);
const LAMP_OFF = new Color('#8fa3ab');
/** One red for the light, the mark on the disc and the end of the dial. */
const RED = '#d8382c';
const LAMP_ON = new Color(RED);
/** The dial of numbers on the face, and the disc in the slot under it. */
const DIAL = { y: 0.24, scale: 0.83, wheels: 6 };
const DISC = { r: 0.9, z: -0.53 };
const SLOT_Y = -0.36;

/** What is printed on the plate. The maker's name is ours, not a real company's. */
function drawPlate(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!;
  const u = c.width / 2.3;
  const X = (x: number) => (x + 1.15) * u;
  const Y = (y: number) => (1.15 - y) * u;
  g.clearRect(0, 0, c.width, c.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const word = (text: string, x: number, y: number, size: number, widest: number) => {
    g.font = `700 ${size * u}px Fredoka, system-ui, sans-serif`;
    g.fillText(text, X(x), Y(y), widest * u);
  };
  g.fillStyle = '#20262b';
  word('PSX', 0, 0.84, 0.24, 0.8);
  // the dark band with the disc's window in it, from rim to rim, and an arrow through it for the way it turns
  g.save();
  g.beginPath();
  g.arc(X(0), Y(0), 1.14 * u, 0, Math.PI * 2);
  g.clip();
  g.fillRect(0, Y(SLOT_Y + 0.17), c.width, 0.47 * u);
  g.restore();
  g.fillStyle = '#f4efe2';
  // the arrow: its head on one side of the disc and its feathers on the other, the same length and height
  const [near, far, high] = [0.71, 0.97, 0.085];
  const neck = far - high * 1.5;
  g.fillRect(X(near), Y(SLOT_Y + 0.018), (neck - near) * u, 0.036 * u);
  g.beginPath();
  g.moveTo(X(neck), Y(SLOT_Y + high));
  g.lineTo(X(far), Y(SLOT_Y));
  g.lineTo(X(neck), Y(SLOT_Y - high));
  g.fill();
  g.fillRect(X(-far), Y(SLOT_Y + 0.018), (far - near) * u, 0.036 * u);
  // one feather above the shaft and one below, swept back, the shaft's end showing between them
  for (const side of [1, -1]) {
    g.beginPath();
    g.moveTo(X(-far + 0.15), Y(SLOT_Y + side * 0.018));
    g.lineTo(X(-far + 0.09), Y(SLOT_Y + side * high));
    g.lineTo(X(-far - 0.02), Y(SLOT_Y + side * high));
    g.lineTo(X(-far + 0.04), Y(SLOT_Y + side * 0.018));
    g.fill();
  }
  g.fillStyle = '#20262b';
  word('MADE IN PAKISTAN', 0.06, -0.83, 0.15, 1);
}

function usePlatePrint() {
  const [print] = useState(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    drawPlate(c);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return { c, t };
  });
  useEffect(() => {
    let gone = false;
    document.fonts.load('700 100px Fredoka').then(
      () => {
        if (gone) return;
        drawPlate(print.c);
        print.t.needsUpdate = true;
      },
      () => {},
    );
    return () => {
      gone = true;
      print.t.dispose();
    };
  }, [print]);
  return print.t;
}

/** Power: the round glass electricity meter on the wall of so many homes in Pakistan. Its disc spins and its numbers roll on, faster when the sector is busy. */
/** A screwdriver's handle, 0.55 long along x, its butt at 0. */
const DRIVER_HANDLE = new LatheGeometry(
  [
    [0, 0],
    [0.08, 0],
    [0.125, 0.05],
    [0.13, 0.36],
    [0.085, 0.44],
    [0.1, 0.5],
    [0.06, 0.55],
    [0, 0.55],
  ].map(([r, y]) => new Vector2(r, y)),
  10,
).rotateZ(-Math.PI / 2);

/** An electrician's screwdriver lying on its side, pointing along x. */
function Screwdriver() {
  return (
    // resting on its handle and its tip
    <group position={[0, 0.155, 0]} rotation={[0, 0, -0.11]}>
      <mesh geometry={DRIVER_HANDLE} material={mat('#f2b233')} castShadow receiveShadow />
      <Cyl r={0.035} h={0.62} at={[0.82, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#c4ccd1" center />
      <Box size={[0.12, 0.024, 0.1]} at={[1.16, -0.012, 0]} color="#c4ccd1" />
    </group>
  );
}

/** One half of the pliers' steel: a jaw on the right, running down past the pivot to the handle on the left. Flat on the ground, jaws to the back. */
const PLIERS_HALF = (thick: number) =>
  new ExtrudeGeometry(
    new Shape([
      [0.02, 0.1],
      [0.02, 0.44],
      [0.07, 0.45],
      [0.14, 0.28],
      [0.16, 0.08],
      [0.11, -0.06],
      [-0.03, -0.2],
      [-0.13, -0.2],
      [-0.13, -0.04],
      [-0.06, 0.08],
    ].map(([x, y]) => new Vector2(x, y))),
    { depth: thick, bevelEnabled: false },
  ).rotateX(-Math.PI / 2);
const [HALF_OVER, HALF_UNDER] = [PLIERS_HALF(0.11), PLIERS_HALF(0.09).scale(-1, 1, 1)];
// a mirrored shape is inside out until its triangles are turned round
{
  const p = HALF_UNDER.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1));
    p.setXYZ(i + 1, x, y, z);
  }
  HALF_UNDER.computeVertexNormals();
}
const GRIP: Vec3[] = [[-0.08, 0.06, 0.15], [-0.17, 0.06, 0.32], [-0.22, 0.06, 0.58], [-0.17, 0.06, 0.88]];
const GRIPS = [GRIP, GRIP.map(([x, y, z]): Vec3 => [-x, y, z])];

/** Pliers with red insulated handles, lying a little open. */
function Pliers() {
  return (
    <>
      {[HALF_OVER, HALF_UNDER].map((steel, i) => (
        <group key={i} rotation={[0, i ? 0.09 : -0.09, 0]}>
          <mesh geometry={steel} material={mat('#a9b3b9')} castShadow receiveShadow />
          <Bend path={GRIPS[i]} r={0.06} color={RED} shadow />
        </group>
      ))}
      <Cyl r={0.06} h={0.03} at={[0, 0.1, 0]} color="#5c676f" shadow={false} />
    </>
  );
}

/** A loose screw like those in the terminals, lying along x on the rim of its head and its point. */
function LooseScrew() {
  const lying: Vec3 = [0, 0, Math.PI / 2];
  return (
    <group position={[0, 0.095, 0]} rotation={[0.5, 0, -0.26]}>
      <Cyl r={0.095} h={0.05} rot={lying} color="#c4ccd1" center />
      <Box size={[0.02, 0.14, 0.025]} at={[-0.02, -0.07, 0]} color="#5c676f" shadow={false} />
      <Cyl r={0.04} h={0.2} at={[0.12, 0, 0]} rot={lying} color="#a9b3b9" center />
      {/* its thread */}
      {[0.09, 0.14, 0.19].map((x) => <Cyl key={x} r={0.052} h={0.018} at={[x, 0, 0]} rot={lying} color="#c4ccd1" center shadow={false} />)}
      <mesh geometry={GEO.cone} material={mat('#a9b3b9')} position={[0.27, 0, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[0.04, 0.1, 0.04]} />
    </group>
  );
}

export function ElectricityMeter() {
  const motion = useMotion();
  const print = usePlatePrint();
  const [lamp] = useState(() => new MeshStandardMaterial({ transparent: true, flatShading: true }));
  const wheels = useRef<(Group | null)[]>([]);
  const disc = useRef<Group>(null);
  useFrame(() => {
    const t = motion.t;
    if (disc.current) disc.current.rotation.y = t * 2.2;
    // a clear glass bulb that fills with red for a moment once a turn
    const lit = Math.min(1, Math.max(0, (Math.sin(t * 2.2) - 0.35) * 4));
    lamp.color.lerpColors(LAMP_OFF, LAMP_ON, lit);
    lamp.opacity = 0.35 + 0.65 * lit;
    // the last wheel turns steadily; each of the others moves on one while the wheel after it goes from 9 to 0
    let at = 27215.4 * 10 + t * 0.55;
    for (let k = DIAL.wheels - 1; k >= 0; k--) {
      const w = wheels.current[k];
      if (w) w.rotation.x = -(at % 10) * STEP - 0.12;
      const over = at / 10;
      at = Math.floor(over) + Math.max(0, (over % 1) * 10 - 9);
    }
  });
  const black = '#2b3137';
  const facing: Vec3 = [Math.PI / 2, 0, 0];
  const wide = DIAL.wheels * WHEELS.w;
  const [black0, black1] = [-wide / 2 - 0.08, wide / 2 - WHEELS.w - 0.01];
  return (
    <group>
      <Static>
        {/* the electrician's tools, on the paving in front of it */}
        <group position={[0, PLINTH.top, 0]} rotation={[0, FACING, 0]}>
          <group position={[-1.42, 0, 1.0]} rotation={[0, -0.46, 0]}>
            <Screwdriver />
          </group>
          <group position={[0.42, 0, 1.1]} rotation={[0, 0.9, 0]} scale={0.88}>
            <Pliers />
          </group>
          {/* two screws from the terminals, dropped between them */}
          <group position={[-0.48, 0, 0.98]} rotation={[0, -0.5, 0]}>
            <LooseScrew />
          </group>
          <group position={[0.02, 0, 1.6]} rotation={[0, 2.2, 0]}>
            <LooseScrew />
          </group>
        </group>
      </Static>
      <group position={[0, 0.08, 0]} rotation={[0, FACING - 0.15, 0]}>
        <Static>
          {/* the black base, narrow at the neck, and the terminal cover with its four slots of screws */}
          <Box size={[2.0, 1.3, 0.55]} at={[0, 0.3, -0.15]} color={black} rounded={0.08} />
          <Box size={[2.36, 0.82, 0.6]} at={[0, 0.2, -0.05]} color={black} rounded={0.16} />
          <Box size={[1.95, 0.78, 0.3]} at={[0, 0.2, 0.3]} color="#434c54" rounded={0.06} />
          {[-0.72, -0.27, 0.27, 0.72].map((x) => (
            <group key={x} position={[x, 0, 0.45]}>
              <Box size={[0.25, 0.5, 0.03]} at={[0, 0.34, 0]} color="#14181b" rounded={0.012} shadow={false} />
              {[0.47, 0.71].map((y) => (
                <group key={y}>
                  <Cyl r={0.095} h={0.05} at={[0, y, 0.02]} rot={facing} color="#c4ccd1" center shadow={false} />
                  <Box size={[0.14, 0.025, 0.02]} at={[0, y - 0.0125, 0.045]} rot={[0, 0, 0.6]} color="#5c676f" shadow={false} />
                </group>
              ))}
            </group>
          ))}
          <Cyl r={0.06} h={0.05} at={[0, 0.4, 0.46]} rot={facing} color="#d8904a" center shadow={false} />
          {/* the round case, its plate, and the thick rim of the glass with its screw */}
          <group position={[0, ROUND.y, ROUND.z]}>
            <Cyl r={ROUND.r} h={0.62} at={[0, 0, -0.32]} rot={facing} color={black} center />
            <mesh geometry={PLATE} material={mat('#ffffff', 0.12)} />
            <mesh geometry={RIM} material={mat('#cfc09a')} castShadow />
            <mesh geometry={RIM_INNER} material={mat('#efe6cb')} position={[0, 0, 0.1]} />
            <Cyl r={0.1} h={0.2} at={[0, -ROUND.r, 0.14]} rot={facing} color="#c4ccd1" center />
            {/* the frame round the numbers: black up to the last wheel, then red, meeting edge to edge so that neither shows through the other */}
            <group position={[0, DIAL.y, 0]} scale={DIAL.scale}>
              <Box size={[black1 - black0, 0.12, 0.3]} at={[(black0 + black1) / 2, 0.3, 0.06]} color="#20262b" />
              <Box size={[black1 - black0, 0.09, 0.3]} at={[(black0 + black1) / 2, -0.27, 0.06]} color="#20262b" />
              <Box size={[0.09, 0.69, 0.3]} at={[-wide / 2 - 0.045, -0.27, 0.06]} color="#20262b" />
              <Box size={[0.09, 0.69, 0.32]} at={[wide / 2 + 0.045, -0.27, 0.06]} color={RED} />
              <Box size={[WHEELS.w + 0.02, 0.13, 0.32]} at={[wide / 2 - WHEELS.w / 2, 0.295, 0.06]} color={RED} />
              <Box size={[WHEELS.w + 0.02, 0.1, 0.32]} at={[wide / 2 - WHEELS.w / 2, -0.275, 0.06]} color={RED} />
            </group>
          </group>
        </Static>
        <group position={[0, ROUND.y, ROUND.z]}>
          <mesh geometry={PRINT} position={[0, 0, 0.046]}>
            <meshBasicMaterial map={print} transparent toneMapped={false} />
          </mesh>
          <group position={[0, DIAL.y, 0]} scale={DIAL.scale}>
            {Array.from({ length: DIAL.wheels }, (_, i) => (
              <group
                key={i}
                position={[(i - (DIAL.wheels - 1) / 2) * WHEELS.w, 0, -0.3]}
                ref={(g) => {
                  wheels.current[i] = g;
                }}
              >
                <Static moving>
                  <NumberWheel last={i === DIAL.wheels - 1} />
                </Static>
              </group>
            ))}
          </group>
          <group ref={disc} position={[0, SLOT_Y, DISC.z]}>
            <Static moving>
              <Cyl r={DISC.r} h={0.07} color="#b4c0c7" center />
              <Box size={[0.28, 0.085, 0.4]} at={[0, -0.0425, DISC.r - 0.19]} color={RED} shadow={false} />
            </Static>
          </group>
          <mesh geometry={GEO.ball} material={lamp} renderOrder={1} position={[-0.6, -0.8, 0.09]} scale={0.085} />
          <mesh geometry={DOME_GLASS} material={COVER} rotation={facing} />
        </group>
      </group>
    </group>
  );
}
