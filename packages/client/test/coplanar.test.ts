import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLUEPRINTS, getLevel } from '@pont/shared';
import { assembleBridge, findClashes, loadProps } from './coplanar';

const props = await loadProps();

for (const { id, name } of BLUEPRINTS) {
  test(`${name} : aucune face superposée une fois le pont terminé`, () => {
    const clashes = findClashes(assembleBridge(getLevel(id), props));
    assert.deepEqual(clashes.map(({ owners, area }) => `${owners} (${area.toFixed(3)} m²)`), []);
  });
}
