import type { ItemId, Vec3 } from '@pont/shared';
import { CylinderGeometry, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF_TURN, box, cycle, paint, post, range, rod } from './geometry-kit';

/**
 * Recul des détails par rapport au bout d'une pièce. Deux faces de couleurs différentes au même endroit
 * scintillent dès qu'on s'éloigne : `coplanar.test.ts` vérifie qu'il n'y en a aucune.
 */
const INSET = 0.02;

/** Poutre métallique en I, avec raidisseurs. */
function steelGirder({ x, y, z }: Vec3): BufferGeometry[] {
  const flange = y * 0.2;
  const ribs = Math.max(2, Math.round(x / 1.3));
  return [
    box([x, flange, z], '#c8502f', [0, (y - flange) / 2, 0]),
    box([x, flange, z], '#b04428', [0, (flange - y) / 2, 0]),
    box([x, y - flange * 2, z * 0.24], '#a23c23'),
    ...range(ribs + 1).map((i) =>
      box([0.08, y - flange, z * 0.86], '#d65f3b', [-x / 2 + 0.04 + INSET + (i * (x - 0.08 - INSET * 2)) / ribs, 0, 0]),
    ),
  ];
}

/** Section de tablier : des lames côte à côte, jamais tout à fait de la même teinte. */
const boards =
  (colors: readonly string[], boardWidth: number, gap = 0.035) =>
  ({ x, y, z }: Vec3): BufferGeometry[] => {
    const count = Math.max(1, Math.round(x / boardWidth));
    const width = x / count;
    return range(count).map((i) =>
      box([width - gap, y, z - (i % 2) * 0.09], cycle(colors, i), [
        -x / 2 + width * (i + 0.5),
        ((i * 7) % 3) * 0.006,
        (((i * 5) % 3) - 1) * 0.03,
      ]),
    );
  };

/** Treillis latéral, qui sert aussi de garde-corps. */
function steelTruss({ x, y, z }: Vec3): BufferGeometry[] {
  const bar = 0.13;
  const cells = Math.max(1, Math.round(x / 1.5));
  const cell = (x - bar) / cells;
  const angle = Math.atan2(y - bar, cell);
  return [
    box([x, bar, z], '#f0b429', [0, (y - bar) / 2, 0]),
    box([x, bar, z], '#dba01f', [0, (bar - y) / 2, 0]),
    ...range(cells + 1).map((i) => box([bar, y - bar * 2, z * 0.9], '#e5a925', [-x / 2 + bar / 2 + i * cell, 0, 0])),
    ...range(cells).map((i) =>
      box([Math.hypot(cell, y - bar), bar * 0.8, z * 0.6], '#c98e17', [-x / 2 + bar / 2 + (i + 0.5) * cell, 0, 0], i % 2 ? angle : -angle),
    ),
  ];
}

/** Pylône rayé, couché pendant le transport, debout une fois posé. */
function pylon(size: Vec3): BufferGeometry[] {
  const isStanding = size.y > size.x;
  const length = Math.max(size.x, size.y);
  const width = size.z;
  const bands = 7;
  const parts = [
    ...range(bands).map((i) =>
      box([length / bands, width * 0.72, width * 0.72], i % 2 ? '#f4f1e8' : '#d8402a', [-length / 2 + (length / bands) * (i + 0.5), 0, 0]),
    ),
    box([0.35, width * 1.5, width * 1.5], '#5d6872', [-length / 2 + 0.17 - INSET, 0, 0]),
    box([0.3, width * 1.15, width * 1.15], '#39444d', [length / 2 - 0.15 + INSET, 0, 0]),
  ];
  return isStanding ? parts.map((part) => part.rotateZ(HALF_TURN)) : parts;
}

function cableReel({ y, z }: Vec3): BufferGeometry[] {
  const disc = (at: number): BufferGeometry => rod(y / 2, 0.1, '#b97e40', [at, 0, 0], 14);
  return [disc(-0.35), disc(0.35), rod(z * 0.34, 0.6, '#454f58', [0, 0, 0], 14), rod(0.09, 0.95, '#2f3a42')];
}

/** Longeron fin : le vrai câble porteur est dessiné par SuspensionCables. */
function cable({ x }: Vec3): BufferGeometry[] {
  return [rod(0.11, x, '#4b5966'), ...range(Math.round(x / 2) + 1).map((i) => rod(0.16, 0.14, '#7d8c99', [-x / 2 + 0.07 + INSET + i * ((x - 0.14 - INSET * 2) / Math.round(x / 2)), 0, 0]))];
}

function stay({ x, y }: Vec3): BufferGeometry[] {
  const posts = Math.max(2, Math.round(x / 1.7));
  return [
    rod(0.06, x, '#dfe7ec', [0, y / 2 - 0.06, 0]),
    rod(0.04, x, '#aebbc5', [0, 0, 0]),
    ...range(posts + 1).map((i) => post(0.06, y, '#d8402a', [-x / 2 + 0.06 + (i * (x - 0.12)) / posts, 0, 0])),
  ];
}

function log({ x, y }: Vec3): BufferGeometry[] {
  const radius = y / 2;
  return [
    rod(radius, x - 0.04, '#7a5230', [0, 0, 0], 9),
    rod(radius * 0.86, x, '#e0b277', [0, 0, 0], 9),
    ...range(4).map((i) =>
      post(0.05, 0.3, '#6a4526', [-x * 0.36 + i * x * 0.24, radius * (i % 2 ? 0.9 : 0.6), radius * (i % 2 ? 0.2 : -0.6)], 5),
    ),
  ];
}

function sawnDeck({ x, y, z }: Vec3): BufferGeometry[] {
  const count = Math.max(1, Math.round(x / 0.3));
  const width = x / count;
  return range(count).map((i) =>
    paint(
      new CylinderGeometry(width * 0.5, width * 0.5, z - ((i * 3) % 4) * 0.08, 7).rotateX(HALF_TURN).scale(0.96, (y * 1.15) / width, 1),
      cycle(['#dcae72', '#cf9e60', '#e3b980', '#c9975a'], i),
      [-x / 2 + width * (i + 0.5), 0, 0],
    ),
  );
}

function logRail({ x, y }: Vec3): BufferGeometry[] {
  const posts = Math.max(2, Math.round(x / 1.8));
  return [
    rod(0.09, x, '#8a5a34', [0, y / 2 - 0.09, 0], 7),
    rod(0.07, x, '#9a683f', [0, -0.05, 0], 7),
    ...range(posts + 1).map((i) => post(0.1, y, '#74492a', [-x / 2 + 0.1 + (i * (x - 0.2)) / posts, 0, 0], 7)),
  ];
}

const STONES = ['#a9a79f', '#97968f', '#b7b4aa', '#8b8b86'];

/** Arche : des claveaux de plus en plus hauts vers les appuis. */
function stoneArch({ x, y, z }: Vec3): BufferGeometry[] {
  const count = 9;
  const width = x / count;
  return range(count).map((i) => {
    const t = (i + 0.5) / count - 0.5;
    const height = y + t * t * 4.6;
    return box([width - 0.03, height, z], cycle(STONES, i * 3), [-x / 2 + width * (i + 0.5), (y - height) / 2, 0]);
  });
}

function slab({ x, y, z }: Vec3): BufferGeometry[] {
  return range(6).map((i) => {
    const column = i % 2;
    const row = Math.floor(i / 2);
    return box([x / 2 - 0.03, y, z / 3 - 0.03], cycle(STONES, i * 5 + 1), [(column - 0.5) * (x / 2), 0, (row - 1) * (z / 3)]);
  });
}

function parapet({ x, y, z }: Vec3): BufferGeometry[] {
  const count = Math.max(3, Math.round(x / 0.9));
  const width = x / count;
  return range(count).map((i) => {
    const height = i % 2 ? y * 0.62 : y;
    return box([width - 0.03, height, z * 1.7], cycle(STONES, i * 3 + 2), [-x / 2 + width * (i + 0.5), (height - y) / 2, 0]);
  });
}

function scrapRail({ x, y, z }: Vec3): BufferGeometry[] {
  const colors = ['#c8502f', '#2e86ab', '#e8c35a', '#8fae5c', '#b9b0a2'];
  const count = Math.max(3, Math.round(x / 0.7));
  const width = x / count;
  return [
    box([x, 0.1, z * 0.8], '#6a5a4c', [0, -y * 0.1, 0]),
    ...range(count).map((i) => {
      const height = y * (0.7 + ((i * 7) % 4) * 0.1);
      return box([width * 0.82, height, z * 0.6], cycle(colors, i * 2), [-x / 2 + width * (i + 0.5), (height - y) / 2, 0], (((i * 5) % 3) - 1) * 0.06);
    }),
  ];
}

/** Madrier cerclé de fer. */
function oakBeam({ x, y, z }: Vec3): BufferGeometry[] {
  return [
    box([x, y, z], '#7d5733'),
    box([x - 0.02, y * 0.4, z + 0.03], '#8c6339'),
    ...range(4).map((i) => box([0.14, y + 0.05, z + 0.06], '#39444d', [-x * 0.4 + (i * x * 0.8) / 3, 0, 0])),
  ];
}

/** Chaînes tendues entre des poteaux trapus. */
function chainRail({ x, y }: Vec3): BufferGeometry[] {
  const posts = Math.max(2, Math.round(x / 2));
  const gap = (x - 0.24) / posts;
  return [
    ...range(posts + 1).map((i) => box([0.24, y, 0.24], '#6a4526', [-x / 2 + 0.12 + i * gap, 0, 0])),
    ...range(posts).flatMap((i) =>
      range(5).map((k) => {
        const t = (k + 0.5) / 5;
        const sag = 0.26 * (1 - (t * 2 - 1) ** 2);
        return paint(new TorusGeometry(0.1, 0.035, 5, 8).rotateY((k % 2) * HALF_TURN).scale(1.5, 1, 1), '#5d6872', [-x / 2 + 0.12 + (i + t) * gap, y * 0.36 - sag, 0]);
      }),
    ),
  ];
}

/** Bloc préfabriqué : un conteneur nervuré, avec ses anneaux de levage. */
function container({ x, y, z }: Vec3): BufferGeometry[] {
  const ribs = Math.round(x / 0.42);
  const depth = z * 2.1;
  return [
    box([x - INSET * 4, y * 1.25, depth], '#d9822b'),
    ...range(ribs).map((i) => box([0.12, y * 1.1, depth + 0.08], '#c06f1f', [-x / 2 + (x / ribs) * (i + 0.5), 0, 0])),
    ...[-1, 1].map((side) => box([0.16, y * 1.35, depth + 0.12], '#39444d', [(side * (x - 0.16)) / 2, 0, 0])),
    ...[-1, 1].map((side) => paint(new TorusGeometry(0.13, 0.04, 6, 10), '#39444d', [side * x * 0.3, y * 0.72, 0])),
  ];
}

function concreteDeck({ x, y, z }: Vec3): BufferGeometry[] {
  return [
    box([x - 0.03, y, z], '#b7b9b8'),
    ...range(3).map((i) => box([0.05, y + 0.012, z - 0.3], '#9da09f', [-x / 3 + (i * x) / 3, 0, 0])),
    ...[-1, 1].map((side) => box([x - 0.03 - INSET * 2, y + 0.02, 0.16], '#f0b429', [0, 0, side * (z / 2 - 0.12)])),
  ];
}

function guardRail({ x, y, z }: Vec3): BufferGeometry[] {
  const posts = Math.max(2, Math.round(x / 2));
  return [
    box([x, y * 0.22, z * 0.5], '#cdd6dc', [0, y * 0.3, 0]),
    box([x, y * 0.22, z * 0.5], '#b9c4cc', [0, y * 0.02, 0]),
    ...range(posts + 1).map((i) => box([0.12, y, z * 0.7], '#7f8f9c', [-x / 2 + 0.06 + INSET + (i * (x - 0.12 - INSET * 2)) / posts, 0, 0])),
  ];
}

function bucket({ x, y }: Vec3): BufferGeometry[] {
  return [
    paint(new CylinderGeometry(x * 0.5, x * 0.38, y, 12), '#5f7d95'),
    paint(new CylinderGeometry(x * 0.45, x * 0.45, 0.04, 12), '#b9b6ae', [0, y / 2, 0]),
    paint(new TorusGeometry(x * 0.42, 0.025, 5, 12, Math.PI), '#39444d', [0, y / 2, 0]),
  ];
}

/** Les objets de récupération sont de vrais modèles, dessinés à part. */
type DrawnItem = Exclude<ItemId, 'bed' | 'pallet' | 'couch' | 'cabinet' | 'dumpster'>;

const BUILDERS: Record<DrawnItem, (size: Vec3) => BufferGeometry[]> = {
  steelGirder,
  woodDeck: boards(['#c98f4e', '#b97e40', '#d49c5b', '#bf8747', '#cb9455'], 0.36),
  steelTruss,
  pylon,
  cableReel,
  cable,
  metalDeck: boards(['#8d9ca8', '#a3b1bc', '#7f8f9c'], 0.5, 0.06),
  stay,
  log,
  sawnDeck,
  logRail,
  scrapRail,
  stoneArch,
  slab,
  parapet,
  oakBeam,
  oakDeck: boards(['#8c6339', '#7d5733', '#9a6f42', '#84603a'], 0.55, 0.045),
  chainRail,
  container,
  concreteDeck,
  guardRail,
  bucket,
};

export const isDrawnItem = (item: ItemId): item is DrawnItem => item in BUILDERS;

/** Le métal brille un peu, le reste non. */
export const isMetallic = (item: ItemId): boolean =>
  ['steelGirder', 'steelTruss', 'cable', 'metalDeck', 'stay', 'bucket', 'guardRail'].includes(item);

const cache = new Map<string, BufferGeometry>();

/** Une pièce = une géométrie fusionnée et colorée, partagée entre tous les exemplaires de même taille. */
export function getPieceGeometry(item: DrawnItem, size: Vec3): BufferGeometry {
  const key = `${item}:${size.x.toFixed(2)}:${size.y.toFixed(2)}:${size.z.toFixed(2)}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const merged = mergeGeometries(BUILDERS[item](size));
  cache.set(key, merged);
  return merged;
}
