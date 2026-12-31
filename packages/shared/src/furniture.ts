import type { ItemId } from './items';

export interface FurnitureSpec {
  model: string;
  /** Emprise du modèle une fois tourné, à l'échelle 1. */
  x: number;
  z: number;
  /** Hauteur du dessus plat, là où passeront les roues. */
  top: number;
  rotation: number;
  scaleY: number;
}

const QUARTER = Math.PI / 2;

/** Pièces représentées par un vrai meuble. Le serveur en tire la hitbox, le client l'affichage. */
export const FURNITURE: Partial<Record<ItemId, FurnitureSpec>> = {
  bed: { model: 'bed_double_A', x: 3.1, z: 3, top: 0.605, rotation: 0, scaleY: 1 },
  pallet: { model: 'Pallet_Large', x: 4, z: 4, top: 0.5, rotation: 0, scaleY: 1 },
  couch: { model: 'couch', x: 1.6, z: 3, top: 0.55, rotation: QUARTER, scaleY: 1 },
  cabinet: { model: 'cabinet_medium', x: 1, z: 2, top: 1, rotation: QUARTER, scaleY: 1 },
  dumpster: { model: 'dumpster', x: 0.36, z: 0.56, top: 0.32, rotation: QUARTER, scaleY: 4 },
};
