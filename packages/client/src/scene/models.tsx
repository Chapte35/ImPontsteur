import { JOBS } from '@pont/shared';
import type { JobId } from '@pont/shared';
import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Euler, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { ReactNode } from 'react';
import type { BufferGeometry, Material, Object3D } from 'three';

const PROPS_URL = '/models/props.glb';
export const ANIMATIONS_URL = '/models/animations.glb';
/** Un ouvrier par métier, plus le patron de la taverne. Fabriqués par tools/build-workers.mjs. */
export type WorkerId = JobId | 'barkeeper';
const WORKERS: readonly WorkerId[] = [...JOBS.map(({ id }) => id), 'barkeeper'];
export const workerUrl = (worker: WorkerId): string => `/models/workers/${worker}.glb`;

/** Fichiers non compressés : inutile d'aller chercher un décodeur sur un CDN. */
export const useModel = (url: string) => useGLTF(url, false, false);

for (const url of [PROPS_URL, ANIMATIONS_URL, ...WORKERS.map(workerUrl)]) useGLTF.preload(url, false, false);

export function enableShadows(object: Object3D, castShadow = true): void {
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.castShadow = castShadow;
    child.receiveShadow = true;
    if (child.material instanceof MeshStandardMaterial) {
      child.material.roughness = 0.85;
      child.material.metalness = 0;
    }
  });
}

function findProp(scene: Object3D, name: string): Object3D {
  // Le chargeur renomme les doublons, mais garde le nom d'origine dans userData.
  const prop = scene.children.find((child) => (child.userData.name ?? child.name) === name);
  if (!prop) throw new Error(`Modèle absent de props.glb : ${name}`);
  return prop;
}

/** Copie indépendante d'un décor du pack. */
export function useProp(name: string, castShadow = true): Object3D {
  const { scene } = useModel(PROPS_URL);
  return useMemo(() => {
    const copy = findProp(scene, name).clone();
    enableShadows(copy, castShadow);
    return copy;
  }, [scene, name, castShadow]);
}

interface PropProps {
  name: string;
  position?: [number, number, number];
  rotation?: number;
  scale?: number;
  castShadow?: boolean;
}

export function Prop({ name, position, rotation = 0, scale = 1, castShadow = true }: PropProps) {
  const object = useProp(name, castShadow);
  return (
    <group position={position} rotation-y={rotation} scale={scale}>
      <primitive object={object} />
    </group>
  );
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
}

/** Beaucoup d'exemplaires du même décor en un seul appel de rendu. */
interface PropFieldProps {
  name: string;
  placements: Placement[];
  castShadow?: boolean;
  /** Couleur multipliée sur le modèle : neige, automne, coucher de soleil. */
  tint?: string;
}

export function PropField({ name, placements, castShadow = true, tint = '#ffffff' }: PropFieldProps) {
  const { scene } = useModel(PROPS_URL);
  const source = useMemo((): { geometry: BufferGeometry; material: Material } => {
    const prop = findProp(scene, name);
    prop.updateWorldMatrix(true, true);
    let mesh: Mesh | null = null;
    prop.traverse((child) => {
      if (child instanceof Mesh) mesh ??= child;
    });
    const found = mesh as Mesh | null;
    if (!found) throw new Error(`Aucune géométrie dans ${name}`);
    const toProp = new Matrix4().copy(prop.matrixWorld).invert().multiply(found.matrixWorld);
    const original = Array.isArray(found.material) ? found.material[0] : found.material;
    if (!original) throw new Error(`Aucun matériau dans ${name}`);
    const material = original.clone() as Material;
    if (material instanceof MeshStandardMaterial) material.color.set(tint);
    return { geometry: (found.geometry as BufferGeometry).clone().applyMatrix4(toProp), material };
  }, [scene, name, tint]);

  return (
    <InstancedField geometry={source.geometry} placements={placements} castShadow={castShadow}>
      <primitive object={source.material} attach="material" />
    </InstancedField>
  );
}

interface InstancedFieldProps {
  geometry: BufferGeometry;
  placements: Placement[];
  castShadow?: boolean;
  /** Le matériau. */
  children: ReactNode;
}

export function InstancedField({ geometry, placements, castShadow = true, children }: InstancedFieldProps) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    placements.forEach(({ x, y, z, rotation, scale }, i) => {
      mesh.setMatrixAt(
        i,
        new Matrix4().compose(
          new Vector3(x, y, z),
          new Quaternion().setFromEuler(new Euler(0, rotation, 0)),
          new Vector3(scale, scale, scale),
        ),
      );
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements]);

  if (placements.length === 0) return null;
  return (
    <instancedMesh
      key={placements.length}
      ref={ref}
      args={[geometry, undefined, placements.length]}
      castShadow={castShadow}
      receiveShadow
    >
      {children}
    </instancedMesh>
  );
}
