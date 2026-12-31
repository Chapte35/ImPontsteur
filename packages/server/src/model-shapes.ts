import RAPIER from '@dimforge/rapier3d-compat';
import { readFileSync } from 'node:fs';
import type { Vec3 } from '@pont/shared';

/**
 * Hitbox tirées des modèles affichés, plutôt que de boîtes estimées à l'œil : ce qu'on voit est ce
 * qui bloque. On passe entre les pieds d'un échafaudage, et on ne bute plus contre l'air.
 */

interface Gltf {
  nodes: Array<{ name: string; mesh?: number; children?: number[]; translation?: [number, number, number] }>;
  meshes: Array<{ primitives: Array<{ attributes: { POSITION: number }; indices?: number }> }>;
  accessors: Array<{ bufferView: number; byteOffset?: number; componentType: number; count: number }>;
  bufferViews: Array<{ byteOffset?: number; byteStride?: number }>;
}

interface Model {
  vertices: Float32Array;
  indices: Uint32Array;
}

const PROPS_URL = new URL('../../client/public/models/props.glb', import.meta.url);
const JSON_START = 20;
const CHUNK_HEADER = 8;
const UINT8 = 5121;
const UINT16 = 5123;

class PropLibrary {
  private readonly gltf: Gltf;
  private readonly data: Buffer;
  private readonly models = new Map<string, Model>();

  constructor(url: URL) {
    const file = readFileSync(url);
    const jsonLength = file.readUInt32LE(12);
    this.gltf = JSON.parse(file.subarray(JSON_START, JSON_START + jsonLength).toString()) as Gltf;
    this.data = file.subarray(JSON_START + jsonLength + CHUNK_HEADER);
  }

  get(name: string): Model {
    const known = this.models.get(name);
    if (known) return known;
    const root = this.gltf.nodes.findIndex((node) => node.name === name);
    if (root === -1) throw new Error(`Modèle absent de props.glb : ${name}`);
    const vertices: number[] = [];
    const indices: number[] = [];
    this.collect(root, { x: 0, y: 0, z: 0 }, vertices, indices);
    const model = { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
    this.models.set(name, model);
    return model;
  }

  private collect(nodeIndex: number, origin: Vec3, vertices: number[], indices: number[]): void {
    const node = this.gltf.nodes[nodeIndex];
    if (!node) return;
    const [dx = 0, dy = 0, dz = 0] = node.translation ?? [];
    const at = { x: origin.x + dx, y: origin.y + dy, z: origin.z + dz };
    for (const { attributes, indices: indexAccessor } of this.gltf.meshes[node.mesh ?? -1]?.primitives ?? []) {
      const first = vertices.length / 3;
      const { offset, stride, count } = this.layout(attributes.POSITION, 12);
      for (let i = 0; i < count; i++) {
        const start = offset + i * stride;
        vertices.push(this.data.readFloatLE(start) + at.x, this.data.readFloatLE(start + 4) + at.y, this.data.readFloatLE(start + 8) + at.z);
      }
      if (indexAccessor === undefined) for (let i = 0; i < count; i++) indices.push(first + i);
      else indices.push(...this.readIndices(indexAccessor).map((index) => first + index));
    }
    for (const child of node.children ?? []) this.collect(child, at, vertices, indices);
  }

  private readIndices(accessorIndex: number): number[] {
    const type = this.gltf.accessors[accessorIndex]?.componentType;
    const size = type === UINT8 ? 1 : type === UINT16 ? 2 : 4;
    const { offset, stride, count } = this.layout(accessorIndex, size);
    return Array.from({ length: count }, (_, i) => this.data.readUIntLE(offset + i * stride, size));
  }

  private layout(accessorIndex: number, tightStride: number): { offset: number; stride: number; count: number } {
    const accessor = this.gltf.accessors[accessorIndex];
    const view = this.gltf.bufferViews[accessor?.bufferView ?? -1];
    if (!accessor || !view) throw new Error('props.glb : données de géométrie manquantes');
    return { offset: (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0), stride: view.byteStride ?? tightStride, count: accessor.count };
  }
}

const library = new PropLibrary(PROPS_URL);

function scaled({ vertices }: Model, scale: Vec3, offsetY: number, rotation = 0): Float32Array {
  const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
  const result = new Float32Array(vertices.length);
  for (let i = 0; i < vertices.length; i += 3) {
    const [x = 0, y = 0, z = 0] = vertices.subarray(i, i + 3);
    result[i] = (x * cos + z * sin) * scale.x;
    result[i + 1] = y * scale.y + offsetY;
    result[i + 2] = (z * cos - x * sin) * scale.z;
  }
  return result;
}

/** Surface exacte du modèle, pour ce qui ne bouge pas. L'origine est au sol. */
export function exactShape(name: string, scale: number): RAPIER.ColliderDesc {
  const model = library.get(name);
  return RAPIER.ColliderDesc.trimesh(scaled(model, { x: scale, y: scale, z: scale }, 0), model.indices);
}

/** Enveloppe du modèle, pour ce qui se bouscule. */
export function hullShape(name: string, scale: Vec3, offsetY: number, rotation = 0): RAPIER.ColliderDesc {
  const hull = RAPIER.ColliderDesc.convexHull(scaled(library.get(name), scale, offsetY, rotation));
  if (!hull) throw new Error(`Enveloppe impossible pour ${name}`);
  return hull;
}
