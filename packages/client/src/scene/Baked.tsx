import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Group, Material, Mesh } from 'three';
import { bake } from './bake';

/**
 * À mettre autour d'un décor qui ne bouge pas à l'intérieur (le groupe entier, lui, peut bouger).
 * Si le contenu change, changer aussi `key` : la cuisson n'a lieu qu'une fois.
 */
export function Baked({ children }: { children: ReactNode }) {
  const source = useRef<Group>(null);
  const [meshes, setMeshes] = useState<Mesh[] | null>(null);
  useLayoutEffect(() => {
    if (!source.current) return;
    const baked = bake(source.current);
    if (!baked) console.warn('Décor non fondu : une pièce est transparente, lumineuse ou à plusieurs matières.');
    setMeshes(baked);
    return () => {
      for (const { geometry, material } of baked ?? []) {
        geometry.dispose();
        (material as Material).dispose();
      }
    };
  }, []);
  return (
    <>
      <group ref={source} visible={meshes === null}>
        {children}
      </group>
      {meshes?.map((mesh) => <primitive key={mesh.uuid} object={mesh} />)}
    </>
  );
}
