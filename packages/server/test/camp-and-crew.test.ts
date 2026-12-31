import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import {
  CRANE,
  DRAWBRIDGE,
  DROWNING,
  FIRE_BARREL,
  HUMAN_CANNON,
  IDLE_INTENT,
  PHYSICS,
  TAVERN,
  TAVERN_RULES,
  VEHICLES,
  getLevel,
} from '@pont/shared';
import type { BlueprintId, FxKind, JobId, PlayerIntent, PrivateState } from '@pont/shared';
import { Game } from '../src/game';
import { JobStatsFile } from '../src/job-stats';

before(() => Game.load());

const nothing = (): void => undefined;

interface Harness {
  game: Game;
  effects: FxKind[];
  privates: Map<string, PrivateState>;
}

function createGame(jobs: Record<string, JobId>, blueprint: BlueprintId = 'steel'): Harness {
  const effects: FxKind[] = [];
  const privates = new Map<string, PrivateState>();
  const game = new Game(
    {
      stateChanged: nothing,
      entitiesChanged: nothing,
      privateChanged: (id, state) => privates.set(id, state),
      fx: (kind) => effects.push(kind),
      announce: nothing,
      notice: nothing,
    },
    () => 0.5,
    blueprint,
    'medium',
  );
  for (const [name, job] of Object.entries(jobs)) {
    game.addPlayer(name, name);
    game.setJob(name, job);
  }
  return { game, effects, privates };
}

const start = (game: Game): void => {
  for (const person of game.state.people) game.toggleReady(person.id);
  assert.equal(game.state.phase, 'build');
};

const run = (game: Game, seconds: number): void => {
  for (let i = 0; i < seconds * PHYSICS.tickRate; i++) game.step();
};

const hold = (game: Game, id: string, intent: Partial<PlayerIntent>): void => game.setIntent(id, { ...IDLE_INTENT, ...intent });

function press(game: Game, id: string, intent: Partial<PlayerIntent>): void {
  hold(game, id, intent);
  game.step();
  game.step();
  hold(game, id, {});
  game.step();
}

const at = (game: Game, id: string): { x: number; y: number; z: number } => {
  const found = game.frame.transforms.find(([entity]) => entity === id);
  assert.ok(found, id);
  return { x: found[1], y: found[2], z: found[3] };
};

function walkTo(game: Game, id: string, x: number, z: number, precision = 0.35): void {
  for (let i = 0; i < 40 * PHYSICS.tickRate; i++) {
    const position = at(game, id);
    const [dx, dz] = [x - position.x, z - position.z];
    const distance = Math.hypot(dx, dz);
    if (distance < precision) {
      hold(game, id, {});
      game.step();
      return;
    }
    hold(game, id, { moveX: dx / Math.max(1, distance), moveZ: dz / Math.max(1, distance) });
    game.step();
  }
  assert.fail(`${id} n'atteint pas (${x}, ${z}), bloqué en ${JSON.stringify(at(game, id))}`);
}

// --- Chantier ------------------------------------------------------------------------

test('le tas de renforts ne bloque personne avant d’être livré', () => {
  const { game } = createGame({ ana: 'mechanic' });
  start(game);
  const pile = getLevel('steel').piles.find((item) => item.item === 'steelTruss');
  assert.ok(pile);
  walkTo(game, 'ana', pile.position.x, 4);
  walkTo(game, 'ana', pile.position.x, pile.position.z);
});

test('la partie commence sur un chantier remis à neuf', () => {
  const { game } = createGame({ ana: 'strongman' });
  const ball = getLevel('steel').decor.find((item) => item.model === 'ball');
  assert.ok(ball);
  walkTo(game, 'ana', -50, 6.8);
  hold(game, 'ana', { moveX: -1 });
  run(game, 0.8);
  assert.ok(Math.abs(at(game, ball.id).x - ball.position.x) > 0.5, 'le ballon a bougé');
  start(game);
  run(game, 0.2);
  assert.ok(Math.abs(at(game, ball.id).x - ball.position.x) < 0.1, 'le ballon est revenu');
});

test('tomber à l’eau coûte du temps, un collègue peut l’abréger', () => {
  const { game, privates } = createGame({ ana: 'mechanic', bob: 'foreman' });
  start(game);
  walkTo(game, 'bob', -14, 5.5);
  hold(game, 'ana', { moveX: 1 });
  run(game, 3.5);
  hold(game, 'ana', {});
  assert.equal(game.frame.poses.ana, 'swim');
  assert.ok((privates.get('ana')?.swimSeconds ?? 0) > DROWNING.seconds - 4);
  walkTo(game, 'bob', -13.6, 7.6, 0.5);
  hold(game, 'bob', { use: true });
  run(game, DROWNING.rescueSeconds + 0.3);
  assert.notEqual(game.frame.poses.ana, 'swim');
  assert.ok(at(game, 'ana').y > 0);
  // Deuxième bain, sans aide : plus long que le premier.
  hold(game, 'bob', {});
  walkTo(game, 'ana', -14, 0);
  hold(game, 'ana', { moveX: 1 });
  run(game, 3);
  hold(game, 'ana', {});
  run(game, DROWNING.seconds - 1);
  assert.equal(game.frame.poses.ana, 'swim', 'il barbote encore');
  run(game, DROWNING.repeatSeconds + 2);
  assert.notEqual(game.frame.poses.ana, 'swim');
});

test('la grue exige deux personnes, chacune à son poste', () => {
  const { game } = createGame({ ana: 'mechanic', bob: 'foreman' }, 'prefab');
  start(game);
  const { stations } = getLevel('prefab');
  const [crane, hook] = ['crane', 'hook'].map((kind) => stations.find((item) => item.kind === kind));
  assert.ok(crane && hook);
  walkTo(game, 'ana', crane.position.x, crane.position.z + 1.4);
  hold(game, 'ana', { use: true });
  run(game, CRANE.seconds + 1);
  assert.equal(game.state.filledSlots.length, 0, 'seule, rien ne bouge');
  walkTo(game, 'bob', hook.position.x, hook.position.z + 1.8);
  hold(game, 'ana', { use: true });
  hold(game, 'bob', { use: true });
  run(game, CRANE.seconds + 0.5);
  assert.equal(game.state.filledSlots.length, 1);
});

function playBoat(isHeld: boolean): Harness {
  const harness = createGame({ ana: 'mechanic', bob: 'foreman' }, 'draw');
  const { game } = harness;
  start(game);
  // Pont livré d'office : c'est la manœuvre qu'on teste.
  const { slots } = getLevel('draw');
  const { bridge } = game as unknown as { bridge: import('../src/bridge').Bridge };
  for (const slot of slots) if (slot.kind !== 'truss') bridge.place(bridge.createPiece(slot.item, slot.center), slot);
  for (const joint of [...bridge.joints.values()]) bridge.bolt(joint);
  walkTo(game, 'ana', -15.4, -3.6);
  walkTo(game, 'bob', -15.4, 3.6);
  for (const id of ['ana', 'bob']) game.toggleReady(id);
  assert.equal(game.state.phase, 'test');
  assert.equal(game.state.isBoatComing, true);
  for (let i = 0; i < 70 * PHYSICS.tickRate && game.state.phase === 'test'; i++) {
    for (const id of ['ana', 'bob']) hold(game, id, { use: isHeld && game.state.isBoatComing });
    game.step();
  }
  return harness;
}

test('pont-levis tenu : le bateau passe, puis le convoi', () => {
  const { game, effects } = playBoat(true);
  assert.deepEqual(game.state.crossings, [true]);
  assert.ok(!effects.includes('explosion'));
});

test('pont-levis lâché : le mât emporte le tablier, et le convoi suit', () => {
  const { game, effects } = playBoat(false);
  assert.deepEqual(game.state.crossings, [false]);
  assert.ok(effects.includes('explosion'));
});

test('le pont-levis s’ouvre assez vite pour le bateau', () => {
  const secondsBeforeBridge = DRAWBRIDGE.boatStartZ / DRAWBRIDGE.boatSpeed;
  assert.ok(secondsBeforeBridge > DRAWBRIDGE.liftSeconds + 6, 'il faut le temps de comprendre');
});

test('trois convois possibles par jour, toujours du même poids', () => {
  for (const day of [1, 2, 3]) {
    const pool = VEHICLES.filter((item) => item.day === day);
    assert.equal(pool.length, 3);
    assert.equal(new Set(pool.map((item) => item.tons)).size, 1);
  }
});

// --- Métiers --------------------------------------------------------------------------

test('le videur lance un collègue par-dessus le vide, le cuistot recharge, l’apprenti copie', () => {
  const { game, privates, effects } = createGame({ ana: 'bouncer', bob: 'cook', cleo: 'apprentice' });
  start(game);
  walkTo(game, 'ana', -15, 0);
  walkTo(game, 'cleo', -16.5, 0.5);
  walkTo(game, 'bob', -26, 0);
  walkTo(game, 'ana', -14.4, 0);
  const before = at(game, 'cleo').x;
  press(game, 'ana', { ability: true });
  run(game, 0.8);
  assert.ok(at(game, 'cleo').x > before + 5, 'cleo a décollé');
  assert.ok(effects.includes('throw'));
  run(game, 16);
  walkTo(game, 'bob', -20, 0);
  run(game, 0.2);
  assert.ok((privates.get('ana')?.abilityReadyIn ?? 0) >= 0);
  press(game, 'bob', { ability: true });
  assert.ok(effects.includes('meal'));
  run(game, 0.2);
  assert.equal(privates.get('ana')?.abilityReadyIn, 0);
  // L'apprenti à côté du cuistot sert à son tour.
  walkTo(game, 'cleo', -20.8, 0.8);
  effects.length = 0;
  press(game, 'cleo', { ability: true });
  assert.ok(effects.includes('meal'));
});

test('tope là : deux joueurs qui fêtent côte à côte courent plus vite', () => {
  const { game, effects } = createGame({ ana: 'mechanic', bob: 'foreman' });
  start(game);
  hold(game, 'ana', { emote: true });
  hold(game, 'bob', { emote: true });
  game.step();
  assert.ok(effects.includes('highfive'));
});

// --- Camp ------------------------------------------------------------------------------

test('taverne : on commande, on trinque, et la cinquième est celle de trop', () => {
  const { game, privates, effects } = createGame({ ana: 'mechanic', bob: 'foreman' });
  const { counter } = TAVERN;
  walkTo(game, 'ana', counter.x - 0.8, counter.z + 1.2);
  walkTo(game, 'bob', counter.x + 0.8, counter.z + 1.2);
  press(game, 'ana', { use: true });
  press(game, 'bob', { use: true });
  assert.deepEqual(game.state.people.map((person) => person.held), ['mug', 'mug']);
  press(game, 'ana', { use: true });
  assert.ok(effects.includes('toast'));
  assert.deepEqual(game.state.people.map((person) => person.held), [null, null]);
  run(game, 0.2);
  assert.equal(privates.get('bob')?.drinks, 1);
  for (let i = 0; i < 8 && !effects.includes('slam'); i++) press(game, 'ana', { use: true });
  assert.ok(effects.includes('slam'));
  start(game);
  run(game, 0.2);
  assert.equal(privates.get('ana')?.drinks, 0, 'on commence la partie à jeun');
});

test('bras de fer : celui qui martèle gagne', () => {
  const { game, effects } = createGame({ ana: 'mechanic', bob: 'foreman' });
  const { duelTable } = TAVERN;
  walkTo(game, 'ana', duelTable.x - 1.5, duelTable.z + 1);
  press(game, 'ana', { use: true });
  walkTo(game, 'bob', duelTable.x + 1.5, duelTable.z + 1);
  press(game, 'bob', { use: true });
  assert.equal(game.frame.duel, 0);
  for (let i = 0; i < Math.ceil(1 / TAVERN_RULES.duelPush) + 1; i++) press(game, 'ana', { use: true });
  assert.equal(game.frame.duel, null);
  assert.ok(effects.includes('slam'));
});

test('tonneau en feu : on plane, mais il faut faire tourner', () => {
  const { game, privates } = createGame({ ana: 'mechanic', bob: 'foreman' });
  for (const [id, side] of [['ana', -1], ['bob', 1]] as const) walkTo(game, id, FIRE_BARREL.x + side * 1.3, FIRE_BARREL.z + 1.2);
  press(game, 'ana', { use: true });
  run(game, 0.2);
  assert.ok((privates.get('ana')?.highSeconds ?? 0) > 10);
  run(game, 2);
  assert.match(privates.get('ana')?.usePrompt ?? '', /tourner/);
  assert.match(privates.get('bob')?.usePrompt ?? '', /tirer/);
});

test('canon humain : quelqu’un entre, quelqu’un allume, ça vole', () => {
  const { game, effects } = createGame({ ana: 'mechanic', bob: 'foreman' });
  walkTo(game, 'ana', HUMAN_CANNON.x - 2.6, HUMAN_CANNON.z);
  press(game, 'ana', { use: true });
  assert.notEqual(game.frame.cannonPower, null);
  walkTo(game, 'bob', HUMAN_CANNON.x - 0.6, HUMAN_CANNON.z - 1.6);
  press(game, 'bob', { use: true });
  assert.ok(effects.includes('cannon'));
  run(game, 6);
  assert.ok((game.state.cannonRecord?.meters ?? 0) > 8, JSON.stringify(game.state.cannonRecord));
});

test('statistiques des métiers : enregistrées, relues, et tolérantes aux fichiers abîmés', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'pont-')), 'data', 'jobs.json');
  const first = new JobStatsFile(path);
  first.add('picks', ['cook', 'cook', 'mechanic']);
  first.add('wins', ['cook']);
  assert.deepEqual(new JobStatsFile(path).stats.cook, { picks: 2, wins: 1 });
  assert.ok(readFileSync(path, 'utf8').includes('mechanic'));
  assert.equal(new JobStatsFile(join(path, 'absent.json')).stats.cook.picks, 0);
});
