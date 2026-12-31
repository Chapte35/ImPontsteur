import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getLevel } from '@pont/shared';

interface Gltf {
  nodes: Array<{ name: string; mesh?: number }>;
  meshes: Array<{ primitives: Array<{ attributes: { POSITION: number } }> }>;
  accessors: Array<{ min: number[]; max: number[] }>;
}

/** Partie JSON d'un fichier .glb. */
function readGltf(url: URL): Gltf {
  const file = readFileSync(url);
  return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as Gltf;
}

// Deux packs peuvent avoir un modèle du même nom : c'est arrivé au banc, dessiné cinq fois trop grand.
test('décor : la hauteur dessinée est celle qui arrête les joueurs', () => {
  const { nodes, meshes, accessors } = readGltf(new URL('../../client/public/models/props.glb', import.meta.url));
  for (const { model, size, scale } of getLevel('steel').decor) {
    if (model === 'ball') continue;
    const mesh = nodes.find((node) => node.name === model)?.mesh;
    assert.ok(mesh !== undefined, `${model} est absent de props.glb`);
    const boxes = (meshes[mesh]?.primitives ?? []).map(({ attributes }) => accessors[attributes.POSITION]);
    const top = Math.max(...boxes.map((box) => box?.max[1] ?? 0));
    const bottom = Math.min(...boxes.map((box) => box?.min[1] ?? 0));
    assert.ok(Math.abs(top - bottom - size.y / scale) < 0.05, `${model} : ${top - bottom} dessiné, ${size.y / scale} en collision`);
  }
});
