import type { Vec3 } from './level';

/** Encombrement des modèles à l'échelle 1, mesuré dans les fichiers KayKit. */
const MODEL_SIZE = {
  tent: { x: 0.44, y: 0.5, z: 0.44 },
  building_scaffolding: { x: 1.9, y: 1.3, z: 2.1 },
  building_tavern_blue: { x: 1.1, y: 1.4, z: 1.2 },
  building_home_A_red: { x: 0.8, y: 0.93, z: 0.8 },
  building_home_B_red: { x: 0.88, y: 1.28, z: 1 },
  building_home_A_blue: { x: 0.8, y: 0.93, z: 0.8 },
  building_home_B_blue: { x: 0.88, y: 1.28, z: 1 },
  car_stationwagon: { x: 0.42, y: 0.37, z: 0.94 },
  car_hatchback: { x: 0.42, y: 0.37, z: 0.81 },
  car_sedan: { x: 0.42, y: 0.37, z: 0.94 },
  dumpster: { x: 0.56, y: 0.32, z: 0.36 },
  resource_stone: { x: 0.42, y: 0.28, z: 0.36 },
  resource_lumber: { x: 0.68, y: 0.21, z: 0.33 },
  weaponrack: { x: 0.2, y: 0.24, z: 0.13 },
  fence: { x: 4, y: 2.2, z: 0.4 },
  // Lampadaires et drapeaux : seul le poteau arrête quelqu'un.
  streetlight: { x: 0.06, y: 0.96, z: 0.06 },
  post_lantern: { x: 0.4, y: 3.3, z: 0.4 },
  flag_red: { x: 0.06, y: 0.28, z: 0.06 },
  flag_blue: { x: 0.06, y: 0.28, z: 0.06 },
  flag_yellow: { x: 0.06, y: 0.28, z: 0.06 },
  rock_single_C: { x: 0.31, y: 0.19, z: 0.3 },
  rock_single_D: { x: 0.26, y: 0.16, z: 0.23 },
  rock_single_E: { x: 0.44, y: 0.19, z: 0.3 },
  barrel: { x: 0.2, y: 0.21, z: 0.2 },
  crate_A_big: { x: 0.22, y: 0.21, z: 0.22 },
  crate_B_small: { x: 0.14, y: 0.14, z: 0.14 },
  bucket_water: { x: 0.14, y: 0.11, z: 0.14 },
  wheelbarrow: { x: 0.24, y: 0.19, z: 0.5 },
  sack: { x: 0.1, y: 0.06, z: 0.16 },
  bench: { x: 2, y: 0.5, z: 0.75 },
  target: { x: 0.24, y: 0.3, z: 0.14 },
  armchair_pillows: { x: 1.8, y: 1.22, z: 1.6 },
  /** Dessiné par le client, pas dans le pack de modèles. */
  ball: { x: 0.7, y: 0.7, z: 0.7 },
} as const satisfies Record<string, Vec3>;

export type DecorModel = keyof typeof MODEL_SIZE;

export interface DecorDef {
  id: string;
  model: DecorModel;
  /** Point au sol. */
  position: Vec3;
  rotation: number;
  scale: number;
  /** Taille réelle de la boîte de collision. */
  size: Vec3;
  /** Masse en kg pour ce qu'on peut bousculer, null pour ce qui ne bouge pas. */
  mass: number | null;
}

type Entry = [model: DecorModel, x: number, z: number, rotation: number, scale: number, mass?: number, y?: number];

const HALF_TURN = Math.PI / 2;

/** Le bras du modèle part vers -X : on tourne pour qu'il surplombe la route, quel que soit le trottoir. */
const streetlight = (x: number, z: number): Entry => ['streetlight', x, z, z > 0 ? -HALF_TURN : HALF_TURN, 4.4];

/** Positions pour un pont moyen. La berge de droite se décale avec la longueur du pont. */
const ENTRIES: readonly Entry[] = [
  // Camp de base : la cantine et son food-truck
  ['building_tavern_blue', -60.5, -11.4, 0, 4.4],
  ['car_stationwagon', -44, -10.2, HALF_TURN, 5],
  ['weaponrack', -40.6, -10.6, 0.3, 7],
  ['barrel', -52.2, -10.2, 0, 5, 26],
  ['crate_A_big', -51.4, -11.4, 0.5, 5, 40],
  ['sack', -41.6, -9, 0.7, 7, 18],
  ['crate_A_big', -40.2, -8.6, 0.4, 5, 40],
  // Coin du feu
  ['bench', -36.4, -8, 0, 1.1, 34],
  ['bench', -36.4, -4.2, Math.PI, 1.1, 34],
  ['armchair_pillows', -38.9, -6.1, HALF_TURN, 0.75, 45],
  ['resource_lumber', -33.6, -9.8, 0.3, 4],
  // Terrain de foot
  ['ball', -54, 6.8, 0, 1, 1.2],
  ['bench', -55, 11.6, Math.PI, 1.1, 34],
  ['post_lantern', -62.5, 11.4, 2.4, 1],
  // Tentes et bazar
  ['tent', -43, 10.9, 2.4, 7],
  ['tent', -37, 11, 1.9, 7],
  ['barrel', -34.4, 5.2, 0, 5, 26],
  ['barrel', -33.3, 5.2, 0, 5, 26],
  ['barrel', -33.85, 6.2, 0, 5, 26],
  ['crate_B_small', -33.85, 5.5, 0.4, 5, 14, 1.1],
  ['wheelbarrow', -34, 8.6, 2.2, 5, 22],
  streetlight(-33, 3.7),
  streetlight(-43, 3.4),
  streetlight(-54.6, -3.4),
  streetlight(-62, 3.6),
  ['flag_blue', -36.6, -3.3, HALF_TURN, 7],
  ['flag_yellow', -36.6, 3.4, HALF_TURN, 7],
  // Pied du pont
  ['flag_red', -13.2, 5.9, HALF_TURN, 7],
  ['flag_red', -13.2, -5.9, HALF_TURN, 7],
  // Village à livrer
  ['building_tavern_blue', 27, -8.5, 0.3, 5],
  ['building_home_A_red', 21, 9, 3, 5],
  ['building_home_B_red', 29, 9.5, 3.4, 5],
  ['building_home_A_blue', 37, -8.5, -0.2, 5],
  ['building_home_B_blue', 38, 9.5, 2.9, 5],
  ['building_home_A_red', 46, 8.5, 3.2, 5],
  ['car_hatchback', 33.4, -9, 0.2, 4.7],
  streetlight(24, 3.7),
  ['flag_yellow', 13.2, 3.9, HALF_TURN, 7],
  ['flag_yellow', 13.2, -3.9, HALF_TURN, 7],
  ['bench', 21.5, -4.4, 0, 1.1, 30],
  ['target', 19, -10.5, -0.8, 6, 16],
  ['barrel', 22.4, -6.4, 0, 5, 26],
  ['barrel', 23.6, -6, 0, 5, 26],
  ['rock_single_C', 16, -12, 1, 7],
  ['rock_single_E', 14.6, -12, 2.4, 6],
];

const MEDIUM_RIGHT_EDGE = 12;

/** Décor de la zone de jeu, partagé : ce qui est dessiné est exactement ce qui arrête les joueurs. */
export function createDecor(gorge: { right: number }): DecorDef[] {
  const shifted = ENTRIES.map(([model, x, ...rest]): Entry => [model, x > 0 ? x + gorge.right - MEDIUM_RIGHT_EDGE : x, ...rest]);
  return shifted.map(([model, x, z, rotation, scale, mass, y = 0], i) => {
    const base = MODEL_SIZE[model];
    return {
      id: `decor-${i}`,
      model,
      position: { x, y, z },
      rotation,
      scale,
      size: { x: base.x * scale, y: base.y * scale, z: base.z * scale },
      mass: mass ?? null,
    };
  });
}
