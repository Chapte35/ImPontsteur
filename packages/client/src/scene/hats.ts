import { BufferAttribute, BufferGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector2 } from 'three';

import { TROPHIES, trophyGeometry } from './headwear';
import type { TrophyId } from './headwear';

export type HatId = 'helmet' | 'toque' | TrophyId;

/**
 * Où se pose un couvre-chef, dans la pose de repos. Tous les ouvriers ont le même crâne : se caler
 * dessus, et surtout pas sur la coiffure, évite un casque de travers dès qu'il y a une queue-de-cheval.
 */
export const HAT_SEAT = { y: 1.84, z: 0.02 } as const;

/** Intérieur de chaque chapeau : demi-ellipsoïde au-dessus du bord. */
const CAVITIES = { helmet: { radius: 0.6, height: 0.5 }, toque: { radius: 0.56, height: 0.5 } };
/** Les chapeaux gagnés se posent tous sur la même calotte que le casque : une seule forme à vérifier. */
export const cavityOf = (hat: HatId): { radius: number; height: number } => (hat === 'toque' ? CAVITIES.toque : CAVITIES.helmet);
/** Jeu entre le crâne et le chapeau, pour que rien ne scintille ni ne dépasse. */
const CLEARANCE = 0.9;
/** On rentre les cheveux un peu avant le bord : un triangle à cheval dessus percerait sinon la coque. */
const TUCK_FROM = -0.03;

const SHELL = 0.012;

const HELMET = {
  dome: new SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(CAVITIES.helmet.radius, CAVITIES.helmet.height, CAVITIES.helmet.radius),
  /** Nervure centrale : la même coque, plus fine et à peine plus haute. */
  crest: new SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.1, CAVITIES.helmet.height + 0.05, CAVITIES.helmet.radius + 0.045),
  ribs: [-1, 1].map((side) =>
    new SphereGeometry(1, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(0.055, CAVITIES.helmet.height - 0.035, CAVITIES.helmet.radius - 0.06)
      .rotateZ(-side * 0.12)
      .translate(side * 0.23, 0.012, 0),
  ),
  brim: new LatheGeometry(
    [
      [0.55, 0.035],
      [0.61, 0.05],
      [0.69, 0.005],
      [0.69, -0.03],
      [0.55, -0.02],
    ].map(([x, y]) => new Vector2(x, y)),
    28,
  ),
};

const BAND = new CylinderGeometry(0.625, 0.625, 0.1, 26, 1, true);

const TOQUE = {
  band: new CylinderGeometry(0.61, 0.61, 0.2, 24),
  tube: new CylinderGeometry(0.62, 0.58, 0.4, 18),
  puff: new SphereGeometry(0.71, 14, 9).scale(1, 0.48, 1),
};

/** Visière : l'avant du bord s'allonge. */
function stretchFront(geometry: BufferGeometry, length: number): BufferGeometry {
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const [x, z] = [positions.getX(i), positions.getZ(i)];
    const radius = Math.hypot(x, z);
    const front = Math.max(0, z / radius) ** 2;
    const isEdge = radius > 0.65;
    if (isEdge) {
      positions.setZ(i, z + front * length);
      positions.setY(i, positions.getY(i) - front * 0.035);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}
stretchFront(HELMET.brim, 0.2);

function assemble(parts: ReadonlyArray<{ geometry: BufferGeometry; material: MeshStandardMaterial; y?: number }>): Group {
  const hat = new Group();
  for (const { geometry, material, y = 0 } of parts) {
    const mesh = new Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    hat.add(mesh);
  }
  hat.position.set(0, HAT_SEAT.y, HAT_SEAT.z);
  return hat;
}

/** Casque de chantier, à la couleur du joueur. */
function createHelmet(color: string): Group {
  const material = new MeshStandardMaterial({ color, roughness: 0.35 });
  const edge = new MeshStandardMaterial({ color, roughness: 0.35, side: 2 });
  return assemble([
    { geometry: HELMET.dome, material },
    { geometry: HELMET.crest, material },
    ...HELMET.ribs.map((geometry) => ({ geometry, material })),
    { geometry: HELMET.brim, material: edge },
  ]);
}

/** Toque de cuistot, avec un bandeau à la couleur du joueur : on doit toujours savoir qui c'est. */
function createToque(color: string): Group {
  const white = new MeshStandardMaterial({ color: '#fffaf0', roughness: 0.9 });
  return assemble([
    { geometry: TOQUE.band, material: new MeshStandardMaterial({ color, roughness: 0.6 }), y: 0.07 },
    { geometry: TOQUE.tube, material: white, y: 0.34 },
    { geometry: TOQUE.puff, material: white, y: 0.58 },
  ]);
}

/** Chapeau gagné : une calotte, un bandeau à la couleur du joueur, et l'exploit posé dessus. */
function createTrophy(id: TrophyId, color: string): Group {
  const isGold = id === 'golden';
  const cap = new MeshStandardMaterial({ color: TROPHIES[id].cap ?? color, roughness: isGold ? 0.25 : 0.7, metalness: isGold ? 0.55 : 0 });
  return assemble([
    { geometry: HELMET.dome, material: cap },
    { geometry: BAND, material: new MeshStandardMaterial({ color, roughness: 0.6 }), y: 0.03 },
    { geometry: trophyGeometry(id), material: new MeshStandardMaterial({ vertexColors: true, roughness: isGold ? 0.3 : 0.75, metalness: isGold ? 0.5 : 0 }) },
  ]);
}

export function createHat(hat: HatId, color: string): Group {
  if (hat === 'toque') return createToque(color);
  return hat === 'helmet' ? createHelmet(color) : createTrophy(hat, color);
}

const tucked = new WeakMap<BufferGeometry, Map<HatId, BufferGeometry>>();

/** Copie de la tête où tout ce qui dépasserait du chapeau est rentré dedans. Le reste de la coiffure ne bouge pas. */
export function tuckHair(head: BufferGeometry, hat: HatId): BufferGeometry {
  const known = tucked.get(head)?.get(hat);
  if (known) return known;
  const radius = cavityOf(hat).radius * CLEARANCE - SHELL;
  const height = cavityOf(hat).height * CLEARANCE - SHELL;
  const source = head.getAttribute('position');
  const positions = new Float32Array(source.count * 3);
  for (let i = 0; i < source.count; i++) {
    const x = source.getX(i);
    const y = source.getY(i) - HAT_SEAT.y;
    const z = source.getZ(i) - HAT_SEAT.z;
    const rise = Math.max(0, y);
    const reach = Math.hypot(x / radius, rise / height, z / radius);
    const scale = y > TUCK_FROM && reach > 1 ? 1 / reach : 1;
    positions.set([x * scale, (y > 0 ? y * scale : y) + HAT_SEAT.y, z * scale + HAT_SEAT.z], i * 3);
  }
  const result = head.clone().setAttribute('position', new BufferAttribute(positions, 3));
  const byHat = tucked.get(head) ?? new Map<HatId, BufferGeometry>();
  tucked.set(head, byHat.set(hat, result));
  return result;
}
