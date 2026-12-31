import { readFileSync } from 'node:fs';
import { FURNITURE, PIER_SIZE } from '@pont/shared';
import type { ItemId, Level, Vec3 } from '@pont/shared';
import { BoxGeometry, Box3, Group, Matrix4, Mesh, Vector3 } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getPieceGeometry, isDrawnItem } from '../src/scene/piece-geometry';

/** Décor du pack, sans ses textures : Node ne sait pas décoder d'images, et la forme suffit. */
export async function loadProps(): Promise<Group> {
  const glb = readFileSync(new URL('../public/models/props.glb', import.meta.url));
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString()) as Record<string, unknown> & { meshes: Array<{ primitives: Array<Record<string, unknown>> }> };
  for (const key of ['images', 'textures', 'samplers', 'materials']) delete gltf[key];
  for (const { primitives } of gltf.meshes) for (const primitive of primitives) delete primitive.material;
  let json = JSON.stringify(gltf);
  while (Buffer.byteLength(json) % 4 !== 0) json += ' ';
  const text = Buffer.from(json);
  const binary = glb.subarray(20 + jsonLength);
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + text.length + binary.length, 8);
  header.writeUInt32LE(text.length, 12);
  header.write('JSON', 16);
  const bytes = new Uint8Array(Buffer.concat([header, text, binary]));
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '');
  scene.updateMatrixWorld(true);
  return scene;
}

export interface Triangle {
  points: [Vector3, Vector3, Vector3];
  normal: Vector3;
  /** Ce qui se verrait scintiller : deux faces de même teinte peuvent se superposer sans gêner personne. */
  look: string;
  owner: string;
}

function trianglesOf(geometry: BufferGeometry, matrix: Matrix4, owner: string): Triangle[] {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const { index } = geometry;
  const count = index ? index.count : position.count;
  const result: Triangle[] = [];
  for (let i = 0; i < count; i += 3) {
    const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k)) as [number, number, number];
    const points = ids.map((id) => new Vector3().fromBufferAttribute(position, id).applyMatrix4(matrix)) as Triangle['points'];
    const normal = new Vector3().subVectors(points[1], points[0]).cross(new Vector3().subVectors(points[2], points[0]));
    if (normal.length() < 1e-7) continue;
    normal.normalize();
    const look = color ? [color.getX(ids[0]), color.getY(ids[0]), color.getZ(ids[0])].map((v) => v.toFixed(2)).join() : owner;
    result.push({ points, normal, look, owner });
  }
  return result;
}

/** Un meuble encastré, placé exactement comme `Furniture` dans BridgeParts. */
function furnitureTriangles(props: Group, item: ItemId, size: Vec3, center: Vec3, owner: string): Triangle[] {
  const spec = FURNITURE[item];
  const source = props.children.find((child: Object3D) => (child.userData.name ?? child.name) === spec?.model);
  if (!spec || !source) throw new Error(`Meuble introuvable : ${item}`);
  const root = new Group();
  root.position.set(center.x, center.y + size.y / 2 - spec.top * spec.scaleY, center.z);
  root.scale.set(size.x / spec.x, spec.scaleY, size.z / spec.z);
  const turned = new Group();
  turned.rotation.y = spec.rotation;
  turned.add(source.clone());
  root.add(turned);
  root.updateMatrixWorld(true);
  const result: Triangle[] = [];
  root.traverse((child) => {
    if (child instanceof Mesh) result.push(...trianglesOf(child.geometry as BufferGeometry, child.matrixWorld, owner));
  });
  return result;
}

/** Toutes les faces d'un pont terminé, piles comprises. */
export function assembleBridge(level: Level, props: Group): Triangle[] {
  const pieces = level.slots.flatMap(({ item, size, center, id }) =>
    isDrawnItem(item)
      ? trianglesOf(getPieceGeometry(item, size), new Matrix4().makeTranslation(center.x, center.y, center.z), id)
      : furnitureTriangles(props, item, size, center, id),
  );
  const caps = level.blueprint.hasPiers
    ? level.pierXs.flatMap((x) => trianglesOf(new BoxGeometry(PIER_SIZE.x, 0.42, PIER_SIZE.z + 0.4), new Matrix4().makeTranslation(x, -0.21, 0), `pile-${x}`))
    : [];
  return [...pieces, ...caps];
}

/** Sous cet écart, la carte graphique hésite entre deux faces vues de loin. */
const MIN_GAP = 0.004;
const MIN_AREA = 0.004;

/** Aire commune de deux triangles d'un même plan (découpage de Sutherland-Hodgman). */
function sharedArea(a: Triangle, b: Triangle): number {
  let polygon: Vector3[] = [...a.points];
  for (let i = 0; i < 3 && polygon.length > 0; i++) {
    const from = b.points[i] as Vector3;
    const inward = new Vector3().subVectors(b.points[(i + 1) % 3] as Vector3, from);
    inward.crossVectors(b.normal, inward);
    const side = (p: Vector3): number => new Vector3().subVectors(p, from).dot(inward);
    const next: Vector3[] = [];
    polygon.forEach((p, k) => {
      const q = polygon[(k + 1) % polygon.length] as Vector3;
      const [sp, sq] = [side(p), side(q)];
      if (sp >= 0) next.push(p);
      if (sp * sq < 0) next.push(new Vector3().lerpVectors(p, q, sp / (sp - sq)));
    });
    polygon = next;
  }
  const [origin, ...rest] = polygon;
  if (!origin) return 0;
  const sum = new Vector3();
  for (let i = 0; i + 1 < rest.length; i++) {
    sum.add(new Vector3().subVectors(rest[i] as Vector3, origin).cross(new Vector3().subVectors(rest[i + 1] as Vector3, origin)));
  }
  return sum.length() / 2;
}

export interface Clash {
  owners: string;
  at: Vector3;
  area: number;
  normal: Vector3;
}

/** Paires de faces orientées pareil, presque au même endroit, et de couleurs différentes : elles scintillent. */
export function findClashes(triangles: readonly Triangle[]): Clash[] {
  const buckets = new Map<string, Array<{ triangle: Triangle; box: Box3; depth: number }>>();
  for (const triangle of triangles) {
    const { normal, points } = triangle;
    const depth = normal.dot(points[0]);
    const key = [normal.x, normal.y, normal.z].map((v) => Math.round(v * 50)).join();
    const entry = { triangle, box: new Box3().setFromPoints(points).expandByScalar(MIN_GAP), depth };
    buckets.get(key)?.push(entry) ?? buckets.set(key, [entry]);
  }
  const clashes = new Map<string, Clash>();
  for (const entries of buckets.values()) {
    entries.sort((a, b) => a.depth - b.depth);
    entries.forEach((a, i) => {
      for (let k = i + 1; k < entries.length; k++) {
        const b = entries[k];
        if (!b || b.depth - a.depth > MIN_GAP) break;
        if (a.triangle.look === b.triangle.look || !a.box.intersectsBox(b.box)) continue;
        const area = sharedArea(a.triangle, b.triangle);
        if (area < MIN_AREA) continue;
        const owners = [a.triangle.owner, b.triangle.owner].sort().join(' / ');
        const known = clashes.get(owners);
        if (known) known.area += area;
        else clashes.set(owners, { owners, at: a.box.getCenter(new Vector3()), area, normal: a.triangle.normal });
      }
    });
  }
  return [...clashes.values()].sort((a, b) => b.area - a.area);
}
