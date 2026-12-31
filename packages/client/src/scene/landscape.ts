import { GORGE, gorgeBend } from '@pont/shared';
import type { Level } from '@pont/shared';
import type { Theme } from './theme';
import { BufferGeometry, Color, Float32BufferAttribute, MathUtils } from 'three';

/** Relief du décor. La zone de jeu reste plate : elle doit coller aux collisions du serveur. */

export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Bruit lisse et pas cher : quelques sinusoïdes déphasées suffisent pour des collines. */
const noise = (x: number, z: number): number =>
  Math.sin(x * 0.11 + z * 0.07) * 0.5 +
  Math.sin(x * 0.05 - z * 0.13 + 1.7) * 0.35 +
  Math.sin(x * 0.23 + z * 0.19 + 4.1) * 0.15;

export const gorgeCenter = ({ gorge }: Level, z: number): number => gorge.center + gorgeBend(z);

/** Replat derrière la clôture, avant que les collines commencent. */
const APRON = 5;

/** La zone jouable est plate, et le reste monte en pente douce. La route, elle, file tout droit entre les collines. */
function bankHeight({ area }: Level, x: number, z: number): number {
  const outZ = Math.max(0, Math.abs(z) - area.halfDepth);
  const outX = Math.max(0, x - area.right, area.left - x) * MathUtils.smoothstep(Math.abs(z), 6, 26);
  const beyond = Math.max(0, Math.hypot(outZ, outX) - APRON);
  return Math.min(1, beyond / 30) * (3.4 + noise(x, z) * 5.5) + beyond * 0.05;
}

/** Hauteur du sol affiché, pour poser les arbres. */
export function groundHeight(level: Level, x: number, z: number): number {
  return Math.abs(x - gorgeCenter(level, z)) > level.gorge.halfWidth ? bankHeight(level, x, z) : GORGE.floorY;
}

const ROAD_HALF_WIDTH = 2.7;

/** Colonnes du maillage à partir du bord du ravin : très serrées sur la falaise. `inset` va vers le vide. */
const GORGE_COLUMNS: ReadonlyArray<[inset: number, depth: number]> = [
  [0, 0],
  [0.07, 0.1],
  [0.25, 0.38],
  [0.8, 0.42],
  [1.05, 0.74],
  [1.8, 0.8],
  [2.6, 1],
  [6, 1.03],
];
const BANK_COLUMNS = [0.6, 2, 4, 6.5, 9, 12, 15, 18, 22, 26, 30, 35, 40, 45, 50, 55, 61, 68, 76, 86, 98, 112, 130, 155];

function columnOffsets(halfWidth: number): Array<{ offset: number; depth: number }> {
  const right = [
    ...GORGE_COLUMNS.map(([inset, depth]) => ({ offset: halfWidth - inset, depth })).reverse(),
    ...BANK_COLUMNS.map((distance) => ({ offset: halfWidth + distance, depth: 0 })),
  ];
  return [...right.map(({ offset, depth }) => ({ offset: -offset, depth })).reverse(), { offset: 0, depth: 1.05 }, ...right];
}

/** Lignes du maillage : elles tombent pile sur les bords de la route, et sur la clôture. */
function rowOffsets(halfDepth: number): number[] {
  const inner = [0, 0.9, 1.8, ROAD_HALF_WIDTH, 3.6, 4.8, 6, 7.5, 9, 11, 13, 15].filter((z) => z < halfDepth - 0.8);
  const outer = [0, 2, 4, 6.5, 9, 12, 15, 19, 24, 30, 37, 45, 54, 64, 76, 92];
  return [...inner, ...outer.map((z) => halfDepth + z)];
}

export function createTerrain(level: Level, theme: Theme): BufferGeometry {
  const palette = {
    grass: new Color(theme.ground.grass),
    grassDark: new Color(theme.ground.grassDark),
    road: new Color(theme.ground.road),
    rock: new Color(theme.ground.rock),
    rockDark: new Color(theme.ground.rockDark),
  };
  const random = createRandom(7);
  const columns = columnOffsets(level.gorge.halfWidth);
  const half = rowOffsets(level.area.halfDepth);
  const rows = [...half.slice(1).map((z) => -z).reverse(), ...half];

  const grid = rows.map((z) => {
    const center = gorgeCenter(level, z);
    // Falaises irrégulières, sauf là où le pont s'appuie dessus.
    const roughness = MathUtils.smoothstep(Math.abs(z), 2.5, 6);
    return columns.map(({ offset, depth }) => {
      if (depth === 0) {
        const x = center + offset;
        return { x, y: bankHeight(level, x, z), z };
      }
      const jag = depth < 1 ? (random() - 0.65) * 1.5 * roughness : 0;
      return {
        x: center + offset + Math.sign(offset) * -jag * MathUtils.clamp(depth * 3, 0, 1),
        y: MathUtils.lerp(bankHeight(level, center + Math.sign(offset) * level.gorge.halfWidth, z), GORGE.floorY, Math.min(1, depth)) + (random() - 0.5) * 0.5 * roughness,
        z: z + (random() - 0.5) * 0.8 * roughness,
      };
    });
  });

  const positions: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  const addTriangle = (corners: Array<{ x: number; y: number; z: number }>): void => {
    const [a, b, c] = corners;
    if (!a || !b || !c) return;
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const slope = ny / Math.max(1e-6, Math.hypot(nx, ny, nz));
    const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
    if (cy < GORGE.waterY + 1.1) color.copy(palette.road).lerp(palette.rock, 0.35);
    else if (slope < 0.62 || cy < -0.6) color.copy(palette.rock).lerp(palette.rockDark, random() * 0.7);
    else if (Math.abs(cz) < ROAD_HALF_WIDTH) color.copy(palette.road);
    else color.copy(palette.grass).lerp(palette.grassDark, MathUtils.clamp(0.5 + noise(cx * 2.5, cz * 2.5) * 0.7, 0, 1));
    color.multiplyScalar(0.96 + random() * 0.07);
    for (const corner of [a, b, c]) {
      positions.push(corner.x, corner.y, corner.z);
      colors.push(color.r, color.g, color.b);
    }
  };
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < columns.length - 1; c++) {
      const a = grid[r]?.[c], b = grid[r]?.[c + 1], d = grid[r + 1]?.[c], e = grid[r + 1]?.[c + 1];
      if (!a || !b || !d || !e) continue;
      addTriangle([a, d, b]);
      addTriangle([b, d, e]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
