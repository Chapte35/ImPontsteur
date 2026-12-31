import { createDecor } from './decor';
import type { DecorDef } from './decor';
import type { Fixing, ItemId, PieceKind } from './items';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Le bord gauche ne bouge jamais : un pont plus long repousse seulement la berge d'en face. */
export const GORGE = { leftX: -12, floorY: -10.5, waterY: -9.2 } as const;
const LEFT_BANK = 54;
const RIGHT_BANK = 44;
const SPAN_PITCH = 8;

export type BridgeSize = 'short' | 'medium' | 'long';

/** `halfDepth` : du milieu de la route aux clôtures qui ferment le chantier. */
export const BRIDGE_SIZES: Readonly<Record<BridgeSize, { name: string; spans: number; halfDepth: number }>> = {
  short: { name: 'court', spans: 2, halfDepth: 13 },
  medium: { name: 'moyen', spans: 3, halfDepth: 13 },
  long: { name: 'long', spans: 4, halfDepth: 17 },
};

export const bridgeSizeFor = (players: number): BridgeSize => (players <= 2 ? 'short' : players <= 5 ? 'medium' : 'long');

export const GIRDER_Z = 1.6;
const PIER_WIDTH = 1.2;
export const PIER_SIZE: Vec3 = { x: PIER_WIDTH, y: Math.abs(GORGE.floorY), z: 4.6 };
/** Enfoncement d'une pile engloutie : son sommet affleure sous l'eau. */
export const PIER_SUNK_DEPTH = Math.abs(GORGE.waterY) + 0.3;

export type BlueprintId = 'steel' | 'suspended' | 'logs' | 'scrap' | 'stone' | 'draw' | 'prefab';

export interface Blueprint {
  id: BlueprintId;
  name: string;
  tagline: string;
  /** Mode d'emploi, affiché au début de la partie. */
  steps: string[];
  hasPiers: boolean;
  isSunken: boolean;
  /** Une travée se lève pour laisser passer un bateau avant le convoi. */
  isDrawbridge: boolean;
  materials: { girder: ItemId; truss: ItemId };
  fixing: Fixing;
  /** Temps en plus le premier jour pour un pont moyen, et moitié moins les suivants. */
  extraSeconds: number;
}

export const BLUEPRINTS: readonly Blueprint[] = [
  {
    id: 'steel',
    name: 'Le Viaduc',
    tagline: 'Acier, boulons, huile de coude. Pour apprendre.',
    steps: ['Portez les poutres à deux', 'Posez le plancher', 'Serrez chaque boulon'],
    hasPiers: true,
    isSunken: false,
    isDrawbridge: false,
    materials: { girder: 'steelGirder', truss: 'steelTruss' },
    fixing: 'bolt',
    extraSeconds: 0,
  },
  {
    id: 'suspended',
    name: 'Le Suspendu',
    tagline: 'Aucune pile, beaucoup de vide, et un canon.',
    steps: ['Dressez les 2 pylônes', 'Chargez les bobines dans le canon : il tire les câbles', 'Accrochez le tablier'],
    hasPiers: false,
    isSunken: false,
    isDrawbridge: false,
    materials: { girder: 'cable', truss: 'stay' },
    fixing: 'clamp',
    extraSeconds: 20,
  },
  {
    id: 'logs',
    name: 'Les Rondins',
    tagline: 'Rien n’est livré. La forêt, si.',
    steps: ['Abattez les arbres (attention dessous)', 'Posez les troncs comme poutres', 'Passez-en à la scie pour faire le plancher'],
    hasPiers: true,
    isSunken: false,
    isDrawbridge: false,
    materials: { girder: 'log', truss: 'logRail' },
    fixing: 'rope',
    extraSeconds: 90,
  },
  {
    id: 'scrap',
    name: 'La Récup',
    tagline: 'Budget zéro. Qui a vu un canapé ?',
    steps: ['La vieille structure tient encore : resserrez-la', 'Trouvez le bon objet pour chaque trou', 'Les lits se portent à deux'],
    hasPiers: true,
    isSunken: false,
    isDrawbridge: false,
    materials: { girder: 'steelGirder', truss: 'scrapRail' },
    fixing: 'bolt',
    extraSeconds: 30,
  },
  {
    id: 'stone',
    name: 'L’Englouti',
    tagline: 'Des ruines sous l’eau, du mortier, de la pluie.',
    steps: ['Remontez les piles au treuil, à deux', 'Posez les arches', 'Remplissez un seau à la bétonnière pour maçonner'],
    hasPiers: true,
    isSunken: true,
    isDrawbridge: false,
    materials: { girder: 'stoneArch', truss: 'parapet' },
    fixing: 'mortar',
    extraSeconds: 40,
  },
  {
    id: 'draw',
    name: 'Le Pont-levis',
    tagline: 'Un bateau d’abord, un convoi ensuite. Dans cet ordre.',
    steps: ['Posez les madriers et les plateaux de chêne', 'Le soir, levez le pont au cabestan, à deux', 'Tenez bon jusqu’à ce que le bateau soit passé, puis lâchez'],
    hasPiers: true,
    isSunken: false,
    isDrawbridge: true,
    materials: { girder: 'oakBeam', truss: 'chainRail' },
    fixing: 'peg',
    extraSeconds: 0,
  },
  {
    id: 'prefab',
    name: 'Le Préfa',
    tagline: 'Trop lourd pour vous. Il y a une grue, et un manuel perdu.',
    steps: ['Grimpez dans la grue : visez un bloc, accrochez, posez', 'Quelqu’un à l’élingue calme le balancement', 'Soudez chaque bout'],
    hasPiers: true,
    isSunken: false,
    isDrawbridge: false,
    materials: { girder: 'container', truss: 'guardRail' },
    fixing: 'weld',
    extraSeconds: 60,
  },
];

export interface SlotDef {
  id: string;
  kind: PieceKind;
  item: ItemId;
  /** -1 pour ce qui n'appartient à aucune travée (pylônes). */
  span: number;
  /** -1 = fond, 1 = devant. 0 pour le plancher. */
  side: -1 | 0 | 1;
  center: Vec3;
  size: Vec3;
  /** Points depuis lesquels on peut poser la pièce. Vide : seul le canon y arrive. */
  reachPoints: Vec3[];
  /** Emplacements à remplir avant celui-ci. */
  requires: string[];
  /** Piles qui doivent être sorties de l'eau. */
  requiresPiers: number[];
}

export interface JointDef {
  id: string;
  girderId: string;
  span: number;
  end: -1 | 1;
  side: -1 | 1;
  position: Vec3;
}

export interface PileDef {
  item: ItemId;
  position: Vec3;
  /** Encombrement du tas, pour les collisions. */
  size: Vec3;
  /** Stock de départ, null = illimité. */
  stock: number | null;
}

/** `mast` : le pied de la grue, qui ne fait que gêner le passage. */
export type StationKind = 'winch' | 'cannon' | 'saw' | 'mixer' | 'crane' | 'hook' | 'mast' | 'capstan' | 'buoy' | 'phone';

export interface StationDef {
  id: string;
  kind: StationKind;
  position: Vec3;
  size: Vec3;
}

export interface StaticBox {
  center: Vec3;
  size: Vec3;
  /** Clôture de la zone : arrête les joueurs, pas le convoi qui arrive par la route. */
  isFence?: boolean;
}

/** Tout ce qui découle d'un plan. Calculé à l'identique par le serveur et le client. */
export interface Level {
  blueprint: Blueprint;
  size: BridgeSize;
  gorge: { left: number; right: number; center: number; halfWidth: number };
  /** Zone jouable, fermée par des clôtures. */
  area: { left: number; right: number; halfDepth: number };
  /** Appuis intermédiaires. Sur un pont suspendu, ce sont de simples jonctions sans pile. */
  pierXs: readonly number[];
  /** Au-delà, le convoi est considéré comme arrivé. */
  finishX: number;
  /** Loin derrière la clôture, pour qu'on voie le convoi arriver. */
  startX: number;
  /** Travée qui se lève, null si le pont est fixe. */
  liftSpan: number | null;
  decor: readonly DecorDef[];
  spanLengths: number[];
  slots: readonly SlotDef[];
  joints: readonly JointDef[];
  piles: readonly PileDef[];
  stations: readonly StationDef[];
  /** Arbres à abattre. */
  trees: ReadonlyArray<{ x: number; z: number }>;
  /** Où traînent les objets à récupérer. */
  scatter: ReadonlyArray<{ x: number; z: number }>;
  /** Emplacements remplis dès le départ, sans être fixés. */
  prebuilt: readonly string[];
  /** Taille de chaque objet avant d'être posé. */
  itemSizes: Readonly<Partial<Record<ItemId, Vec3>>>;
}

export const girderSlotId = (span: number, side: -1 | 1): string => `girder-${span}-${side === -1 ? 'fond' : 'devant'}`;
export const trussSlotId = (span: number, side: -1 | 1): string => `truss-${span}-${side === -1 ? 'fond' : 'devant'}`;

const SIDES = [-1, 1] as const;
const DECK_THICKNESS = 0.12;
const DECK_WIDTH = 4.4;
const GIRDER_SECTION = 0.45;
const TRUSS_HEIGHT = 1.1;
const PYLON_SIZE: Vec3 = { x: 0.6, y: 6.5, z: 0.6 };

/** Découpage du plancher : largeur relative et objet attendu pour chaque section d'une travée. */
const DECK_LAYOUTS: Record<BlueprintId, ReadonlyArray<ReadonlyArray<readonly [share: number, item: ItemId]>>> = {
  steel: [Array.from({ length: 4 }, () => [1, 'woodDeck'] as const)],
  suspended: [Array.from({ length: 4 }, () => [1, 'metalDeck'] as const)],
  logs: [Array.from({ length: 4 }, () => [1, 'sawnDeck'] as const)],
  scrap: [
    [[1, 'couch'], [2, 'bed'], [1, 'cabinet']],
    [[1, 'dumpster'], [1, 'couch'], [2, 'pallet']],
    [[2, 'bed'], [1, 'cabinet'], [1, 'dumpster']],
  ],
  stone: [Array.from({ length: 4 }, () => [1, 'slab'] as const)],
  draw: [Array.from({ length: 4 }, () => [1, 'oakDeck'] as const)],
  prefab: [Array.from({ length: 3 }, () => [1, 'concreteDeck'] as const)],
};

function createSpanSlots(blueprint: Blueprint, pierXs: readonly number[], span: number, left: number, right: number): SlotDef[] {
  const length = right - left;
  const cx = (left + right) / 2;
  const isShotByCannon = blueprint.materials.girder === 'cable';
  // Tirée ou grutée : aucune main humaine ne la pose.
  const isRemote = isShotByCannon || blueprint.materials.girder === 'container';
  const requiresPiers = blueprint.isSunken
    ? [span - 1, span].filter((pier) => pier >= 0 && pier < pierXs.length)
    : [];
  const girders = SIDES.map((side): SlotDef => {
    const center = { x: cx, y: -DECK_THICKNESS - GIRDER_SECTION / 2, z: side * GIRDER_Z };
    return {
      id: girderSlotId(span, side),
      kind: 'girder',
      item: blueprint.materials.girder,
      span,
      side,
      center,
      size: { x: length - 0.06, y: GIRDER_SECTION, z: GIRDER_SECTION },
      reachPoints: isRemote ? [] : [left, right].map((x) => ({ ...center, x })),
      requires: [
        ...(isShotByCannon ? ['pylon-fond', 'pylon-devant'] : []),
        ...(isRemote && span > 0 ? [girderSlotId(span - 1, side)] : []),
      ],
      requiresPiers,
    };
  });
  const layouts = DECK_LAYOUTS[blueprint.id];
  const layout = layouts[span % layouts.length] ?? [];
  const total = layout.reduce((sum, [share]) => sum + share, 0);
  let edge = left;
  const decks = layout.map(([share, item], i): SlotDef => {
    const width = (length * share) / total;
    const center = { x: edge + width / 2, y: -DECK_THICKNESS / 2, z: 0 };
    edge += width;
    return {
      id: `plank-${span}-${i}`,
      kind: 'plank',
      item,
      span,
      side: 0,
      center,
      size: { x: width - 0.05, y: DECK_THICKNESS, z: DECK_WIDTH },
      reachPoints: [center],
      requires: SIDES.map((side) => girderSlotId(span, side)),
      requiresPiers: [],
    };
  });
  const trusses = SIDES.map((side): SlotDef => {
    const center = { x: cx, y: TRUSS_HEIGHT / 2, z: side * (DECK_WIDTH / 2 + 0.05) };
    return {
      id: trussSlotId(span, side),
      kind: 'truss',
      item: blueprint.materials.truss,
      span,
      side,
      center,
      size: { x: length - 0.3, y: TRUSS_HEIGHT, z: 0.16 },
      reachPoints: [-0.4, 0, 0.4].map((t) => ({ ...center, x: cx + t * length })),
      requires: [girderSlotId(span, side)],
      requiresPiers: [],
    };
  });
  return [...girders, ...decks, ...trusses];
}

function createPylonSlots(): SlotDef[] {
  return SIDES.map((side): SlotDef => {
    const center = { x: GORGE.leftX - 0.9, y: PYLON_SIZE.y / 2, z: side * 2.85 };
    return {
      id: side === -1 ? 'pylon-fond' : 'pylon-devant',
      kind: 'pylon',
      item: 'pylon',
      span: -1,
      side,
      center,
      size: PYLON_SIZE,
      reachPoints: [center],
      requires: [],
      requiresPiers: [],
    };
  });
}

/** Ce qui change l'organisation du chantier d'un pont à l'autre. */
interface SiteLayout {
  piles: PileDef[];
  stations: StationDef[];
  trees: Level['trees'];
  scatter: Level['scatter'];
}

const at = (x: number, z: number): Vec3 => ({ x, y: 0, z });

function createSite(blueprint: Blueprint, isLong: boolean, girderLength: number, trussLength: number): SiteLayout {
  const beamPile = (item: ItemId, x: number, z: number): PileDef => ({
    item,
    position: at(x, z),
    size: { x: girderLength, y: 0.9, z: 1.7 },
    stock: null,
  });
  const deckPile = (item: ItemId, x: number, z: number, stock: number | null = null): PileDef => ({
    item,
    position: at(x, z),
    size: { x: 2, y: 0.8, z: DECK_WIDTH },
    stock,
  });
  const railPile = (item: ItemId, x: number, z: number): PileDef => ({
    item,
    position: at(x, z),
    size: { x: trussLength, y: 1.2, z: 1.2 },
    stock: null,
  });
  switch (blueprint.id) {
    case 'steel':
      return {
        piles: [beamPile('steelGirder', -21, -7), deckPile('woodDeck', -16, 7), railPile('steelTruss', -22, 9.4)],
        stations: [],
        trees: [],
        scatter: [],
      };
    case 'suspended':
      return {
        piles: [
          { item: 'pylon', position: at(-24, -9), size: { x: PYLON_SIZE.y, y: 1, z: 1.6 }, stock: null },
          { item: 'cableReel', position: at(-25, 6), size: { x: 3.2, y: 1.2, z: 1.6 }, stock: null },
          deckPile('metalDeck', -17, 7.5),
          railPile('stay', -23, 10.5),
        ],
        stations: [{ id: 'cannon', kind: 'cannon', position: at(-15, -6), size: { x: 2.2, y: 1.2, z: 1.3 } }],
        trees: [],
        scatter: [],
      };
    case 'logs':
      return {
        piles: [deckPile('sawnDeck', -16, 7, 4), railPile('logRail', -23, 5)],
        stations: [{ id: 'saw', kind: 'saw', position: at(-15.6, -5.2), size: { x: 2.4, y: 1, z: 1.4 } }],
        trees: [
          { x: -17, z: -8.5 },
          { x: -20.5, z: -11 },
          { x: -23.5, z: -7 },
          { x: -26.5, z: -10.5 },
          { x: -29.5, z: -7.5 },
          { x: -20, z: 10.8 },
          { x: -23.5, z: 8.4 },
          { x: -26.5, z: 11 },
          { x: -29.5, z: 8 },
          ...(isLong ? [{ x: -14.5, z: -11 }, { x: -32, z: -10.5 }, { x: -32, z: 11 }, { x: -14.5, z: 11.5 }] : []),
        ],
        scatter: [],
      };
    case 'scrap':
      return {
        piles: [beamPile('steelGirder', -20, -11.4), railPile('scrapRail', -20, 11.4)],
        stations: [],
        trees: [],
        scatter: [
          { x: -16, z: -6 },
          { x: -22, z: -6 },
          { x: -28, z: -6 },
          { x: -30, z: -11 },
          { x: -16, z: 6 },
          { x: -22, z: 6 },
          { x: -28, z: 6 },
          { x: -30, z: 11 },
          { x: -25, z: -9.5 },
          ...(isLong ? [{ x: -16, z: 11.5 }, { x: -14.5, z: -11 }, { x: -25, z: 11.5 }, { x: -26, z: -11 }] : []),
        ],
      };
    case 'stone':
      return {
        piles: [beamPile('stoneArch', -22, -7), deckPile('slab', -17, 8.4), railPile('parapet', -24, 9.4)],
        stations: [
          ...SIDES.map((side, i): StationDef => ({
            id: `winch-${i}`,
            kind: 'winch',
            position: at(-13.6, side * 4.2),
            size: { x: 0.9, y: 1, z: 0.9 },
          })),
          { id: 'mixer', kind: 'mixer', position: at(-15.5, -8.5), size: { x: 1.6, y: 1.6, z: 1.6 } },
        ],
        trees: [],
        scatter: [],
      };
    case 'draw':
      return {
        piles: [beamPile('oakBeam', -21, -7), deckPile('oakDeck', -17, 7.4), railPile('chainRail', -23, 9.6)],
        stations: SIDES.map((side, i): StationDef => ({
          id: `capstan-${i}`,
          kind: 'capstan',
          position: at(-14.2, side * 4.3),
          size: { x: 0.9, y: 1.1, z: 0.9 },
        })),
        trees: [],
        scatter: [],
      };
    case 'prefab':
      return {
        piles: [deckPile('concreteDeck', -17.4, 7.6), railPile('guardRail', -23.5, 9.6)],
        stations: [
          { id: 'crane', kind: 'crane', position: at(-17, -4.9), size: { x: 1.1, y: 1.3, z: 0.9 } },
          { id: 'hook', kind: 'hook', position: at(-25, -7.6), size: { x: girderLength, y: 1, z: 1.8 } },
          { id: 'mast', kind: 'mast', position: at(-17.5, -9.4), size: { x: 1.6, y: 9, z: 1.6 } },
        ],
        trees: [],
        scatter: [],
      };
  }
}

/** Bouée de sauvetage, présente sur tous les chantiers. */
const BUOY: StationDef = { id: 'buoy', kind: 'buoy', position: { x: -13.1, y: 0, z: 7.9 }, size: { x: 0.35, y: 1.5, z: 0.8 } };

/** Téléphone de chantier, au bord de la route, loin de tout ce qui est utile. */
const PHONE_BOOTH: StationDef = { id: 'phone', kind: 'phone', position: { x: -31.2, y: 0, z: 4.7 }, size: { x: 0.5, y: 1.9, z: 0.5 } };

/** Écarte de la route ce qui en est déjà loin, pour occuper un chantier plus large. */
function spread<T extends { z: number }>(point: T, halfDepth: number): T {
  const extra = halfDepth - BRIDGE_SIZES.medium.halfDepth;
  const share = Math.min(1, Math.max(0, (Math.abs(point.z) - 5) / 7));
  return { ...point, z: point.z + Math.sign(point.z) * extra * share };
}

function spreadSite(site: SiteLayout, halfDepth: number): SiteLayout {
  const move = <T extends { position: Vec3 }>(item: T): T => ({ ...item, position: spread(item.position, halfDepth) });
  return {
    piles: site.piles.map(move),
    stations: [...[...site.stations, BUOY].map(move), PHONE_BOOTH],
    trees: site.trees.map((tree) => spread(tree, halfDepth)),
    scatter: site.scatter.map((spot) => spread(spot, halfDepth)),
  };
}

function createLevel(blueprint: Blueprint, size: BridgeSize): Level {
  const { spans, halfDepth } = BRIDGE_SIZES[size];
  const left = GORGE.leftX;
  const right = left + spans * SPAN_PITCH;
  const gorge = { left, right, center: (left + right) / 2, halfWidth: (right - left) / 2 };
  const area = { left: left - LEFT_BANK, right: right + RIGHT_BANK, halfDepth };
  const pierXs = Array.from({ length: spans - 1 }, (_, i) => left + (i + 1) * SPAN_PITCH);
  const edges = [left, ...pierXs, right];
  const margin = blueprint.hasPiers ? PIER_WIDTH / 2 : 0;
  const bounds = edges.slice(0, -1).map((edge, i) => ({
    left: edge + (i === 0 ? 0 : margin),
    right: (edges[i + 1] ?? 0) - (i === edges.length - 2 ? 0 : margin),
  }));
  const slots = [
    ...(blueprint.materials.girder === 'cable' ? createPylonSlots() : []),
    ...bounds.flatMap(({ left, right }, span) => createSpanSlots(blueprint, pierXs, span, left, right)),
  ];
  const spanLengths = bounds.map(({ left, right }) => right - left);
  const meanLength = spanLengths.reduce((sum, length) => sum + length, 0) / spanLengths.length;
  const joints = slots
    .filter((slot) => slot.kind === 'girder')
    .flatMap((slot) =>
      SIDES.map((end): JointDef => ({
        id: `${slot.id}:${end === -1 ? 'gauche' : 'droite'}`,
        girderId: slot.id,
        span: slot.span,
        end,
        side: slot.side === -1 ? -1 : 1,
        position: { x: slot.center.x + (end * slot.size.x) / 2, y: slot.center.y, z: slot.center.z },
      })),
    );
  const girderLength = meanLength - 0.06;
  const trussLength = meanLength - 0.3;
  const itemSizes: Partial<Record<ItemId, Vec3>> = {
    // Un pylône se transporte couché ; il se redresse une fois posé.
    pylon: { x: PYLON_SIZE.y, y: PYLON_SIZE.x, z: PYLON_SIZE.z },
    cableReel: { x: 0.8, y: 1, z: 1 },
    bucket: { x: 0.5, y: 0.5, z: 0.5 },
    log: { x: girderLength, y: GIRDER_SECTION, z: GIRDER_SECTION },
  };
  for (const slot of slots) {
    if (slot.kind === 'girder') itemSizes[slot.item] = { ...slot.size, x: girderLength };
    if (slot.kind === 'truss') itemSizes[slot.item] = { ...slot.size, x: trussLength };
    if (slot.kind === 'plank') {
      // Le mobilier garde du volume tant qu'il n'est pas encastré dans le pont.
      itemSizes[slot.item] = blueprint.id === 'scrap' ? { ...slot.size, y: 0.7 } : slot.size;
    }
  }
  return {
    blueprint,
    size,
    gorge,
    area,
    pierXs,
    finishX: right + 5,
    startX: area.left - 48,
    liftSpan: blueprint.isDrawbridge ? Math.floor(spans / 2) : null,
    decor: createDecor(gorge),
    spanLengths,
    slots,
    joints,
    ...spreadSite(createSite(blueprint, size === 'long', girderLength, trussLength), halfDepth),
    prebuilt: blueprint.id === 'scrap' ? slots.filter((slot) => slot.kind === 'girder').map((slot) => slot.id) : [],
    itemSizes,
  };
}

const levels = new Map<string, Level>();

export function getLevel(id: BlueprintId, size: BridgeSize = 'medium'): Level {
  const key = `${id}:${size}`;
  const known = levels.get(key);
  if (known) return known;
  const blueprint = BLUEPRINTS.find((item) => item.id === id);
  if (!blueprint) throw new Error(`Plan inconnu : ${id}`);
  const level = createLevel(blueprint, size);
  levels.set(key, level);
  return level;
}

const FENCE_THICKNESS = 20;
const FENCE_HEIGHT = 40;
/** Route visible derrière les clôtures, sur laquelle le convoi arrive et repart. */
const ROAD_BEYOND = 90;

/** Berges, fond du ravin, et clôtures de la zone. */
export function getStaticBoxes({ gorge, area }: Level): StaticBox[] {
  const box = (fromX: number, toX: number, fromY: number, toY: number, fromZ: number, toZ: number): StaticBox => ({
    center: { x: (fromX + toX) / 2, y: (fromY + toY) / 2, z: (fromZ + toZ) / 2 },
    size: { x: toX - fromX, y: toY - fromY, z: toZ - fromZ },
  });
  const fence = (fromX: number, toX: number, fromZ: number, toZ: number): StaticBox => ({
    ...box(fromX, toX, 0, FENCE_HEIGHT, fromZ, toZ),
    isFence: true,
  });
  const outer = area.halfDepth + FENCE_THICKNESS;
  const banks = [
    [area.left - ROAD_BEYOND, gorge.left],
    [gorge.right, area.right + ROAD_BEYOND],
  ] as const;
  return [
    box(area.left - ROAD_BEYOND, area.right + ROAD_BEYOND, GORGE.floorY - 1, GORGE.floorY, -100, 100),
    ...banks.flatMap(([from, to]) => [
      box(from, to, GORGE.floorY, 0, -outer, outer),
      fence(from, to, -outer, -area.halfDepth),
      fence(from, to, area.halfDepth, outer),
    ]),
    fence(area.left - FENCE_THICKNESS, area.left, -outer, outer),
    fence(area.right, area.right + FENCE_THICKNESS, -outer, outer),
  ];
}

/** Écart du ravin par rapport à son axe : droit sous le pont, il serpente ensuite. Le bateau suit la même courbe. */
export function gorgeBend(z: number): number {
  const beyond = Math.max(0, Math.abs(z) - 18);
  return Math.sin(beyond * 0.06) * Math.min(beyond * 0.4, 14) * Math.sign(z);
}

/** Au camp pendant la préparation, au pied du pont ensuite. */
export const SPAWNS = { lobby: { x: -45, y: 0.9, z: -1.8 }, site: { x: -19, y: 0.9, z: -1.8 } } as const;

export const distance2d = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** Libellé lisible d'une attache, pour l'interface et le compte rendu. */
export function describeJoint(joint: JointDef): string {
  return `travée ${joint.span + 1}, ${joint.end === -1 ? 'à gauche' : 'à droite'}, ${joint.side === -1 ? 'au fond' : 'devant'}`;
}
