import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import {
  BUCKET_DOSES,
  CANNON_FLIGHT_SECONDS,
  CARRY,
  CHOP,
  DECKS_PER_LOG,
  IDLE_INTENT,
  ITEMS,
  JOB_STANDS,
  PHYSICS,
  PLAYGROUND,
  SAW_SECONDS,
  WINCH,
  WORK,
  getLevel,
  parseClientMessage,
} from '@pont/shared';
import type { BlueprintId, GameState, PlayerIntent, PrivateState, SabotageId, SizeChoice, SlotDef } from '@pont/shared';
import { Game } from '../src/game';

before(() => Game.load());

const { slots: SLOTS, joints: JOINTS, piles: PILES, decor: DECOR } = getLevel('steel');

interface Harness {
  game: Game;
  notices: Array<{ to: string; text: string }>;
  states: GameState[];
  privates: Map<string, PrivateState>;
}

/** Hasard figé : à trois, l'imposteur est toujours le deuxième joueur (bob). */
function createGame(players: string[], random = () => 0.5, blueprint: BlueprintId = 'steel', size: SizeChoice = 'medium'): Harness {
  const harness: Omit<Harness, 'game'> = { notices: [], states: [], privates: new Map() };
  const game = new Game(
    {
      stateChanged: (state) => harness.states.push(structuredClone(state)),
      entitiesChanged: () => {},
      privateChanged: (id, state) => harness.privates.set(id, state),
      fx: () => {},
      announce: () => {},
      notice: (to, text) => harness.notices.push({ to, text }),
    },
    random,
    blueprint,
    size,
  );
  for (const name of players) assert.ok(game.addPlayer(name, name));
  return { game, ...harness };
}

function run(game: Game, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds * PHYSICS.tickRate); i++) game.step();
}

function positionOf(game: Game, id: string): { x: number; z: number } {
  const found = game.frame.transforms.find(([entityId]) => entityId === id);
  assert.ok(found, `${id} introuvable`);
  return { x: found[1], z: found[3] };
}

function walkTo(game: Game, id: string, x: number, z: number, precision = 0.3): void {
  for (let i = 0; i < 40 * PHYSICS.tickRate; i++) {
    const position = positionOf(game, id);
    const dx = x - position.x;
    const dz = z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < precision) {
      game.setIntent(id, IDLE_INTENT);
      return;
    }
    // On ralentit à l'approche pour ne pas dépasser la cible.
    const speed = Math.min(1, distance);
    game.setIntent(id, { ...IDLE_INTENT, moveX: (dx / distance) * speed, moveZ: (dz / distance) * speed });
    game.step();
  }
  assert.fail(`${id} n'a pas atteint (${x}, ${z})`);
}

function press(game: Game, id: string, key: keyof PlayerIntent, seconds = 0.05): void {
  game.setIntent(id, { ...IDLE_INTENT, [key]: true });
  run(game, seconds);
  game.setIntent(id, IDLE_INTENT);
  run(game, 0.05);
}

/** Va chercher une pièce au tas et la pose, en marchant pour de vrai. */
function fetchAndPlace(game: Game, id: string, slot: SlotDef): void {
  const supply = PILES.find((item) => item.item === slot.item);
  assert.ok(supply);
  if (positionOf(game, id).x > -13) walkTo(game, id, -14, 0);
  const front = supply.position.z - Math.sign(supply.position.z) * (supply.size.z / 2 + 0.8);
  walkTo(game, id, supply.position.x, front);
  press(game, id, 'use');
  walkTo(game, id, -14, 0, 0.6);
  // Le bout le plus proche de la berge, ou l'arrière de la planche à poser.
  const nearX = Math.min(...slot.reachPoints.map((point) => point.x)) - 1.6;
  if (nearX > -14) walkTo(game, id, nearX, 0, 0.6);
  walkTo(game, id, Math.max(nearX, -14), slot.side * 1.2);
  press(game, id, 'use');
  assert.ok(game.state.filledSlots.includes(slot.id), `${slot.id} devrait être posé`);
}

function goToJoint(game: Game, id: string, jointId: string): void {
  const joint = JOINTS.find((item) => item.id === jointId);
  assert.ok(joint);
  const inward = joint.end === -1 && joint.span === 0 ? -0.6 : -joint.end * 0.6;
  if (positionOf(game, id).x < -13) walkTo(game, id, -14, 0);
  else walkTo(game, id, positionOf(game, id).x, 0);
  walkTo(game, id, joint.position.x + inward, 0);
  walkTo(game, id, joint.position.x + inward, joint.side * 0.9);
}

function boltAll(game: Game, id: string): void {
  for (const { id: jointId } of JOINTS) {
    if (game.state.joints[jointId] !== 'loose' && game.state.joints[jointId] !== 'seized') continue;
    goToJoint(game, id, jointId);
    press(game, id, 'use', WORK.seconds + 0.1);
    assert.equal(game.state.joints[jointId], 'bolted', jointId);
  }
}

function build(game: Game, id: string, kinds: ReadonlyArray<SlotDef['kind']>): void {
  for (let span = 0; span < 3; span++) {
    for (const kind of kinds) {
      for (const slot of SLOTS) {
        if (slot.span === span && slot.kind === kind && !game.state.filledSlots.includes(slot.id)) {
          fetchAndPlace(game, id, slot);
        }
      }
    }
  }
}

function runTest(game: Game): void {
  for (const { id } of game.state.people.filter((person) => !person.npc)) game.toggleReady(id);
  assert.equal(game.state.phase, 'test');
  for (let i = 0; i < 45 * PHYSICS.tickRate && game.state.phase === 'test'; i++) game.step();
  assert.notEqual(game.state.phase, 'test', 'le test doit se terminer');
}

function sabotage(game: Game, id: string, tool: SabotageId, jointId: string): void {
  game.buySabotage(id, tool);
  goToJoint(game, id, jointId);
  press(game, id, 'sabotage', WORK.seconds + 0.1);
}

test('un joueur seul construit le pont de ses mains et gagne les trois jours', () => {
  const { game } = createGame(['ana']);
  game.toggleReady('ana');
  assert.equal(game.state.phase, 'build');
  build(game, 'ana', ['girder', 'plank']);
  boltAll(game, 'ana');
  assert.ok((game.frame.timeLeft ?? 0) > 20, `trop juste seul : ${game.frame.timeLeft} s`);
  runTest(game);
  assert.deepEqual(game.state.crossings, [true]);

  // Débrief sans vote, puis deux jours de plus avec les renforts.
  run(game, 10);
  assert.equal(game.state.day, 2);
  assert.ok(game.state.filledSlots.length < 18, 'la nuit a fait des dégâts');
  build(game, 'ana', ['plank', 'truss']);
  boltAll(game, 'ana');
  assert.ok((game.frame.timeLeft ?? 0) > 10, `jour 2 trop juste : ${game.frame.timeLeft} s`);
  runTest(game);
  assert.deepEqual(game.state.crossings, [true, true]);
  run(game, 10);
  // Troisième matin : une poutre en moins. On rebâtit, puis on inspecte et on change.
  build(game, 'ana', ['girder', 'plank', 'truss']);
  boltAll(game, 'ana');
  for (const { id } of JOINTS.slice(0, 2)) {
    goToJoint(game, 'ana', id);
    press(game, 'ana', 'inspect', WORK.inspectSeconds + 0.1);
    press(game, 'ana', 'use', WORK.seconds + 0.1);
  }
  runTest(game);
  assert.equal(game.state.result?.winner, 'builders', JSON.stringify(game.state.result?.log));
});

test('se mettre sous les roues ne soulage pas le pont', () => {
  const { game } = createGame(['ana', 'bob']);
  for (const id of ['ana', 'bob']) game.toggleReady(id);
  build(game, 'ana', ['girder', 'plank']);
  // Aucun boulon : même avec Bob en travers du chemin, ça doit céder.
  walkTo(game, 'bob', -9, 0);
  runTest(game);
  assert.deepEqual(game.state.crossings, [false]);
});

test('sans boulons, le premier véhicule finit à l’eau', () => {
  const { game } = createGame(['ana']);
  game.toggleReady('ana');
  build(game, 'ana', ['girder', 'plank']);
  runTest(game);
  assert.deepEqual(game.state.crossings, [false]);
  run(game, 10);
  assert.ok(game.state.filledSlots.length < 18, 'il faut reconstruire');
});

test('à deux, une poutre va plus vite', () => {
  const { game } = createGame(['ana', 'bob']);
  game.setJob('ana', 'foreman');
  for (const id of ['ana', 'bob']) game.toggleReady(id);
  walkTo(game, 'ana', -21, -5.2);
  press(game, 'ana', 'use');
  const speedOf = (): number => {
    const start = positionOf(game, 'ana').x;
    run(game, 1);
    return positionOf(game, 'ana').x - start;
  };
  game.setIntent('ana', { ...IDLE_INTENT, moveX: 1 });
  run(game, 0.3);
  const solo = speedOf();
  game.setIntent('ana', IDLE_INTENT);
  walkTo(game, 'ana', -26, -3, 0.5);
  walkTo(game, 'bob', -23, -3, 0.5);
  press(game, 'bob', 'use');
  const right: PlayerIntent = { ...IDLE_INTENT, moveX: 1 };
  game.setIntent('ana', right);
  game.setIntent('bob', right);
  run(game, 1);
  assert.ok(speedOf() > solo * 1.7, `${speedOf()} contre ${solo}`);
  assert.ok(CARRY.duoSpeed > ITEMS.steelGirder.soloSpeed);
});

test('le boulon foireux passe inaperçu, sauf à l’inspection', () => {
  const { game, notices, privates } = createGame(['ana', 'bob', 'cleo']);
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  run(game, 0.2);
  assert.equal(privates.get('bob')?.role, 'impostor');
  assert.equal(privates.get('ana')?.role, 'builder');
  // Trois joueurs, un seul bâtisseur dans ce test : on lui laisse un pont déjà livré en partie.
  const target = JOINTS.find((joint) => joint.span === 0 && joint.end === -1);
  assert.ok(target);
  for (const slot of SLOTS.filter((item) => item.span === 0 && item.kind === 'girder')) fetchAndPlace(game, 'ana', slot);
  sabotage(game, 'bob', 'shoddy', target.id);
  assert.equal(game.state.joints[target.id], 'bolted', 'il a l’air serré');
  assert.ok(notices.some((notice) => notice.to === 'bob' && notice.text.includes('innocent')));
  assert.ok(!notices.some((notice) => notice.to !== 'bob'), 'personne d’autre n’est prévenu');
  assert.equal(JSON.stringify(game.state).includes('foireux'), false, 'rien ne fuite dans l’état public');

  walkTo(game, 'bob', -20, 0);
  goToJoint(game, 'ana', target.id);
  press(game, 'ana', 'inspect', WORK.inspectSeconds + 0.1);
  assert.ok(notices.some((notice) => notice.to === 'ana' && notice.text.includes('plastique')));
});

test('un pont qui lâche désigne deux personnes, dont celle qui a serré', () => {
  const { game } = createGame(['ana', 'bob', 'cleo']);
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  // Pas de mouette : elle partirait avec les planches du test.
  (game as unknown as { seagull: { clear(): void } }).seagull.clear();
  build(game, 'ana', ['girder', 'plank']);
  boltAll(game, 'ana');
  walkTo(game, 'ana', -20, 3);
  for (const { id } of JOINTS.filter((joint) => joint.span === 0).slice(0, 2)) sabotage(game, 'bob', 'loosen', id);
  runTest(game);
  assert.deepEqual(game.state.crossings, [false]);
  assert.match(game.state.clue ?? '', /entre les mains de ana ou de bob/);
});

test('un honnête ouvrier ne peut ni acheter ni saboter', () => {
  const { game, privates } = createGame(['ana', 'bob', 'cleo']);
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  game.buySabotage('ana', 'activists');
  assert.ok(game.state.people.every((person) => !person.npc));
  run(game, 0.2);
  assert.equal(privates.get('ana')?.money, 0);
});

test('le vote met à pied et empêche de travailler', () => {
  const { game, privates } = createGame(['ana', 'bob', 'cleo']);
  const ids = ['ana', 'bob', 'cleo'];
  for (const id of ids) game.toggleReady(id);
  runTest(game);
  assert.equal(game.state.phase, 'vote');
  game.vote('ana', 'bob');
  game.vote('bob', 'ana');
  game.vote('cleo', 'ana');
  assert.equal(game.state.day, 2);
  assert.equal(game.state.people.find((person) => person.id === 'ana')?.suspended, true);
  walkTo(game, 'ana', -16, 4);
  run(game, 0.2);
  assert.equal(privates.get('ana')?.usePrompt, null);
});

test('les événements achetés arrivent puis repartent', () => {
  const { game } = createGame(['ana', 'bob', 'cleo']);
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  for (let i = 0; i < 2; i++) {
    const slot = SLOTS.filter((item) => item.kind === 'girder' && item.span === 0)[i];
    assert.ok(slot);
    fetchAndPlace(game, 'bob', slot);
  }
  game.buySabotage('bob', 'activists');
  assert.equal(game.state.people.filter((person) => person.npc).length, 4);
  run(game, 19);
  assert.equal(game.state.people.filter((person) => person.npc).length, 0);
});

test('les messages réseau invalides sont rejetés et la vitesse est bornée', () => {
  assert.equal(parseClientMessage('pas du json'), null);
  assert.equal(parseClientMessage('{"type":"join","name":"   "}'), null);
  assert.equal(parseClientMessage('{"type":"buy","sabotage":"nucleaire"}'), null);
  const message = parseClientMessage('{"type":"intent","intent":{"moveX":30,"moveZ":40,"yaw":"x","use":1}}');
  assert.ok(message?.type === 'intent');
  assert.equal(Math.hypot(message.intent.moveX, message.intent.moveZ), 1);
  assert.equal(message.intent.use, false);
});

test('un boulon grippé et un treuil exigent deux personnes', () => {
  const { game } = createGame(['ana', 'bob'], () => 0.5, 'stone');
  for (const id of ['ana', 'bob']) game.toggleReady(id);
  assert.deepEqual(game.state.readyPiers, []);
  const winches = getLevel('stone').stations.filter((item) => item.kind === 'winch');
  const goToWinch = (id: string, index: number): void => {
    const winch = winches[index];
    assert.ok(winch);
    walkTo(game, id, winch.position.x - 1.3, winch.position.z);
    game.setIntent(id, { ...IDLE_INTENT, use: true });
  };
  goToWinch('ana', 0);
  run(game, WINCH.seconds * 2);
  assert.deepEqual(game.state.readyPiers, [], 'seule, la pile ne monte pas');
  goToWinch('bob', 1);
  run(game, WINCH.seconds + 0.5);
  assert.deepEqual(game.state.readyPiers, [0]);
});

test('seul sur le chantier, le treuil reste faisable', () => {
  const { game } = createGame(['ana'], () => 0.5, 'stone');
  game.toggleReady('ana');
  walkTo(game, 'ana', -14.9, -4.2);
  press(game, 'ana', 'use', WINCH.seconds * 2 + 0.5);
  press(game, 'ana', 'use', WINCH.seconds + 0.5);
  assert.deepEqual(game.state.readyPiers, [0, 1]);
});

test('on monte sur le convoi, on en descend, et on se fait éjecter quand ça casse', () => {
  const { game, privates } = createGame(['ana']);
  game.toggleReady('ana');
  walkTo(game, 'ana', -20, 1.9);
  game.toggleReady('ana');
  assert.equal(game.state.phase, 'test');
  for (let i = 0; i < 10 * PHYSICS.tickRate && !privates.get('ana')?.usePrompt; i++) game.step();
  press(game, 'ana', 'use');
  run(game, 0.2);
  assert.equal(privates.get('ana')?.isRiding, true);
  const before = positionOf(game, 'ana').x;
  run(game, 1);
  assert.ok(positionOf(game, 'ana').x > before + 2, 'le convoi emmène son passager');
  // Pas de pont : tout le monde à l'eau, et retour sur la berge à pied.
  for (let i = 0; i < 40 * PHYSICS.tickRate && game.state.phase === 'test'; i++) game.step();
  run(game, 0.5);
  assert.equal(privates.get('ana')?.isRiding, false);
});

test('le décor arrête les joueurs et se laisse bousculer', () => {
  const { game } = createGame(['ana']);
  const barrel = DECOR.find((item) => item.model === 'barrel');
  const post = DECOR.find((item) => item.model === 'streetlight' && item.position.x < 0);
  assert.ok(barrel && post);
  const at = (id: string): { x: number; z: number } => positionOf(game, id);
  const start = at(barrel.id);
  game.setIntent('ana', IDLE_INTENT);
  walkTo(game, 'ana', barrel.position.x + 2, barrel.position.z);
  game.setIntent('ana', { ...IDLE_INTENT, moveX: -1 });
  run(game, 1);
  const end = at(barrel.id);
  assert.ok(Math.hypot(end.x - start.x, end.z - start.z) > 0.5, 'le tonneau roule');
  walkTo(game, 'ana', post.position.x + 2, post.position.z, 0.1);
  game.setIntent('ana', { ...IDLE_INTENT, moveX: -1 });
  run(game, 0.4);
  assert.ok(at('ana').x > post.position.x, 'un poteau ne se traverse pas');
});

test('le contre-écrou empêche le sabotage, le costaud porte seul, le mécano va plus vite', () => {
  const { game, privates } = createGame(['ana', 'bob', 'cleo']);
  game.setJob('ana', 'mechanic');
  game.setJob('bob', 'strongman');
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  const girder = SLOTS.find((slot) => slot.kind === 'girder' && slot.span === 0);
  const joint = JOINTS.find((item) => item.girderId === girder?.id && item.end === -1);
  assert.ok(girder && joint);
  fetchAndPlace(game, 'bob', girder);
  walkTo(game, 'bob', -20, 0);
  goToJoint(game, 'ana', joint.id);
  press(game, 'ana', 'use', WORK.seconds * 0.7);
  assert.equal(game.state.joints[joint.id], 'bolted');
  press(game, 'ana', 'ability');
  assert.deepEqual(game.state.lockedJoints, [joint.id]);
  run(game, 0.2);
  assert.ok((privates.get('ana')?.abilityReadyIn ?? 0) > 0);
  walkTo(game, 'ana', -20, 0);
  game.buySabotage('bob', 'shoddy');
  goToJoint(game, 'bob', joint.id);
  run(game, 0.2);
  assert.equal(privates.get('bob')?.canSabotage, false);
});

test('camp choisi à l’entraînement, mais jamais à plusieurs humains', () => {
  const { game, privates } = createGame(['ana']);
  game.addBot();
  game.addBot();
  game.setup('practiceRole', 'impostor');
  assert.equal(game.state.practiceRole, 'impostor');
  game.toggleReady('ana');
  run(game, 0.2);
  assert.equal(privates.get('ana')?.role, 'impostor');

  const duo = createGame(['ana', 'bob']).game;
  duo.setup('practiceRole', 'impostor');
  assert.equal(duo.state.practiceRole, 'random');
});

// --- Méthodes de construction ------------------------------------------------------

const stationOf = (blueprint: BlueprintId, kind: string): { x: number; z: number } => {
  const station = getLevel(blueprint).stations.find((item) => item.kind === kind);
  assert.ok(station);
  const { position, size } = station;
  return { x: position.x, z: position.z - Math.sign(position.z) * (size.z / 2 + 0.8) };
};

const takeFrom = (game: Game, blueprint: BlueprintId, id: string, item: string): void => {
  const pile = getLevel(blueprint).piles.find((candidate) => candidate.item === item);
  assert.ok(pile);
  walkTo(game, id, pile.position.x, pile.position.z - Math.sign(pile.position.z) * (pile.size.z / 2 + 0.8));
  press(game, id, 'use');
};

test('Les Rondins : on abat, on scie, le stock monte', () => {
  const { game, privates } = createGame(['ana'], () => 0.5, 'logs');
  game.toggleReady('ana');
  const tree = getLevel('logs').trees[0];
  assert.ok(tree);
  walkTo(game, 'ana', tree.x + 1.2, tree.z + 0.6);
  press(game, 'ana', 'use', CHOP.seconds + 0.2);
  assert.deepEqual(game.state.cutTrees, [0]);
  run(game, 3);
  press(game, 'ana', 'use');
  run(game, 0.2);
  assert.equal(privates.get('ana')?.carrying, 'log');
  const before = game.state.stock.sawnDeck ?? 0;
  const saw = stationOf('logs', 'saw');
  walkTo(game, 'ana', -19, -2);
  walkTo(game, 'ana', saw.x, saw.z);
  press(game, 'ana', 'use');
  run(game, SAW_SECONDS + 0.2);
  assert.equal(game.state.stock.sawnDeck, before + DECKS_PER_LOG);
});

test('Le Suspendu : pas de câble sans pylônes, puis le canon tire', () => {
  const { game, privates } = createGame(['ana'], () => 0.5, 'suspended');
  game.toggleReady('ana');
  const cannon = stationOf('suspended', 'cannon');
  takeFrom(game, 'suspended', 'ana', 'cableReel');
  walkTo(game, 'ana', cannon.x, cannon.z);
  run(game, 0.2);
  assert.match(privates.get('ana')?.hint ?? '', /pylônes/);
  press(game, 'ana', 'drop');
  walkTo(game, 'ana', -20, 0);
  for (const side of [-1, 1]) {
    takeFrom(game, 'suspended', 'ana', 'pylon');
    walkTo(game, 'ana', -14.5, side * 2);
    press(game, 'ana', 'use');
    walkTo(game, 'ana', -18, 0);
  }
  assert.equal(game.state.filledSlots.filter((id) => id.startsWith('pylon')).length, 2);
  takeFrom(game, 'suspended', 'ana', 'cableReel');
  walkTo(game, 'ana', cannon.x, cannon.z);
  press(game, 'ana', 'use');
  run(game, CANNON_FLIGHT_SECONDS + 0.2);
  assert.ok(game.state.filledSlots.some((id) => id.startsWith('girder-0')));
});

test('L’Englouti : pas de mortier, pas de joint ; un seau en fait quatre', () => {
  const { game, privates } = createGame(['ana'], () => 0.5, 'stone');
  game.toggleReady('ana');
  const mixer = stationOf('stone', 'mixer');
  walkTo(game, 'ana', mixer.x, mixer.z);
  press(game, 'ana', 'use');
  run(game, 0.2);
  assert.equal(privates.get('ana')?.carrying, 'bucket');
  assert.match(privates.get('ana')?.hint ?? '', new RegExp(`${BUCKET_DOSES} joints`));
});

test('La Récup : chaque trou a son objet quelque part sur la berge', () => {
  const { game } = createGame(['ana'], () => 0.5, 'scrap');
  game.toggleReady('ana');
  const lying = game.entityInfos.flatMap((entity) => (entity.kind === 'piece' ? [entity.item] : []));
  const wanted = getLevel('scrap').slots.filter((slot) => slot.kind === 'plank').map((slot) => slot.item);
  assert.deepEqual(lying.filter((item) => item !== 'steelGirder').sort(), wanted.sort());
});

// --- Retarder le chantier ------------------------------------------------------------

test('le lot défectueux fait perdre un trajet, sans accuser personne', () => {
  const { game, notices } = createGame(['ana', 'bob', 'cleo']);
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  game.buySabotage('bob', 'badBatch');
  const slot = SLOTS.find((item) => item.kind === 'girder' && item.span === 0);
  assert.ok(slot);
  takeFrom(game, 'steel', 'ana', 'steelGirder');
  walkTo(game, 'ana', -14, -1);
  press(game, 'ana', 'use');
  assert.equal(game.state.filledSlots.length, 0);
  assert.ok(notices.some((notice) => notice.to === 'ana' && notice.text.includes('Trop court')));
});

test('sans plans, on ne pose rien, sauf à côté d’un chef de chantier', () => {
  const { game, privates } = createGame(['ana', 'bob', 'cleo']);
  game.setJob('ana', 'mechanic');
  game.setJob('bob', 'mechanic');
  game.setJob('cleo', 'foreman');
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  // Bob gagne de quoi payer en travaillant.
  const slot = SLOTS.find((item) => item.kind === 'girder' && item.span === 0);
  assert.ok(slot);
  fetchAndPlace(game, 'bob', slot);
  game.buySabotage('bob', 'cancelled');
  assert.equal(game.state.plansHidden, true);
  walkTo(game, 'cleo', -28, 0);
  takeFrom(game, 'steel', 'ana', 'steelGirder');
  walkTo(game, 'ana', -14, 1);
  run(game, 0.2);
  assert.equal(privates.get('ana')?.usePrompt, null);
  assert.match(privates.get('ana')?.hint ?? '', /chef/);
  walkTo(game, 'cleo', -17, 0);
  run(game, 0.2);
  assert.match(privates.get('ana')?.usePrompt ?? '', /poser/);
});

test('la pendule avance une seule fois par jour, le savon fait tomber', () => {
  const { game, privates } = createGame(['ana', 'bob', 'cleo']);
  for (const id of ['ana', 'bob', 'cleo']) game.setJob(id, 'mechanic');
  for (const id of ['ana', 'bob', 'cleo']) game.toggleReady(id);
  walkTo(game, 'bob', -25, 0);
  game.buySabotage('bob', 'soap');
  assert.equal(game.state.puddles.length, 1);
  walkTo(game, 'ana', -21, 0);
  game.setIntent('ana', { ...IDLE_INTENT, moveX: -1 });
  let slipped = false;
  for (let i = 0; i < 90; i++) {
    game.step();
    slipped ||= game.frame.poses.ana === 'flail';
  }
  assert.ok(slipped);
  assert.ok((privates.get('bob')?.money ?? 0) < 4, 'pas assez pour la pendule');
  const before = game.frame.timeLeft ?? 0;
  game.buySabotage('bob', 'clock');
  assert.ok(before - (game.frame.timeLeft ?? 0) < 2);
});

test('au camp : le trampoline rebondit, le but compte, le vestiaire habille', () => {
  const { game, states } = createGame(['ana']);
  const stand = JOB_STANDS.find((item) => item.job === 'inspector');
  assert.ok(stand);
  walkTo(game, 'ana', stand.x, stand.z + 1, 0.3);
  press(game, 'ana', 'use');
  assert.equal(game.state.people[0]?.job, 'inspector');
  const { trampoline } = PLAYGROUND;
  walkTo(game, 'ana', trampoline.x, trampoline.z, 0.6);
  let highest = 0;
  for (let i = 0; i < 90; i++) {
    game.step();
    highest = Math.max(highest, game.frame.transforms.find(([id]) => id === 'ana')?.[2] ?? 0);
  }
  assert.ok(highest > 4, `rebond trop mou : ${highest}`);
  // Le ballon part plein ouest, vers le but.
  walkTo(game, 'ana', -42, 4.2);
  walkTo(game, 'ana', -49, 4.2);
  walkTo(game, 'ana', -51.5, 6.8, 0.2);
  game.setIntent('ana', { ...IDLE_INTENT, moveX: -1 });
  run(game, 5);
  assert.ok(states.some((state) => state.goals > 0), 'but !');
});
