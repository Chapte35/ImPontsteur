import { CARRY, FIXINGS, ITEMS, JOB_POWERS, MATCH, SABOTAGES, STATION_REACH, WORK, distance2d } from '@pont/shared';
import type { PileDef, SlotDef, StationDef, StationKind, Vec3 } from '@pont/shared';
import type { Bridge, JointState } from './bridge';
import type { Person } from './person';
import type { Piece } from './piece';
import type { Yard } from './yard';

export type UseTarget =
  | { type: 'place'; slot: SlotDef }
  | { type: 'cannon'; id: string }
  | { type: 'saw'; id: string }
  | { type: 'mixer'; id: string }
  | { type: 'machine'; station: StationDef }
  | { type: 'crane'; station: StationDef }
  | { type: 'phone'; station: StationDef }
  | { type: 'rescue'; id: string; swimmer: Person }
  | { type: 'chop'; index: number }
  | { type: 'help'; carrier: Person }
  | { type: 'pickup'; piece: Piece }
  | { type: 'pile'; pile: PileDef }
  | { type: 'bolt'; joint: JointState }
  | { type: 'seized'; joint: JointState }
  | { type: 'replaceBolt'; joint: JointState };

export interface Targets {
  use: UseTarget | null;
  inspect: JointState | null;
  sabotage: JointState | null;
  /** Pourquoi rien n'est possible, quand ça mérite une explication. */
  hint: string | null;
}

export interface Surroundings {
  people: readonly Person[];
  bridge: Bridge;
  yard: Yard;
  day: number;
  /** Il reste une pile à remonter. */
  hasSunkenPier: boolean;
  plansHidden: boolean;
  isPhoneRinging: boolean;
  /** Occupée, la grue n'a plus besoin de grutier, mais de quelqu'un à l'élingue. */
  crane: { operator: Person | null } | null;
}

export const NO_TARGETS: Targets = { use: null, inspect: null, sabotage: null, hint: null };

/** Élément le plus proche dans la limite donnée, ou null. */
export function nearest<T>(items: Iterable<T>, distance: (item: T) => number, limit: number): T | null {
  let best: T | null = null;
  let bestDistance = limit;
  for (const item of items) {
    const value = distance(item);
    if (value <= bestDistance) {
      best = item;
      bestDistance = value;
    }
  }
  return best;
}

/** Distance horizontale au bord d'une boîte. */
function distanceToBox(position: Vec3, { position: center, size }: { position: Vec3; size: Vec3 }): number {
  const dx = Math.max(0, Math.abs(position.x - center.x) - size.x / 2);
  const dz = Math.max(0, Math.abs(position.z - center.z) - size.z / 2);
  return Math.hypot(dx, dz);
}

/** Distance à l'axe d'une pièce : un tronc s'attrape aussi bien par le bout que par le milieu. */
function distanceToPiece(position: Vec3, { body, size }: Piece): number {
  const { x, z } = body.translation();
  const q = body.rotation();
  const isLongInX = size.x >= size.z;
  const axis = isLongInX
    ? { x: 1 - 2 * (q.y * q.y + q.z * q.z), z: 2 * (q.x * q.z - q.w * q.y) }
    : { x: 2 * (q.x * q.z + q.w * q.y), z: 1 - 2 * (q.x * q.x + q.y * q.y) };
  const half = Math.max(size.x, size.z) / 2;
  const along = Math.max(-half, Math.min(half, (position.x - x) * axis.x + (position.z - z) * axis.z));
  return Math.hypot(position.x - x - axis.x * along, position.z - z - axis.z * along);
}

type ClosestJoint = (filter: (joint: JointState) => boolean) => JointState | null;

const jointFinder =
  (position: Vec3, bridge: Bridge): ClosestJoint =>
  (filter) =>
    nearest(
      [...bridge.joints.values()].filter((joint) => Math.abs(position.y - joint.def.position.y) < 2.2 && filter(joint)),
      (joint) => distance2d(position, joint.def.position),
      WORK.reach,
    );

const needsFixing = (joint: JointState): boolean => joint.look === 'loose' || joint.look === 'seized';

const fixTarget = (joint: JointState): UseTarget => ({ type: joint.look === 'seized' ? 'seized' : 'bolt', joint });

export const stationNear = (position: Vec3, bridge: Bridge, kind: StationKind): StationDef | null =>
  nearest(
    bridge.level.stations.filter((station) => station.kind === kind),
    (station) => distanceToBox(position, station),
    STATION_REACH,
  );

/** Boulon serré le plus proche, pour les pouvoirs de métier. */
export const nearestBolted = (person: Person, bridge: Bridge): JointState | null =>
  jointFinder(person.position, bridge)((joint) => joint.look === 'bolted');

/** Ce que cette personne peut faire, ici et maintenant. Seule source de vérité des actions et des invites. */
export function findTargets(person: Person, surroundings: Surroundings): Targets {
  const { bridge } = surroundings;
  if (person.info.suspended || person.isAnchored || person.stance !== null || person.seat !== null || person.stunSeconds > 0 || person.swimSeconds > 0) return NO_TARGETS;
  const closest = jointFinder(person.position, bridge);
  if (person.piece) {
    // En pleine chute, c'est trop tard pour poser quoi que ce soit.
    return person.position.y < 0 ? NO_TARGETS : findCarryingTargets(person, person.piece, surroundings, closest);
  }
  const tool = SABOTAGES.find((item) => item.id === person.tool);
  const canSabotage = person.isImpostor && tool?.mode === 'joint' && person.money >= tool.cost;
  const isVulnerable = (joint: JointState): boolean =>
    (joint.look === 'bolted' && !joint.isLocked) || (joint.look === 'loose' && tool?.id !== 'loosen');
  const { use, hint } = findHandsFreeUse(person, surroundings, closest);
  return {
    use,
    hint,
    inspect: person.inspectionsLeft > 0 ? closest((joint) => joint.look === 'bolted') : null,
    sabotage: canSabotage ? closest(isVulnerable) : null,
  };
}

function findCarryingTargets(
  person: Person,
  piece: Piece,
  { bridge, yard, people, plansHidden }: Surroundings,
  closest: ClosestJoint,
): Targets {
  const { position, info } = person;
  if (piece.kind === 'bucket') {
    const joint = closest((item) => needsFixing(item)) ?? closest((item) => item.look === 'bolted' && item.knownBy.has(info.id));
    if (joint) return { ...NO_TARGETS, use: needsFixing(joint) ? fixTarget(joint) : { type: 'replaceBolt', joint } };
    return { ...NO_TARGETS, hint: `Mortier pour ${piece.doses} joint${piece.doses > 1 ? 's' : ''}` };
  }
  if (piece.item === 'log') {
    const saw = stationNear(position, bridge, 'saw');
    if (saw) {
      return yard.isSawing ? { ...NO_TARGETS, hint: 'La scie est occupée' } : { ...NO_TARGETS, use: { type: 'saw', id: saw.id } };
    }
  }

  const isGuided =
    !plansHidden ||
    people.some(
      (other) =>
        other.info.job === 'foreman' && !other.info.suspended && distance2d(other.position, position) < JOB_POWERS.foremanRadius,
    );
  if (!isGuided) return { ...NO_TARGETS, hint: 'Sans plans, on ne pose rien loin d’un chef de chantier' };

  if (piece.kind === 'reel') {
    const cannon = stationNear(position, bridge, 'cannon');
    if (!cannon) return { ...NO_TARGETS, hint: 'À charger dans le canon' };
    return yard.nextCable
      ? { ...NO_TARGETS, use: { type: 'cannon', id: cannon.id } }
      : { ...NO_TARGETS, hint: 'Il faut d’abord dresser les pylônes' };
  }
  const slot = nearest(
    bridge.level.slots.filter((item) => item.item === piece.item && bridge.isAvailable(item)),
    (item) => Math.min(...item.reachPoints.map((point) => distance2d(position, point))),
    CARRY.placeReach,
  );
  if (slot) return { ...NO_TARGETS, use: { type: 'place', slot } };
  // L'œil de l'inspecteur : lui seul le voit avant d'avoir fait le trajet.
  const isSpotted = piece.isShort && info.job === 'inspector';
  return isSpotted ? { ...NO_TARGETS, hint: 'Cette pièce est trop courte !' } : NO_TARGETS;
}

function findHandsFreeUse(
  person: Person,
  { people, bridge, yard, day, hasSunkenPier, isPhoneRinging, crane }: Surroundings,
  closest: ClosestJoint,
): Pick<Targets, 'use' | 'hint'> {
  const { position } = person;
  const found = (use: UseTarget): Pick<Targets, 'use' | 'hint'> => ({ use, hint: null });
  const needsBucket = bridge.level.blueprint.fixing === 'mortar';

  // Un collègue à l'eau passe avant tout le reste. En théorie.
  const [swimmer] = people.filter((other) => other.swimSeconds > 0).sort((a, b) => b.swimSeconds - a.swimSeconds);
  const buoy = swimmer ? stationNear(position, bridge, 'buoy') : null;
  if (swimmer && buoy) return found({ type: 'rescue', id: buoy.id, swimmer });

  const booth = isPhoneRinging ? stationNear(position, bridge, 'phone') : null;
  if (booth) return found({ type: 'phone', station: booth });

  const loose = closest(needsFixing);
  if (loose && !needsBucket) return found(fixTarget(loose));

  const winch = hasSunkenPier ? stationNear(position, bridge, 'winch') : null;
  if (winch) return found({ type: 'machine', station: winch });
  // Un humain peut toujours déloger un bot : personne ne vient jouer pour regarder une IA s'amuser.
  const isFree = crane !== null && (crane.operator === null || (crane.operator.info.bot && !person.info.bot));
  const console = isFree ? stationNear(position, bridge, 'crane') : null;
  if (console) return found({ type: 'crane', station: console });
  const sling = crane?.operator ? stationNear(position, bridge, 'hook') : null;
  if (sling) return found({ type: 'machine', station: sling });

  const soloCarriers = people.filter(
    (other) => other !== person && other.piece && !other.partner && ITEMS[other.piece.item].canShare,
  );
  const carrier = nearest(soloCarriers, (other) => distance2d(position, other.position), CARRY.pickupReach + 1.5);
  if (carrier) return found({ type: 'help', carrier });

  const loosePieces = [...bridge.pieces].filter((piece) => piece.mode === 'loose' && !piece.isFragment && piece.item !== 'container');
  const piece = nearest(
    loosePieces.filter((item) => Math.abs(item.body.translation().y - position.y) < 1.8),
    (item) => distanceToPiece(position, item),
    CARRY.pickupReach,
  );
  if (piece) return found({ type: 'pickup', piece });

  const mixer = stationNear(position, bridge, 'mixer');
  if (mixer) return found({ type: 'mixer', id: mixer.id });

  const tree = nearest(
    yard.trees.flatMap((item, index) => (item.body ? [{ index, position: item.position }] : [])),
    (item) => distance2d(position, item.position),
    STATION_REACH + 0.4,
  );
  if (tree) return found({ type: 'chop', index: tree.index });

  const pile = nearest(
    bridge.level.piles.filter((item) => ITEMS[item.item].kind !== 'truss' || day >= MATCH.trussDay),
    (item) => distanceToBox(position, item),
    CARRY.pickupReach - 0.6,
  );
  if (pile) return yard.isInStock(pile.item) ? found({ type: 'pile', pile }) : { use: null, hint: 'Plus de planches : il faut scier un tronc' };

  const defective = closest((joint) => joint.look === 'bolted' && joint.knownBy.has(person.info.id));
  if (defective && !needsBucket) return found({ type: 'replaceBolt', joint: defective });
  return { use: null, hint: needsBucket && (loose || defective) ? 'Il faut un seau de mortier' : null };
}

const MACHINE_PROMPTS: Partial<Record<StationKind, string>> = {
  winch: 'tourner le treuil (à deux, maintenir)',
  hook: 'calmer le balancement (maintenir)',
  capstan: 'tenir le pont levé (à deux, maintenir)',
};

export const describeMachine = (kind: StationKind): string => MACHINE_PROMPTS[kind] ?? 'actionner (maintenir)';

/** Texte de l'invite pour la touche « utiliser ». */
export function describeUse(target: UseTarget, { level }: Bridge): string {
  const fixing = FIXINGS[level.blueprint.fixing];
  switch (target.type) {
    case 'place':
      return `poser : ${ITEMS[target.slot.item].label}`;
    case 'cannon':
      return 'charger et FEU !';
    case 'saw':
      return 'scier le tronc';
    case 'mixer':
      return 'remplir un seau';
    case 'machine':
      return describeMachine(target.station.kind);
    case 'crane':
      return 'prendre les commandes de la grue';
    case 'phone':
      return 'DÉCROCHER';
    case 'rescue':
      return `lancer la bouée à ${target.swimmer.info.name} (maintenir)`;
    case 'chop':
      return 'abattre l’arbre (maintenir)';
    case 'help':
      return 'aider à porter';
    case 'pickup':
      return `ramasser : ${ITEMS[target.piece.item].label}`;
    case 'pile':
      return `prendre : ${ITEMS[target.pile.item].label}`;
    case 'bolt':
      return `${fixing.verb} (maintenir)`;
    case 'seized':
      return `${fixing.name} ${fixing.seized} : à deux (maintenir)`;
    case 'replaceBolt':
      return `refaire ce ${fixing.name} (maintenir)`;
  }
}

/** Identifiant de la cible, pour la surligner. */
export function targetIdOf(target: UseTarget | null): string | null {
  switch (target?.type) {
    case 'place':
      return target.slot.id;
    case 'bolt':
    case 'seized':
    case 'replaceBolt':
      return target.joint.def.id;
    case 'cannon':
    case 'saw':
    case 'mixer':
    case 'rescue':
      return target.id;
    case 'machine':
    case 'crane':
    case 'phone':
      return target.station.id;
    case 'chop':
      return `tree-${target.index}`;
    default:
      return null;
  }
}
