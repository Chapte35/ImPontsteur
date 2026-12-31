import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import {
  CRANE,
  IDLE_INTENT,
  MATCH,
  MONDAY,
  MONDAY_RULES,
  OBJECTIVES,
  PHYSICS,
  SEAGULL,
  drawMondayRules,
  emptyCareerStats,
  getLevel,
  titleOf,
} from '@pont/shared';
import type { BlueprintId, Career, JobId, MondayRuleId, Photo, PlayerIntent, PrivateState } from '@pont/shared';
import { CareerFile } from '../src/careers';
import type { Crane } from '../src/crane';
import { Game } from '../src/game';
import type { Person } from '../src/person';
import type { Seagull } from '../src/seagull';

before(() => Game.load());

const nothing = (): void => undefined;

/** Ce que les tests ont besoin de voir, et que le jeu garde pour lui. */
interface Insides {
  players: Map<string, Person>;
  crane: Crane | null;
  seagull: Seagull;
  timeLeft: number | null;
  mondayRules: MondayRuleId[][];
  applyMondayRules(): void;
  bridge: import('../src/bridge').Bridge;
  objectives: { missions: Map<string, { id: string; progress: number; status: string; buddy: string | null }> };
}

interface Harness {
  game: Game;
  inside: Insides;
  privates: Map<string, PrivateState>;
  notices: string[];
  announcements: string[];
  photos: Photo[][];
  careers: Map<string, Career>;
}

function createGame(jobs: Record<string, JobId>, blueprint: BlueprintId = 'steel', mode: 'classic' | 'monday' = 'classic'): Harness {
  const harness: Omit<Harness, 'game' | 'inside'> = { privates: new Map(), notices: [], announcements: [], photos: [], careers: new Map() };
  const game = new Game(
    {
      stateChanged: nothing,
      entitiesChanged: nothing,
      privateChanged: (id, state) => harness.privates.set(id, state),
      fx: nothing,
      announce: (title) => harness.announcements.push(title),
      notice: (to, text) => harness.notices.push(`${to}: ${text}`),
      photosChanged: (photos) => harness.photos.push(photos),
      careerChanged: (id, career) => harness.careers.set(id, career),
    },
    () => 0.5,
    blueprint,
    'medium',
  );
  for (const [name, job] of Object.entries(jobs)) {
    game.addPlayer(name, name);
    game.setJob(name, job);
  }
  game.setup('mode', mode);
  return { game, inside: game as unknown as Insides, ...harness };
}

const start = (game: Game): void => {
  for (const { id, bot } of game.state.people) if (!bot) game.toggleReady(id);
  assert.equal(game.state.phase, 'build');
};
const run = (game: Game, seconds: number): void => {
  for (let i = 0; i < seconds * PHYSICS.tickRate; i++) game.step();
};
const hold = (game: Game, id: string, intent: Partial<PlayerIntent>): void => game.setIntent(id, { ...IDLE_INTENT, ...intent });
const at = (game: Game, id: string): { x: number; y: number; z: number } => {
  const [, x = 0, y = 0, z = 0] = game.frame.transforms.find(([entity]) => entity === id) ?? [id];
  return { x, y, z };
};
const tap = (game: Game, id: string, intent: Partial<PlayerIntent>): void => {
  hold(game, id, intent);
  run(game, 0.05);
  hold(game, id, {});
  run(game, 0.05);
};
const teleport = ({ inside }: Harness, id: string, x: number, z: number): void => {
  inside.players.get(id)?.body.setTranslation({ x, y: 0.85, z }, true);
};
function useRule({ inside }: Harness, ...rules: MondayRuleId[]): void {
  inside.mondayRules[0] = rules;
  inside.applyMondayRules();
}

// --- Grue ------------------------------------------------------------------------------

/** Pilote la grue comme un joueur soigneux, jusqu'à être immobile au-dessus d'un point. */
function flyTo({ game, inside }: Harness, id: string, goal: { x: number; z: number }, height: number): void {
  for (let i = 0; i < 40 * PHYSICS.tickRate; i++) {
    assert.ok(inside.crane);
    const { x, y, z } = inside.crane.position;
    const [dx, dz] = [goal.x - inside.crane.trolleyPosition.x, goal.z - inside.crane.trolleyPosition.z];
    const distance = Math.hypot(dx, dz);
    if (Math.hypot(goal.x - x, goal.z - z) < 0.5 && distance < 0.5 && Math.abs(y - height) < 0.25) break;
    const pace = Math.min(1, distance / 5) / Math.max(0.01, distance);
    hold(game, id, { moveX: dx * pace, moveZ: dz * pace, jump: y < height - 0.1, inspect: y > height + 0.1 });
    game.step();
  }
  hold(game, id, {});
  run(game, 0.05);
}

function boardCrane(harness: Harness, id: string): void {
  const console = getLevel('prefab').stations.find(({ kind }) => kind === 'crane');
  assert.ok(console);
  teleport(harness, id, console.position.x, console.position.z + 1.3);
  run(harness.game, 0.1);
  tap(harness.game, id, { use: true });
  assert.ok(harness.privates.get(id)?.crane, 'aux commandes');
}

const yardOf = (): { x: number; z: number } => {
  const yard = getLevel('prefab').stations.find(({ kind }) => kind === 'hook');
  assert.ok(yard);
  return yard.position;
};

test('un seul grutier suffit pour poser un bloc', () => {
  const harness = createGame({ ana: 'mechanic' }, 'prefab');
  const { game, inside, privates } = harness;
  start(game);
  boardCrane(harness, 'ana');
  flyTo(harness, 'ana', yardOf(), 2);
  tap(game, 'ana', { use: true });
  assert.equal(privates.get('ana')?.crane?.load, 'block');
  const slot = inside.crane?.nextSlot;
  assert.ok(slot);
  flyTo(harness, 'ana', yardOf(), 4);
  flyTo(harness, 'ana', slot.center, 4);
  flyTo(harness, 'ana', slot.center, slot.center.y + CRANE.slingLength + 0.4);
  assert.equal(privates.get('ana')?.crane?.canPlace, true);
  tap(game, 'ana', { use: true });
  assert.deepEqual(game.state.filledSlots, [slot.id]);
  // On peut quitter la cabine et remarcher.
  tap(game, 'ana', { drop: true });
  const { x } = at(game, 'ana');
  hold(game, 'ana', { moveX: 1 });
  run(game, 0.5);
  assert.ok(at(game, 'ana').x > x + 1);
});

test('le bloc envoie valser les collègues, mais pas le grutier', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook' }, 'prefab');
  const { game } = harness;
  start(game);
  boardCrane(harness, 'ana');
  flyTo(harness, 'ana', yardOf(), 2);
  tap(game, 'ana', { use: true });
  assert.equal(harness.privates.get('ana')?.crane?.load, 'block');
  teleport(harness, 'bob', yardOf().x + 8, 0);
  flyTo(harness, 'ana', { x: yardOf().x, z: 0 }, CRANE.slingLength + 0.9);
  hold(game, 'ana', { moveX: 1 });
  let wasHit = false;
  for (let i = 0; i < 4 * PHYSICS.tickRate; i++) {
    game.step();
    if (game.frame.poses.bob === 'flail') wasHit = true;
    assert.notEqual(game.frame.poses.ana, 'flail');
  }
  assert.ok(wasHit);
});

test('on peut attraper un collègue au crochet, et il peut s’en décrocher', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook' }, 'prefab');
  const { game, privates } = harness;
  start(game);
  boardCrane(harness, 'ana');
  teleport(harness, 'bob', -22, 1);
  flyTo(harness, 'ana', { x: -22, z: 1 }, 1.9);
  tap(game, 'ana', { use: true });
  assert.equal(privates.get('ana')?.crane?.load, 'person');
  assert.equal(game.frame.poses.bob, 'hang');
  flyTo(harness, 'ana', { x: -22, z: 1 }, 6);
  assert.ok(at(game, 'bob').y > 3);
  tap(game, 'bob', { jump: true });
  assert.notEqual(game.frame.poses.bob, 'hang');
  run(game, 2);
  assert.ok(at(game, 'bob').y < 1.2, 'retour sur terre');
});

test('un humain peut prendre la place d’un bot dans la grue, pas l’inverse', () => {
  const harness = createGame({ ana: 'mechanic' }, 'prefab');
  const { game, inside } = harness;
  game.addBot();
  start(game);
  for (let i = 0; i < 40 * PHYSICS.tickRate && !inside.crane?.operator; i++) game.step();
  assert.equal(inside.crane?.operator?.info.bot, true);
  boardCrane(harness, 'ana');
  assert.equal(inside.crane?.operator?.info.name, 'ana');
  run(game, 10);
  assert.equal(inside.crane?.operator?.info.name, 'ana');
});

test('le test commence : plus personne dans la grue, plus rien au crochet', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook' }, 'prefab');
  const { game, privates } = harness;
  start(game);
  boardCrane(harness, 'ana');
  flyTo(harness, 'ana', yardOf(), 2);
  tap(game, 'ana', { use: true });
  for (const id of ['ana', 'bob']) game.toggleReady(id);
  assert.equal(game.state.phase, 'test');
  run(game, 0.2);
  assert.equal(privates.get('ana')?.crane, null);
  assert.equal([...harness.inside.bridge.pieces].length, 0);
});

// --- Lundi matin -------------------------------------------------------------------------

test('une règle par jour, deux le dernier, jamais deux fois la même', () => {
  const used: MondayRuleId[] = [];
  for (const count of [1, 1, 2]) used.push(...drawMondayRules(count, used, Math.random));
  assert.equal(new Set(used).size, 4);
  const { game } = createGame({ ana: 'mechanic', bob: 'cook' }, 'steel', 'monday');
  start(game);
  assert.equal(game.state.mondayRules.length, 1);
  assert.ok(MONDAY_RULES.some(({ id }) => id === game.state.mondayRules[0]));
});

/** Hauteur atteinte par un saut. */
function jumpHeight(harness: Harness): number {
  const { game } = harness;
  teleport(harness, 'ana', -22, 0);
  run(game, 0.3);
  hold(game, 'ana', { jump: true });
  run(game, 0.05);
  hold(game, 'ana', {});
  let top = 0;
  for (let i = 0; i < 4 * PHYSICS.tickRate; i++) {
    game.step();
    top = Math.max(top, at(game, 'ana').y - 0.8);
  }
  return top;
}

test('gravité lunaire : on saute trois fois plus haut', () => {
  const harness = createGame({ ana: 'mechanic' }, 'steel', 'monday');
  start(harness.game);
  useRule(harness, 'noPlans');
  const normal = jumpHeight(harness);
  useRule(harness, 'moon');
  const moon = jumpHeight(harness);
  assert.ok(moon > normal * 2.5 && moon < 6, `${normal.toFixed(1)} puis ${moon.toFixed(1)} m`);
});

test('verglas : on glisse, sauf le cascadeur', () => {
  const slideOf = (job: JobId): number => {
    const harness = createGame({ ana: job }, 'steel', 'monday');
    const { game } = harness;
    start(game);
    useRule(harness, 'ice');
    teleport(harness, 'ana', -40, 0);
    hold(game, 'ana', { moveX: 1 });
    run(game, 1.6);
    const { x } = at(game, 'ana');
    hold(game, 'ana', {});
    run(game, 1);
    return at(game, 'ana').x - x;
  };
  assert.ok(slideOf('mechanic') > 2);
  assert.ok(slideOf('stuntman') < 1);
});

test('sol en mousse : un saut en entraîne d’autres, puis ça se calme', () => {
  const harness = createGame({ ana: 'mechanic' }, 'steel', 'monday');
  const { game } = harness;
  start(game);
  useRule(harness, 'bouncy');
  teleport(harness, 'ana', -22, 0);
  run(game, 0.3);
  tap(game, 'ana', { jump: true });
  let landings = 0;
  let wasRising = true;
  let last = at(game, 'ana').y;
  for (let i = 0; i < 25 * PHYSICS.tickRate; i++) {
    game.step();
    const { y } = at(game, 'ana');
    if (y > last + 0.01 && !wasRising) landings++;
    if (Math.abs(y - last) > 0.01) wasRising = y > last;
    last = y;
    assert.ok(y < 8, 'on ne part pas en orbite');
  }
  assert.ok(landings >= 3, `${landings} rebonds`);
});

test('réunion surprise : tout le monde se retrouve collé', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook' }, 'steel', 'monday');
  const { game, announcements } = harness;
  start(game);
  useRule(harness, 'meeting');
  teleport(harness, 'ana', -55, 0);
  run(game, MONDAY.meetingSeconds + 0.2);
  assert.ok(announcements.includes('Réunion !'));
  assert.ok(Math.hypot(at(game, 'ana').x - at(game, 'bob').x, at(game, 'ana').z - at(game, 'bob').z) < 4);
});

test('tous suspects : le coup bas offert ne sert qu’une fois, et n’est pas réservé au traître', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook', cleo: 'inspector' }, 'steel', 'monday');
  const { game, inside, privates } = harness;
  start(game);
  useRule(harness, 'suspects');
  const ana = inside.players.get('ana');
  assert.ok(ana && !ana.isImpostor);
  ana.gift = 'soap';
  run(game, 0.2);
  assert.equal(privates.get('ana')?.gift, 'soap');
  tap(game, 'ana', { sabotage: true });
  assert.equal(game.state.puddles.length, 1);
  tap(game, 'ana', { sabotage: true });
  assert.equal(game.state.puddles.length, 1);
});

// --- Téléphone, mouette, objectifs, photos ---------------------------------------------------

test('le téléphone ne parle qu’à celui qui décroche, et ne ment qu’avec l’imposteur', () => {
  for (const [caller, isImpostor] of [['ana', false], ['bob', true]] as const) {
    const harness = createGame({ ana: 'mechanic', bob: 'cook', cleo: 'inspector' });
    const { game, privates, announcements } = harness;
    start(game);
    const booth = getLevel('steel').stations.find(({ kind }) => kind === 'phone');
    assert.ok(booth);
    for (let i = 0; i < 200 * PHYSICS.tickRate && !game.state.isPhoneRinging; i++) game.step();
    assert.ok(game.state.isPhoneRinging);
    teleport(harness, caller, booth.position.x + 1.2, booth.position.z);
    run(game, 0.2);
    assert.equal(privates.get(caller)?.usePrompt, 'DÉCROCHER');
    tap(game, caller, { use: true });
    run(game, 0.2);
    assert.equal(game.state.isPhoneRinging, false);
    assert.ok(announcements.includes('Allô ?'));
    assert.ok(privates.get(caller)?.call?.truth);
    assert.equal(privates.get(caller)?.call?.lie !== null, isImpostor);
    assert.equal(privates.get('cleo')?.call, null);
  }
});

test('la mouette vole ce qu’on porte, et le rend quand on la rattrape', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook' });
  const { game, inside, privates, notices } = harness;
  start(game);
  const pile = getLevel('steel').piles.find(({ item }) => item === 'woodDeck');
  assert.ok(pile);
  teleport(harness, 'ana', pile.position.x, pile.position.z - 3);
  run(game, 0.1);
  tap(game, 'ana', { use: true });
  run(game, 0.2);
  assert.equal(privates.get('ana')?.carrying, 'woodDeck');
  inside.seagull.schedule(0.1);
  for (let i = 0; i < 6 * PHYSICS.tickRate && privates.get('ana')?.carrying; i++) game.step();
  assert.equal(privates.get('ana')?.carrying, null);
  assert.ok(notices.some((text) => text.includes('braquer')));
  // Bob lui tombe dessus.
  run(game, 2);
  const { x, z } = at(game, 'seagull');
  teleport(harness, 'bob', x, z);
  run(game, 0.2);
  assert.equal(inside.players.get('bob')?.stats.gulls, 1);
  const deck = [...inside.bridge.pieces].find((piece) => piece.item === 'woodDeck');
  assert.equal(deck?.mode, 'loose');
  run(game, 6);
  assert.ok(!game.frame.transforms.some(([id]) => id === 'seagull'), 'elle est repartie');
});

test('personne ne court après : la mouette se lasse toute seule', () => {
  const harness = createGame({ ana: 'mechanic' }, 'scrap');
  const { game, inside } = harness;
  start(game);
  teleport(harness, 'ana', -64, 0);
  inside.seagull.schedule(0.1);
  run(game, 6);
  assert.ok(game.frame.transforms.some(([id]) => id === 'seagull'));
  run(game, SEAGULL.fleeSeconds + 6);
  assert.ok(!game.frame.transforms.some(([id]) => id === 'seagull'));
  assert.ok([...inside.bridge.pieces].every((piece) => piece.mode !== 'carried'));
});

function assign({ inside }: Harness, id: string, objective: (typeof OBJECTIVES)[number]['id']): void {
  inside.objectives.missions.set(id, { id: objective, progress: 0, status: 'active', buddy: null });
}

test('objectif réussi : trois primes proposées, une seule à prendre', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook' });
  const { game, privates } = harness;
  start(game);
  assign(harness, 'ana', 'clingy');
  teleport(harness, 'ana', -22, 0);
  teleport(harness, 'bob', -23, 0);
  run(game, 31);
  assert.equal(privates.get('ana')?.objective?.status, 'done');
  const choices = privates.get('ana')?.perkChoices ?? [];
  assert.equal(choices.length, 3);
  const [first, second] = choices;
  assert.ok(first && second);
  game.choosePerk('ana', first);
  game.choosePerk('ana', second);
  run(game, 0.2);
  assert.deepEqual(privates.get('ana')?.perks, [first]);
  assert.equal(JSON.stringify(game.state).includes('clingy'), false, 'rien ne fuite dans l’état public');
});

test('l’objectif « ne porte rien » se juge au soir, et se perd à la première pièce', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook' });
  const { game, privates } = harness;
  start(game);
  assign(harness, 'ana', 'lazy');
  assign(harness, 'bob', 'lazy');
  const pile = getLevel('steel').piles.find(({ item }) => item === 'woodDeck');
  assert.ok(pile);
  teleport(harness, 'bob', pile.position.x, pile.position.z - 3);
  run(game, 0.1);
  tap(game, 'bob', { use: true });
  for (const id of ['ana', 'bob']) game.toggleReady(id);
  run(game, 0.2);
  assert.equal(privates.get('ana')?.objective?.status, 'done');
  assert.equal(privates.get('bob')?.objective?.status, 'failed');
});

test('une photo par jour, dévoilée seulement le soir', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook', cleo: 'inspector' });
  const { game, photos } = harness;
  start(game);
  game.takePhoto('ana', 'data:image/jpeg;base64,AAAA');
  game.takePhoto('ana', 'data:image/jpeg;base64,BBBB');
  assert.ok(photos.every((album) => album.length === 0), 'secret jusqu’au vote');
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  for (let i = 0; i < 60 * PHYSICS.tickRate && game.state.phase === 'test'; i++) game.step();
  assert.equal(game.state.phase, 'vote');
  assert.deepEqual(photos.at(-1)?.map(({ by, image }) => [by, image]), [['ana', 'data:image/jpeg;base64,AAAA']]);
});

// --- CV --------------------------------------------------------------------------------------

test('la partie s’ajoute au CV, et le chapeau ne s’enfile qu’une fois gagné', () => {
  const harness = createGame({ ana: 'mechanic', bob: 'cook', cleo: 'inspector' });
  const { game, careers, inside } = harness;
  game.setHat('ana', 'crown');
  assert.equal(game.state.people[0]?.hat, 'job');
  start(game);
  for (let day = 0; day < MATCH.sunkLimit; day++) {
    for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
    for (let i = 0; i < 60 * PHYSICS.tickRate && game.state.phase === 'test'; i++) game.step();
    for (let i = 0; i < 60 * PHYSICS.tickRate && game.state.phase === 'vote'; i++) game.step();
  }
  assert.equal(game.state.phase, 'result');
  const [traitor, honest] = [careers.get('bob')?.stats, careers.get('ana')?.stats];
  assert.deepEqual([traitor?.wins, traitor?.betrayalsWon, traitor?.perfectBetrayals], [1, 1, 1]);
  assert.deepEqual([honest?.matches, honest?.wins, honest?.convoysSunk], [1, 0, 2]);
  const bob = inside.players.get('bob');
  assert.ok(bob);
  bob.career = { ...bob.career, stats: { ...bob.career.stats, perfectBetrayals: 3 } };
  game.setHat('bob', 'crown');
  assert.equal(game.state.people.find(({ id }) => id === 'bob')?.hat, 'crown');
});

test('le CV survit au redémarrage, sans jeton lisible ni chapeau volé', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'pont-')), 'data', 'careers.json');
  const stats = { ...emptyCareerStats(), falls: 12 };
  new CareerFile(path).save('jeton-secret-123456', { stats, hat: 'cone' });
  assert.ok(!readFileSync(path, 'utf8').includes('jeton-secret'));
  const reopened = new CareerFile(path);
  assert.deepEqual(reopened.load('jeton-secret-123456'), { stats, hat: 'cone' });
  assert.equal(reopened.load('un-autre-jeton-0000').stats.falls, 0);
  reopened.save('tricheur-0000000000', { stats: emptyCareerStats(), hat: 'golden' });
  assert.equal(reopened.load('tricheur-0000000000').hat, 'job');
});

test('chacun finit par avoir un titre', () => {
  assert.equal(titleOf(emptyCareerStats()), 'Petit nouveau');
  assert.equal(titleOf({ ...emptyCareerStats(), matches: 9, betrayalsWon: 5 }), 'Traître agréé');
});
