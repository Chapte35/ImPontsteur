import type { HeadwearId } from '@pont/shared';
import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, paint, post, range } from './geometry-kit';
import { createGull } from './gull-geometry';

export type TrophyId = Exclude<HeadwearId, 'job'>;

interface Trophy {
  /** Couleur de la calotte. Null : celle du joueur. */
  cap: string | null;
  /** Ce qui se pose dessus, origine au bord du crâne. */
  parts(): BufferGeometry[];
}

const cone = (bottom: number, top: number, height: number, color: string, y: number, sides = 18): BufferGeometry =>
  paint(new CylinderGeometry(top, bottom, height, sides), color, [0, y, 0]);
const ball = (radius: number, color: string, y: number): BufferGeometry => paint(new SphereGeometry(radius, 12, 9), color, [0, y, 0]);
const ring = (radius: number, tube: number, color: string, y: number): BufferGeometry =>
  paint(new TorusGeometry(radius, tube, 7, 24).rotateX(Math.PI / 2), color, [0, y, 0]);

/** Chapeaux à gagner. Chacun garde un bandeau à la couleur du joueur : on doit toujours savoir qui c'est. */
export const TROPHIES: Record<TrophyId, Trophy> = {
  cone: {
    cap: '#e8641c',
    parts: () => [
      box([1.45, 0.08, 1.45], '#e8641c', [0, -0.02, 0]),
      cone(0.6, 0.44, 0.38, '#e8641c', 0.24),
      cone(0.45, 0.33, 0.26, '#ffffff', 0.56),
      cone(0.34, 0.23, 0.24, '#e8641c', 0.81),
      cone(0.24, 0.13, 0.22, '#ffffff', 1.04),
      cone(0.14, 0.06, 0.18, '#e8641c', 1.24),
    ],
  },
  bucket: {
    cap: '#7d8c99',
    parts: () => [
      cone(0.7, 0.54, 0.7, '#8d9ca8', 0.45, 22),
      ring(0.7, 0.045, '#5d6872', 0.11),
      ring(0.6, 0.02, '#5d6872', 0.5),
      paint(new TorusGeometry(0.72, 0.03, 6, 18, Math.PI).rotateX(-0.9), '#39444d', [0, 0.13, 0.04]),
    ],
  },
  bigouden: {
    cap: null,
    parts: () => [
      cone(0.36, 0.31, 0.92, '#fffdf6', 0.82, 20),
      ...range(4).map((i) => ring(0.36 - i * 0.013, 0.022, '#e6dfcd', 0.45 + i * 0.24)),
      ball(0.305, '#fffdf6', 1.27),
      // Les rubans tombent sur la nuque, plaqués contre la calotte.
      ...[-1, 1].map((side) => box([0.14, 0.72, 0.03], '#fffdf6', [side * 0.17, -0.12, -0.62])),
    ],
  },
  sailor: {
    cap: '#1f3550',
    parts: () => [
      ...range(3).map((i) => ring(Math.sqrt(1 - (0.32 + i * 0.22) ** 2) * 0.605, 0.022, '#ffffff', 0.16 + i * 0.11)),
      ball(0.16, '#d8402a', 0.6),
    ],
  },
  gull: { cap: null, parts: () => createGull(1.25, 0.72) },
  detective: {
    cap: '#8a6a45',
    parts: () => [
      ...[-1, 1].map((side) =>
        paint(new CylinderGeometry(0.42, 0.42, 0.05, 18, 1, false, 0, Math.PI).rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2).rotateX(side * 0.22), '#73563a', [0, -0.03, side * 0.5]),
      ),
      ...[-1, 1].map((side) => paint(new SphereGeometry(0.2, 10, 8).scale(0.45, 1.25, 1), '#9b7a52', [side * 0.52, 0.27, 0])),
      box([0.22, 0.09, 0.09], '#5a4330', [0, 0.53, 0]),
    ],
  },
  party: {
    cap: null,
    parts: () => [
      ...range(5).map((i) => cone(0.5 - i * 0.095, 0.405 - i * 0.095, 0.26, i % 2 ? '#2e86ab' : '#f5c400', 0.33 + i * 0.26)),
      ball(0.14, '#e4572e', 1.55),
    ],
  },
  crown: {
    cap: null,
    parts: () => [
      paint(new CylinderGeometry(0.67, 0.65, 0.3, 24, 1, true), '#d9a441', [0, 0.1, 0]),
      paint(new CylinderGeometry(0.64, 0.62, 0.3, 24, 1, true).scale(-1, 1, 1), '#b98435', [0, 0.1, 0]),
      ...range(8).map((i) => {
        const angle = (i / 8) * Math.PI * 2;
        return paint(new ConeGeometry(0.17, 0.32, 4), '#d9a441', [Math.sin(angle) * 0.63, 0.4, Math.cos(angle) * 0.63]);
      }),
      ...range(8).map((i) => {
        const angle = ((i + 0.5) / 8) * Math.PI * 2;
        return paint(new SphereGeometry(0.06, 8, 6), i % 2 ? '#d8402a' : '#2e86ab', [Math.sin(angle) * 0.67, 0.1, Math.cos(angle) * 0.67]);
      }),
    ],
  },
  golden: {
    cap: '#f2b705',
    parts: () => [
      cone(0.78, 0.68, 0.05, '#f2b705', -0.01, 28),
      paint(new SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.1, 0.56, 0.64), '#ffd54a'),
      post(0.13, 0.05, '#ffffff', [0, 0.26, 0.55], 6),
      box([0.26, 0.2, 0.05], '#ffd54a', [0, 0.24, 0.57]),
    ],
  },
};

const cache = new Map<TrophyId, BufferGeometry>();

/** Géométrie fusionnée, partagée entre tous ceux qui portent ce chapeau. */
export function trophyGeometry(id: TrophyId): BufferGeometry {
  const known = cache.get(id);
  if (known) return known;
  const merged = mergeGeometries(TROPHIES[id].parts());
  cache.set(id, merged);
  return merged;
}
