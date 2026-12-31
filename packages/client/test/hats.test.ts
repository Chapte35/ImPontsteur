import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { BufferAttribute, BufferGeometry } from 'three';
import { HAT_SEAT, cavityOf, tuckHair } from '../src/scene/hats';
import type { HatId } from '../src/scene/hats';

const WORKERS = new URL('../public/models/workers/', import.meta.url);

interface Gltf {
  nodes: Array<{ name: string; mesh?: number }>;
  meshes: Array<{ primitives: Array<{ attributes: { POSITION: number }; indices: number }> }>;
  accessors: Array<{ bufferView: number; byteOffset?: number; count: number }>;
  bufferViews: Array<{ byteOffset?: number; byteStride?: number }>;
}

/** Tête d'un ouvrier, dans la pose de repos. */
function readHead(file: string): BufferGeometry {
  const glb = readFileSync(new URL(file, WORKERS));
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString()) as Gltf;
  const data = glb.subarray(28 + jsonLength);
  const primitive = gltf.meshes[gltf.nodes.find((node) => node.name === 'Head')?.mesh ?? -1]?.primitives[0];
  assert.ok(primitive, `${file} n'a pas de tête`);
  const locate = (index: number, tight: number) => {
    const accessor = gltf.accessors[index];
    const view = gltf.bufferViews[accessor?.bufferView ?? -1];
    assert.ok(accessor && view);
    return { start: (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0), stride: view.byteStride ?? tight, count: accessor.count };
  };
  const vertices = locate(primitive.attributes.POSITION, 12);
  const positions = new Float32Array(vertices.count * 3).map((_, i) => data.readFloatLE(vertices.start + Math.floor(i / 3) * vertices.stride + (i % 3) * 4));
  const triangles = locate(primitive.indices, 2);
  const indices = Array.from({ length: triangles.count }, (_, i) => data.readUInt16LE(triangles.start + i * triangles.stride));
  return new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setIndex(indices);
}

const SAMPLES = 6;

/** Points répartis sur chaque triangle : un sommet bien rangé n'empêche pas une arête de percer. */
function* surfacePoints(geometry: BufferGeometry): Generator<[number, number, number]> {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  assert.ok(index);
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) => index.getX(i + k));
    for (let a = 0; a <= SAMPLES; a++) {
      for (let b = 0; a + b <= SAMPLES; b++) {
        const weights = [a / SAMPLES, b / SAMPLES, (SAMPLES - a - b) / SAMPLES];
        const at = (axis: 0 | 1 | 2) => corners.reduce((sum, corner, k) => sum + position.getComponent(corner, axis) * (weights[k] ?? 0), 0);
        yield [at(0), at(1), at(2)];
      }
    }
  }
}

for (const file of readdirSync(WORKERS)) {
  for (const hat of ['helmet', 'toque'] as const satisfies readonly HatId[]) {
    test(`${file} : aucun cheveu ne traverse le couvre-chef (${hat})`, () => {
      const { radius, height } = cavityOf(hat);
      let worst = 0;
      for (const [x, y, z] of surfacePoints(tuckHair(readHead(file), hat))) {
        const rise = y - HAT_SEAT.y;
        // Le bord, épais de quelques centimètres, cache ce qui se passe juste à sa hauteur.
        if (rise > 0.03) worst = Math.max(worst, Math.hypot(x / radius, rise / height, (z - HAT_SEAT.z) / radius));
      }
      assert.ok(worst > 0.5, 'la tête remplit le chapeau');
      assert.ok(worst < 0.97, `dépasse à ${worst.toFixed(3)}`);
    });
  }
}
