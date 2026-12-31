import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, mock, test } from 'node:test';
import { DEFAULT_MATCH_SETTINGS, IDLE_INTENT, MATCH, MATCH_OPTIONS, MATCH_OPTION_IDS, PHOTO, PHYSICS, getLevel, impostorCount, parseClientMessage, withOption } from '@pont/shared';
import type { BlueprintId, PrivateState } from '@pont/shared';
import { Game } from '../src/game';
import { MatchLog } from '../src/match-log';
import type { MatchRecord } from '../src/match-log';
import { Seats } from '../src/seats';

before(() => Game.load());

const nothing = (): void => undefined;

interface Harness {
  game: Game;
  privates: Map<string, PrivateState>;
  records: MatchRecord[];
}

/** Hasard figé : à trois, l'imposteur est toujours bob. */
function createGame(players: string[], blueprint: BlueprintId = 'steel'): Harness {
  const privates = new Map<string, PrivateState>();
  const records: MatchRecord[] = [];
  const game = new Game(
    {
      stateChanged: nothing,
      entitiesChanged: nothing,
      privateChanged: (id, state) => privates.set(id, state),
      fx: nothing,
      announce: nothing,
      notice: nothing,
      matchEnded: (record) => records.push(record),
    },
    () => 0.5,
    blueprint,
    'medium',
  );
  for (const name of players) game.addPlayer(name, name);
  return { game, privates, records };
}

const readyAll = (game: Game): void => {
  for (const { id, npc } of game.state.people) if (!npc) game.toggleReady(id);
};

/** Lance le convoi sur un pont vide : il finit forcément à l'eau. */
function sinkConvoy(game: Game): void {
  readyAll(game);
  for (let i = 0; i < 60 * PHYSICS.tickRate && game.state.phase === 'test'; i++) game.step();
  assert.equal(game.state.crossings.at(-1), false);
}

function skipVote(game: Game): void {
  for (let i = 0; i < 60 * PHYSICS.tickRate && game.state.phase === 'vote'; i++) game.step();
  assert.equal(game.state.phase, 'build');
}

const TRIO = ['ana', 'bob', 'cleo'];

test('deux convois à l’eau ferment le chantier au bénéfice de l’imposteur', () => {
  const { game, privates, records } = createGame(TRIO);
  readyAll(game);
  sinkConvoy(game);
  assert.equal(game.state.phase, 'vote', 'un seul convoi coulé ne finit pas la partie');
  assert.match(game.state.clue ?? '', /pas fini/, 'rien n’était fixé, donc personne n’est montré du doigt');
  skipVote(game);
  for (let i = 0; i < 10; i++) game.step();
  assert.equal(privates.get('bob')?.money, 2 + MATCH.sunkPrize);
  assert.equal(game.state.clue, null, 'l’indice ne survit pas à la nuit');
  sinkConvoy(game);
  assert.equal(game.state.phase, 'result');
  assert.equal(game.state.day, 2);
  assert.equal(game.state.result?.winner, 'impostors');

  const [record] = records;
  assert.equal(records.length, 1);
  assert.deepEqual(record?.days.map(({ hasCrossed }) => hasCrossed), [false, false]);
  assert.equal(record?.impostors, 1);
  assert.deepEqual(record?.days[0]?.votes, { right: 0, wrong: 0, blank: 3 });
  for (const name of TRIO) assert.ok(!JSON.stringify(record).includes(name), 'le journal ne contient aucun nom');
});

test('avec l’ancienne règle, on va jusqu’au dernier convoi', () => {
  const { game, privates } = createGame(TRIO);
  game.setup('rule', 'last');
  assert.equal(game.state.settings.rule, 'last');
  readyAll(game);
  sinkConvoy(game);
  assert.equal(game.state.clue, null);
  skipVote(game);
  for (let i = 0; i < 10; i++) game.step();
  assert.equal(privates.get('bob')?.money, 2);
  sinkConvoy(game);
  assert.equal(game.state.phase, 'vote');
});

test('sans imposteur, deux échecs n’arrêtent pas l’apprentissage', () => {
  const { game } = createGame(['ana']);
  readyAll(game);
  sinkConvoy(game);
  skipVote(game);
  sinkConvoy(game);
  assert.equal(game.state.phase, 'vote');
});

test('les réglages changent vraiment la partie, et seulement au camp', () => {
  const normal = createGame(TRIO).game;
  readyAll(normal);
  const { game, privates } = createGame(TRIO);
  game.setup('dayLength', 'long');
  game.setup('wallet', 'rich');
  assert.equal(game.state.settings.dayLength, 'long');
  readyAll(game);
  for (let i = 0; i < 10; i++) game.step();
  assert.ok((game.frame.timeLeft ?? 0) > (normal.frame.timeLeft ?? 0) * 1.35);
  assert.equal(privates.get('bob')?.money, 5);
  game.setup('rule', 'last');
  assert.equal(game.state.settings.rule, 'every', 'trop tard, la partie a commencé');
});

test('le premier choix de chaque réglage est celui par défaut, et un choix inconnu ne change rien', () => {
  for (const option of MATCH_OPTION_IDS) {
    const { choices } = MATCH_OPTIONS[option];
    assert.equal(DEFAULT_MATCH_SETTINGS[option], choices[0].id);
    for (const { id } of choices) assert.equal(withOption(DEFAULT_MATCH_SETTINGS, option, id)[option], id);
    assert.deepEqual(withOption(DEFAULT_MATCH_SETTINGS, option, 'nimporte-quoi'), DEFAULT_MATCH_SETTINGS);
  }
});

test('jamais de majorité de traîtres', () => {
  for (const choice of ['auto', 'one', 'two'] as const) {
    for (let players = 1; players <= 8; players++) {
      const count = impostorCount(choice, players);
      assert.ok(players < 3 ? count === 0 : count >= 1 && count * 2 < players, `${choice} à ${players} : ${count}`);
    }
  }
});

test('un absent garde sa place et ne bloque pas les autres', () => {
  const { game } = createGame(TRIO);
  readyAll(game);
  game.setAway('cleo', true);
  assert.equal(game.state.people.find(({ id }) => id === 'cleo')?.away, true);
  game.toggleReady('ana');
  game.toggleReady('bob');
  assert.equal(game.state.phase, 'test', 'on n’attend pas quelqu’un qui est dans un tunnel');
  game.setAway('cleo', false);
  assert.equal(game.state.people.find(({ id }) => id === 'cleo')?.away, false);
});

test('le même jeton retrouve la même place, jusqu’à la fin du délai', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const expired: string[] = [];
  const seats = new Seats((id) => expired.push(id));
  const { id } = seats.claim('jeton-a');
  assert.notEqual(seats.claim('jeton-b').id, id);
  seats.leave(id, 1000);
  mock.timers.tick(900);
  assert.deepEqual(seats.claim('jeton-a'), { id, isReturning: true });
  mock.timers.tick(5000);
  assert.deepEqual(expired, [], 'revenu à temps');
  seats.leave(id, 1000);
  mock.timers.tick(1000);
  assert.deepEqual(expired, [id]);
  assert.equal(seats.claim('jeton-a').isReturning, false);
  mock.timers.reset();
});

test('le protocole refuse un jeton ou un réglage fantaisiste', () => {
  assert.equal(parseClientMessage('{"type":"join","name":"Ana"}'), null);
  assert.equal(parseClientMessage('{"type":"join","name":"Ana","token":"court"}'), null);
  assert.equal(parseClientMessage('{"type":"setup","setting":"gravity","choice":"moon"}'), null);
  assert.equal(parseClientMessage('{"type":"setup","setting":"rule","choice":"triche"}'), null);
  assert.deepEqual(parseClientMessage('{"type":"setup","setting":"rule","choice":"last"}'), { type: 'setup', setting: 'rule', choice: 'last' });
  assert.equal(parseClientMessage('{"type":"photo","image":"javascript:alert(1)"}'), null);
  assert.equal(parseClientMessage(`{"type":"photo","image":"data:image/jpeg;base64,${'A'.repeat(PHOTO.maxLength)}"}`), null);
});

test('le journal ajoute une ligne lisible par partie', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'pont-')), 'data', 'matches.jsonl');
  const { game, records } = createGame(TRIO);
  readyAll(game);
  sinkConvoy(game);
  skipVote(game);
  sinkConvoy(game);
  const log = new MatchLog(path);
  for (const record of [...records, ...records]) log.append(record);
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  assert.equal(lines.length, 2);
  assert.equal((JSON.parse(lines[0] ?? '{}') as MatchRecord).winner, 'impostors');
});

/** Amène quelqu'un à un endroit, puis lui fait garder la touche « utiliser » enfoncée. */
function holdAt(game: Game, id: string, x: number, z: number): void {
  for (let i = 0; i < 40 * PHYSICS.tickRate; i++) {
    const [, px = 0, , pz = 0] = game.frame.transforms.find(([entityId]) => entityId === id) ?? [id];
    const distance = Math.hypot(x - px, z - pz);
    if (distance < 0.3) break;
    const speed = Math.min(1, distance) / distance;
    game.setIntent(id, { ...IDLE_INTENT, moveX: (x - px) * speed, moveZ: (z - pz) * speed });
    game.step();
  }
  game.setIntent(id, IDLE_INTENT);
  game.step();
  game.setIntent(id, { ...IDLE_INTENT, use: true });
}

const [WINCH_A, WINCH_B] = getLevel('stone').stations.filter(({ kind }) => kind === 'winch').map(({ position }) => position);

for (const [name, second] of [['le même treuil', WINCH_A], ['chacun son treuil', WINCH_B]] as const) {
  test(`à deux, la pile remonte : ${name}`, () => {
    assert.ok(WINCH_A && second);
    const { game } = createGame(['ana', 'bob'], 'stone');
    readyAll(game);
    holdAt(game, 'ana', WINCH_A.x - 1.3, WINCH_A.z);
    for (let i = 0; i < 60; i++) game.step();
    assert.equal(game.frame.piers[0], 0, 'seul, rien ne bouge');
    holdAt(game, 'bob', second.x, second.z + (second === WINCH_A ? 1.3 : -1.3));
    for (let i = 0; i < 6 * PHYSICS.tickRate; i++) game.step();
    assert.equal(game.frame.piers[0], 1);
  });
}

test('si le collègue a perdu la connexion, on finit le treuil sans lui', () => {
  assert.ok(WINCH_A);
  const { game } = createGame(['ana', 'bob'], 'stone');
  readyAll(game);
  game.setAway('bob', true);
  holdAt(game, 'ana', WINCH_A.x - 1.3, WINCH_A.z);
  for (let i = 0; i < 6 * PHYSICS.tickRate; i++) game.step();
  assert.equal(game.frame.piers[0], 1);
});
