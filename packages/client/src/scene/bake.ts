import { BufferAttribute, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Paint = MeshStandardMaterial | MeshBasicMaterial;

/** Pièces de même signature, en attente de fusion. */
interface Batch {
  paint: Paint;
  model: Mesh;
  parts: BufferGeometry[];
}

/** Deux surfaces de même signature se dessinent ensemble : la couleur, elle, passe dans les sommets. */
function signatureOf(mesh: Mesh, paint: Paint): string {
  const look = paint instanceof MeshStandardMaterial ? `${paint.roughness}:${paint.metalness}:${paint.flatShading}` : 'uni';
  return [look, paint.map?.uuid ?? '', paint.side, mesh.castShadow, mesh.receiveShadow].join('|');
}

/** Ce qui est transparent, lumineux ou peint face par face garde son propre dessin. */
function paintOf(material: Material | Material[]): Paint | null {
  if (Array.isArray(material) || material.transparent) return null;
  if (material instanceof MeshBasicMaterial) return material;
  return material instanceof MeshStandardMaterial && material.emissive.getHex() === 0 ? material : null;
}

function prepare(source: BufferGeometry, paint: Paint, matrix: Matrix4): BufferGeometry {
  const geometry = source.clone();
  const count = geometry.getAttribute('position').count;
  const original = paint.vertexColors ? geometry.getAttribute('color') : undefined;
  const { r, g, b } = paint.color;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors.set([r * (original?.getX(i) ?? 1), g * (original?.getY(i) ?? 1), b * (original?.getZ(i) ?? 1)], i * 3);
  }
  // Seuls les attributs communs à toutes les pièces survivent, sinon la fusion est refusée.
  const kept = new Set(['position', 'normal', ...(paint.map ? ['uv'] : [])]);
  for (const name of Object.keys(geometry.attributes)) if (!kept.has(name)) geometry.deleteAttribute(name);
  geometry.morphAttributes = {};
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  if (!geometry.index) geometry.setIndex(new BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1));
  return geometry.applyMatrix4(matrix);
}

/**
 * Fond un décor immobile en quelques gros blocs : une carte graphique préfère dix objets lourds à trois cents
 * petits, et celle d'un téléphone encore plus. Retourne null si une pièce ne se laisse pas fondre.
 */
export function bake(root: Object3D): Mesh[] | null {
  root.updateWorldMatrix(true, true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const batches = new Map<string, Batch>();
  let isBakeable = true;
  root.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const paint = paintOf(child.material as Material | Material[]);
    if (!paint) {
      isBakeable = false;
      return;
    }
    const key = signatureOf(child, paint);
    const batch: Batch = batches.get(key) ?? { paint, model: child, parts: [] };
    batches.set(key, batch);
    batch.parts.push(prepare(child.geometry as BufferGeometry, paint, new Matrix4().multiplyMatrices(toRoot, child.matrixWorld)));
  });
  if (!isBakeable) return null;
  return [...batches.values()].map(({ paint, model, parts }) => {
    const material = paint.clone();
    material.vertexColors = true;
    material.color.set('#ffffff');
    const mesh = new Mesh(mergeGeometries(parts), material);
    for (const part of parts) part.dispose();
    mesh.castShadow = model.castShadow;
    mesh.receiveShadow = model.receiveShadow;
    return mesh;
  });
}
