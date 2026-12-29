import type { Fuel } from '../../config/companies';
import { Box, Cyl, Dome, type Vec3 } from '../kit';
import { SteelPile } from './steel';

/*
 * What a fuel company sells, as it lies in the yard and rides on the trucks:
 * drums of fuel, pipes for a gas network, cylinders of bottled gas or cans of
 * engine oil. Put them inside a `Static`.
 */

function Drum({ at, color }: { at: Vec3; color: string }) {
  return (
    <group position={at}>
      <Cyl r={0.17} h={0.42} color={color} low />
      {[0.11, 0.27].map((y) => (
        <Cyl key={y} r={0.182} h={0.035} at={[0, y, 0]} color="#f3f1ea" low shadow={false} />
      ))}
      <Cyl r={0.15} h={0.012} at={[0, 0.42, 0]} color="#8d969c" low shadow={false} />
    </group>
  );
}

function GasCylinder({ at, color }: { at: Vec3; color: string }) {
  return (
    <group position={at}>
      <Cyl r={0.13} h={0.3} color={color} low />
      <Dome r={0.13} at={[0, 0.3, 0]} color={color} />
      <Cyl r={0.075} h={0.09} at={[0, 0.4, 0]} color="#f3f1ea" low shadow={false} />
    </group>
  );
}

/** A square oil can with a handle and a red cap. */
function OilCan({ at, color }: { at: Vec3; color: string }) {
  return (
    <group position={at}>
      <Box size={[0.2, 0.27, 0.15]} color={color} />
      <Box size={[0.205, 0.1, 0.155]} at={[0, 0.08, 0]} color="#f3f1ea" shadow={false} />
      <Box size={[0.11, 0.05, 0.05]} at={[-0.02, 0.27, 0]} color={color} shadow={false} />
      <Box size={[0.05, 0.05, 0.05]} at={[0.07, 0.27, 0]} color="#e8463a" shadow={false} />
    </group>
  );
}

const grid = (nx: number, nz: number, dx: number, dz: number): [number, number][] => Array.from({ length: nx * nz }, (_, i) => [((i % nx) - (nx - 1) / 2) * dx, (Math.floor(i / nx) - (nz - 1) / 2) * dz]);

/** One load, about 0.9 long (x) and 0.7 deep, standing on `at`. */
export function FuelGoods({ kind, accent, rusty = false, at = [0, 0, 0] }: { kind: Fuel; accent: string; rusty?: boolean; at?: Vec3 }) {
  if (kind === 'gas') return <SteelPile kind="pipes" accent={accent} rusty={rusty} at={at} />;
  const paint = rusty ? '#a8835e' : accent;
  return (
    <group position={at}>
      {kind === 'petrol' && (
        <>
          {grid(2, 2, 0.37, 0.36).map(([x, z]) => (
            <Drum key={`${x}${z}`} at={[x, 0, z]} color={x < 0 ? paint : rusty ? '#8f7a68' : '#4a5a66'} />
          ))}
        </>
      )}
      {kind === 'cylinders' && (
        <>
          {grid(3, 2, 0.28, 0.3).map(([x, z]) => (
            <GasCylinder key={`${x}${z}`} at={[x, 0, z]} color={paint} />
          ))}
        </>
      )}
      {kind === 'oils' && (
        <>
          {[0, 0.3].flatMap((y) => grid(y ? 2 : 3, 2, 0.26, 0.24).map(([x, z]) => <OilCan key={`${x}${y}${z}`} at={[x, y, z]} color={(x < -0.1) !== (z < 0) ? paint : rusty ? '#8f7a68' : '#d9a520'} />))}
        </>
      )}
    </group>
  );
}
