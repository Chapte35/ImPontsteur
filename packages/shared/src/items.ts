/** Rôle d'une pièce dans la structure. Les règles raisonnent sur le rôle, l'affichage sur l'objet. */
export type PieceKind = 'pylon' | 'girder' | 'plank' | 'truss' | 'reel' | 'bucket';

export type ItemId =
  | 'steelGirder'
  | 'woodDeck'
  | 'steelTruss'
  | 'pylon'
  | 'cableReel'
  | 'cable'
  | 'metalDeck'
  | 'stay'
  | 'log'
  | 'sawnDeck'
  | 'logRail'
  | 'bed'
  | 'pallet'
  | 'couch'
  | 'cabinet'
  | 'dumpster'
  | 'scrapRail'
  | 'stoneArch'
  | 'slab'
  | 'parapet'
  | 'oakBeam'
  | 'oakDeck'
  | 'chainRail'
  | 'container'
  | 'concreteDeck'
  | 'guardRail'
  | 'bucket';

export interface ItemSpec {
  id: ItemId;
  kind: PieceKind;
  label: string;
  /** Facteur de vitesse quand on la porte seul. */
  soloSpeed: number;
  /** Se porte à deux. */
  canShare: boolean;
  mass: number;
}

const item = (
  id: ItemId,
  kind: PieceKind,
  label: string,
  soloSpeed: number,
  canShare: boolean,
  mass: number,
): ItemSpec => ({ id, kind, label, soloSpeed, canShare, mass });

export const ITEMS: Readonly<Record<ItemId, ItemSpec>> = {
  steelGirder: item('steelGirder', 'girder', 'poutre', 0.42, true, 300),
  woodDeck: item('woodDeck', 'plank', 'planches', 0.92, false, 45),
  steelTruss: item('steelTruss', 'truss', 'renfort', 0.7, true, 120),
  pylon: item('pylon', 'pylon', 'pylône', 0.3, true, 350),
  cableReel: item('cableReel', 'reel', 'bobine de câble', 0.75, false, 80),
  cable: item('cable', 'girder', 'câble', 0.4, false, 200),
  metalDeck: item('metalDeck', 'plank', 'tablier', 0.85, false, 60),
  stay: item('stay', 'truss', 'hauban', 0.75, true, 90),
  log: item('log', 'girder', 'tronc', 0.42, true, 280),
  sawnDeck: item('sawnDeck', 'plank', 'planches sciées', 0.92, false, 45),
  logRail: item('logRail', 'truss', 'rambarde', 0.75, true, 90),
  bed: item('bed', 'plank', 'lit', 0.4, true, 90),
  pallet: item('pallet', 'plank', 'grande palette', 0.45, true, 80),
  couch: item('couch', 'plank', 'canapé', 0.7, true, 60),
  cabinet: item('cabinet', 'plank', 'buffet', 0.7, true, 60),
  dumpster: item('dumpster', 'plank', 'benne', 0.6, true, 80),
  scrapRail: item('scrapRail', 'truss', 'clôture', 0.8, true, 60),
  stoneArch: item('stoneArch', 'girder', 'arche', 0.3, true, 420),
  slab: item('slab', 'plank', 'dalle', 0.72, false, 110),
  parapet: item('parapet', 'truss', 'parapet', 0.6, true, 160),
  oakBeam: item('oakBeam', 'girder', 'madrier', 0.42, true, 290),
  oakDeck: item('oakDeck', 'plank', 'plateau de chêne', 0.85, false, 60),
  chainRail: item('chainRail', 'truss', 'chaîne', 0.8, true, 80),
  container: item('container', 'girder', 'bloc préfabriqué', 0.3, false, 500),
  concreteDeck: item('concreteDeck', 'plank', 'dalle de béton', 0.6, true, 130),
  guardRail: item('guardRail', 'truss', 'glissière', 0.75, true, 100),
  bucket: item('bucket', 'bucket', 'seau de mortier', 0.95, false, 12),
};

/** Façon de fixer les bouts de poutre, propre à chaque pont. */
export type Fixing = 'bolt' | 'clamp' | 'rope' | 'mortar' | 'peg' | 'weld';

export const FIXINGS: Readonly<Record<Fixing, { name: string; plural: string; verb: string; seized: string }>> = {
  bolt: { name: 'boulon', plural: 'Boulons', verb: 'boulonner', seized: 'grippé' },
  clamp: { name: 'serre-câble', plural: 'Serre-câbles', verb: 'serrer le câble', seized: 'gelé' },
  rope: { name: 'nœud', plural: 'Nœuds', verb: 'nouer la corde', seized: 'emmêlé' },
  peg: { name: 'cheville', plural: 'Chevilles', verb: 'enfoncer la cheville', seized: 'coincée' },
  weld: { name: 'soudure', plural: 'Soudures', verb: 'souder', seized: 'encrassée' },
  mortar: { name: 'joint', plural: 'Joints', verb: 'maçonner', seized: 'fissuré' },
};

/** Joints maçonnés avec un seau plein. */
export const BUCKET_DOSES = 4;
/** Sections de tablier tirées d'un tronc. */
export const DECKS_PER_LOG = 8;
