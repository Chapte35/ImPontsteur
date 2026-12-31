import RAPIER from '@dimforge/rapier3d-compat';
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { BLUEPRINTS, PHYSICS, VEHICLES, getLevel } from '@pont/shared';
import type { BlueprintId, BridgeSize } from '@pont/shared';
import { Bridge } from '../src/bridge';
import type { JointState } from '../src/bridge';
import { Piers, buildTerrain } from '../src/scenery';
import { Vehicle } from '../src/vehicle';

before(() => RAPIER.init());

/** Pont complet, un défaut sur un boulon : le véhicule du jour passe-t-il ? */
function crosses(plan: BlueprintId, size: BridgeSize, day: number, jointIndex: number, hasTrusses: boolean, spoil: (joint: JointState) => void): boolean {
  const world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
  const level = getLevel(plan, size);
  buildTerrain(world, level);
  const piers = new Piers(world, level);
  while (piers.pending !== null) {
    piers.crank(true);
    world.step();
  }
  const bridge = new Bridge(world, level);
  for (const slot of level.slots) {
    if (bridge.filledSlots.includes(slot.id)) continue;
    if (slot.kind !== 'truss' || hasTrusses) bridge.place(bridge.createPiece(slot.item, slot.center), slot);
  }
  for (const joint of [...bridge.joints.values()]) bridge.bolt(joint);
  const target = bridge.joints.get(level.joints[jointIndex]?.id ?? '');
  assert.ok(target);
  spoil(target);
  const spec = VEHICLES.find((item) => item.day === day);
  assert.ok(spec);
  const vehicle = new Vehicle(world, spec, level.finishX, -32);
  for (let i = 0; i < 40 * PHYSICS.tickRate; i++) {
    vehicle.drive();
    world.step();
    bridge.shatterOnImpact();
    const isBroken = bridge.detonate(vehicle.body).length > 0 || bridge.applyLoad(vehicle.body).broken.length > 0;
    if (isBroken) vehicle.stall();
    const outcome = vehicle.outcome();
    if (outcome) return outcome === 'crossed';
  }
  return false;
}

const nothing = (): void => undefined;
const shoddy = (joint: JointState): void => void (joint.shoddy = true);
const rusty = (joint: JointState): void => void (joint.rustLevel = 1);
const veryRusty = (joint: JointState): void => void (joint.rustLevel = 2);
const bombed = (joint: JointState): void => void (joint.bomb = true);

const CASES: Array<[string, number, boolean, (joint: JointState) => void, boolean]> = [
  ['jour 1, pont sain sans renfort', 1, false, nothing, true],
  ['jour 1, boulon foireux', 1, false, shoddy, true],
  ['jour 2, pont sain sans renfort', 2, false, nothing, true],
  ['jour 2, boulon foireux sans renfort', 2, false, shoddy, false],
  ['jour 2, boulon foireux avec renforts', 2, true, shoddy, true],
  ['jour 3, sans renfort', 3, false, nothing, false],
  ['jour 3, pont sain renforcé', 3, true, nothing, true],
  ['jour 3, un boulon rouillé', 3, true, rusty, true],
  ['jour 3, un boulon très rouillé', 3, true, veryRusty, false],
  ['jour 3, un boulon foireux', 3, true, shoddy, false],
  ['jour 1, bombe', 1, true, bombed, false],
];

/** Les travées sont les mêmes à toutes les longueurs : un pont à piles et un sans suffisent hors taille moyenne. */
const PLANS: Array<{ id: BlueprintId; size: BridgeSize }> = [
  ...BLUEPRINTS.map(({ id }) => ({ id, size: 'medium' as const })),
  ...(['steel', 'suspended'] as const).flatMap((id) => (['short', 'long'] as const).map((size) => ({ id, size }))),
];

for (const { id, size } of PLANS) {
  for (const [name, day, hasTrusses, spoil, expected] of CASES) {
    test(`${id} ${size}, ${name} : ${expected ? 'ça passe' : 'plouf'}`, () => {
      const { joints } = getLevel(id, size);
      const results = joints.map((_, index) => crosses(id, size, day, index, hasTrusses, spoil));
      assert.deepEqual(results, joints.map(() => expected));
    });
  }
}
