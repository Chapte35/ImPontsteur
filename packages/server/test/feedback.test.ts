import RAPIER from '@dimforge/rapier3d-compat';
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { IDLE_INTENT, LITTER, PHYSICS, VEHICLES, getLevel } from '@pont/shared';
import type { FxKind, PlayerIntent, SizeChoice } from '@pont/shared';
import { Bridge } from '../src/bridge';
import { sweepRoad } from '../src/convoy-path';
import { Game } from '../src/game';
import { Piers, buildDecor, buildTerrain } from '../src/scenery';
import { Vehicle } from '../src/vehicle';

before(() => Game.load());

const nothing = (): void => undefined;

function createGame(players: string[], size: SizeChoice = 'medium'): { game: Game; effects: FxKind[] } {
  const effects: FxKind[] = [];
  const game = new Game(
    { stateChanged: nothing, entitiesChanged: nothing, privateChanged: nothing, fx: (kind) => effects.push(kind), announce: nothing, notice: nothing },
    () => 0.5,
    'steel',
    size,
  );
  for (const name of players) game.addPlayer(name, name);
  return { game, effects };
}

const run = (game: Game, seconds: number): void => {
  for (let i = 0; i < seconds * PHYSICS.tickRate; i++) game.step();
};

const press = (game: Game, id: string, intent: Partial<PlayerIntent>): void => {
  game.setIntent(id, { ...IDLE_INTENT, ...intent });
  game.step();
  game.step();
  game.setIntent(id, IDLE_INTENT);
};

const heightOf = (game: Game, id: string): number => game.frame.transforms.find(([entity]) => entity === id)?.[2] ?? 0;

/** Marche tout droit vers un point dégagé. */
function walkTo(game: Game, id: string, x: number, z: number): void {
  for (let i = 0; i < 30 * PHYSICS.tickRate; i++) {
    const found = game.frame.transforms.find(([entity]) => entity === id);
    assert.ok(found);
    const [dx, dz] = [x - found[1], z - found[3]];
    const distance = Math.hypot(dx, dz);
    if (distance < 0.4) break;
    game.setIntent(id, { ...IDLE_INTENT, moveX: dx / Math.max(1, distance), moveZ: dz / Math.max(1, distance) });
    game.step();
  }
  game.setIntent(id, IDLE_INTENT);
  game.step();
}

test('fêter marche dès le salon', () => {
  const { game, effects } = createGame(['ana']);
  run(game, 0.5);
  press(game, 'ana', { emote: true });
  assert.equal(game.frame.poses.ana, 'cheer');
  assert.deepEqual(effects, ['party']);
});

test('on saute avec une poutre sur l’épaule', () => {
  const { game } = createGame(['ana']);
  game.toggleReady('ana');
  walkTo(game, 'ana', -21, -5.2);
  press(game, 'ana', { use: true });
  assert.equal(game.frame.poses.ana, 'carry');
  const ground = heightOf(game, 'ana');
  press(game, 'ana', { jump: true });
  let highest = 0;
  for (let i = 0; i < 40; i++) {
    game.step();
    highest = Math.max(highest, heightOf(game, 'ana'));
  }
  assert.ok(highest > ground + 0.7, `${highest - ground} m`);
});

test('une pièce oubliée par terre prévient, puis disparaît', () => {
  const { game, effects } = createGame(['ana']);
  game.toggleReady('ana');
  walkTo(game, 'ana', -21, -5.2);
  press(game, 'ana', { use: true });
  walkTo(game, 'ana', -21, 0);
  press(game, 'ana', { drop: true });
  const pieces = () => game.entityInfos.flatMap((entity) => (entity.kind === 'piece' ? [entity] : []));
  run(game, LITTER.pieceSeconds - LITTER.warningSeconds + 1);
  assert.deepEqual(pieces().map((piece) => piece.isExpiring), [true]);
  run(game, LITTER.warningSeconds);
  assert.equal(pieces().length, 0);
  assert.ok(effects.includes('poof'));
});

test('le pont s’allonge avec l’équipe, sans déplacer ceux qui sont déjà au camp', () => {
  const { game } = createGame(['ana', 'bob'], 'auto');
  assert.equal(game.state.size, 'short');
  walkTo(game, 'ana', -47, 0);
  const at = game.frame.transforms.find(([id]) => id === 'ana');
  game.addBot();
  assert.equal(game.state.size, 'medium');
  const after = game.frame.transforms.find(([id]) => id === 'ana');
  assert.ok(at && after && Math.hypot(at[1] - after[1], at[3] - after[3]) < 0.1);
  for (let i = 0; i < 3; i++) game.addBot();
  assert.equal(game.state.size, 'long');
  assert.equal(getLevel('steel', 'long').spanLengths.length, 4);
});

test('la tête suit le regard, et le corps suit la tête quand elle va trop loin', () => {
  const { game } = createGame(['ana']);
  // Le corps regarde vers +X, soit un lacet de π/2.
  game.setIntent('ana', { ...IDLE_INTENT, look: { yaw: Math.PI / 2 + 0.8, pitch: 0.3 } });
  run(game, 0.5);
  assert.deepEqual(game.frame.looks.ana, [0.8, 0.3]);
  game.setIntent('ana', { ...IDLE_INTENT, look: { yaw: -Math.PI / 2, pitch: 0 } });
  run(game, 1);
  assert.ok(Math.abs(game.frame.looks.ana?.[0] ?? 9) <= 1.21, 'le corps a pivoté');
});

for (const spec of VEHICLES) {
  test(`${spec.name} traverse droit malgré une route encombrée`, () => {
    const world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
    const level = getLevel('steel');
    buildTerrain(world, level);
    new Piers(world, level);
    const bridge = new Bridge(world, level);
    for (const slot of level.slots) bridge.place(bridge.createPiece(slot.item, slot.center), slot);
    for (const joint of [...bridge.joints.values()]) bridge.bolt(joint);
    const decor = buildDecor(world, level);
    // Tout ce qui bouge, en travers de la route.
    decor.forEach(({ body }, i) => body.setTranslation({ x: -28 + i * 1.6, y: 1, z: (i % 3) - 1 }, true));
    const vehicle = new Vehicle(world, spec, level.finishX, -32);
    let outcome = vehicle.outcome();
    for (let i = 0; i < 40 * PHYSICS.tickRate && !outcome; i++) {
      vehicle.drive();
      world.step();
      sweepRoad(vehicle, spec, decor.map((item) => item.body), []);
      outcome = vehicle.outcome();
      assert.ok(Math.abs(vehicle.body.translation().z) < 0.05, 'il dévie');
      assert.ok(Math.abs(vehicle.body.rotation().y) < 0.05, 'il pivote');
    }
    assert.equal(outcome, 'crossed');
  });
}
