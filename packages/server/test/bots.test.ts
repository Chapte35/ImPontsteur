import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { BLUEPRINTS, PHYSICS } from '@pont/shared';
import type { BlueprintId, GameState } from '@pont/shared';
import { Game } from '../src/game';

before(() => Game.load());

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Un humain spectateur et des bots : la partie doit aller au bout toute seule. */
function playMatch(blueprint: BlueprintId, seed: number, bots: number): GameState {
  const silent = (): void => undefined;
  const game = new Game(
    { stateChanged: silent, entitiesChanged: silent, privateChanged: silent, fx: silent, announce: silent, notice: silent },
    seededRandom(seed),
    blueprint,
  );
  game.addPlayer('humain', 'Chap');
  for (let i = 0; i < bots; i++) game.addBot();
  game.toggleReady('humain');
  for (let i = 0; i < 15 * 60 * PHYSICS.tickRate && game.state.phase !== 'result'; i++) {
    game.step();
    if (i % 60 === 0 && game.state.phase === 'vote') game.vote('humain', null);
  }
  return game.state;
}

for (const { id, name } of BLUEPRINTS) {
  test(`${name} : les bots savent le construire, et la partie va au bout`, () => {
    const states = [3, 4, 5].map((seed) => playMatch(id, seed, 4));
    assert.ok(states.every((state) => state.result), 'chaque partie doit se terminer');
    assert.ok(
      states.some((state) => state.crossings.includes(true)),
      `aucun convoi n'est jamais passé : ${JSON.stringify(states.map((state) => state.crossings))}`,
    );
  });
}
