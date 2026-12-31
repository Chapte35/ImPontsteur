import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { Object3D } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createHat, tuckHair } from './hats';
import type { HatId } from './hats';
import { enableShadows } from './models';

/** Géométries partagées entre tous les ouvriers. */
const MUG = {
  cup: new CylinderGeometry(0.2, 0.17, 0.44, 9),
  foam: new SphereGeometry(0.2, 9, 5).scale(1, 0.5, 1),
  handle: new TorusGeometry(0.12, 0.035, 6, 10),
};
const PIPE = {
  stem: new CylinderGeometry(0.035, 0.035, 0.6, 6),
  bowl: new CylinderGeometry(0.12, 0.08, 0.26, 8),
  ember: new CylinderGeometry(0.09, 0.09, 0.03, 8),
};
const HAMMER = { handle: new BoxGeometry(0.1, 0.9, 0.1), head: new BoxGeometry(0.26, 0.26, 0.56) };
const AXE_BLADE = new BoxGeometry(0.07, 0.42, 0.44);
const MAGNIFIER = { ring: new TorusGeometry(0.24, 0.05, 8, 18), handle: new BoxGeometry(0.09, 0.45, 0.09) };

/** Oriente un os pour que l'os suivant se trouve dans la direction donnée (repère du monde). */
export function aimBone(bone: Object3D, next: Object3D, direction: Vector3): void {
  const from = bone.getWorldPosition(new Vector3());
  const current = next.getWorldPosition(new Vector3()).sub(from).normalize();
  const turn = new Quaternion().setFromUnitVectors(current, direction);
  const parent = bone.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
  bone.updateWorldMatrix(false, true);
}

function createHammer(): Group {
  const hammer = new Group();
  const handle = new Mesh(HAMMER.handle, new MeshStandardMaterial({ color: '#8a5a2b' }));
  const head = new Mesh(HAMMER.head, new MeshStandardMaterial({ color: '#5b6670', metalness: 0.4, roughness: 0.4 }));
  handle.position.y = 0.3;
  head.position.y = 0.72;
  handle.castShadow = head.castShadow = true;
  hammer.add(handle, head);
  return hammer;
}

function createMagnifier(): Group {
  const magnifier = new Group();
  const material = new MeshStandardMaterial({ color: '#2f3a42' });
  const ring = new Mesh(MAGNIFIER.ring, material);
  const handle = new Mesh(MAGNIFIER.handle, material);
  ring.position.y = 0.62;
  handle.position.y = 0.2;
  magnifier.add(ring, handle);
  return magnifier;
}

function createMug(): Group {
  const mug = new Group();
  const cup = new Mesh(MUG.cup, new MeshStandardMaterial({ color: '#d9a441', roughness: 0.5 }));
  const foam = new Mesh(MUG.foam, new MeshStandardMaterial({ color: '#fffaf0' }));
  const handle = new Mesh(MUG.handle, new MeshStandardMaterial({ color: '#8a5a2b' }));
  foam.position.y = 0.26;
  handle.position.x = 0.24;
  cup.castShadow = true;
  mug.add(cup, foam, handle);
  return mug;
}

/** Pipe à gravats. Contenu : inconnu, probablement du ciment. */
function createPipe(): Group {
  const pipe = new Group();
  const stem = new Mesh(PIPE.stem, new MeshStandardMaterial({ color: '#6a4526' }));
  const bowl = new Mesh(PIPE.bowl, new MeshStandardMaterial({ color: '#8b8b86' }));
  const ember = new Mesh(PIPE.ember, new MeshBasicMaterial({ color: '#ff7a1a' }));
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.25;
  bowl.position.set(0, 0.1, 0.55);
  ember.position.set(0, 0.24, 0.55);
  pipe.add(stem, bowl, ember);
  return pipe;
}

/** Hache de bûcheron : le même manche, avec de plus mauvaises intentions. */
function createAxe(): Group {
  const axe = new Group();
  const handle = new Mesh(HAMMER.handle, new MeshStandardMaterial({ color: '#8a5a2b' }));
  const blade = new Mesh(AXE_BLADE, new MeshStandardMaterial({ color: '#cdd6dc', metalness: 0.5, roughness: 0.35 }));
  handle.position.y = 0.3;
  handle.scale.y = 1.25;
  blade.position.set(0, 0.76, 0.16);
  handle.castShadow = blade.castShadow = true;
  axe.add(handle, blade);
  return axe;
}

export interface Rig {
  root: Object3D;
  bones: Record<'head' | 'upperArmL' | 'lowerArmL' | 'handL' | 'upperArmR' | 'lowerArmR' | 'handR', Object3D>;
  hammer: Group;
  axe: Group;
  magnifier: Group;
  mug: Group;
  pipe: Group;
}

export interface Outfit {
  color: string;
  hat?: HatId;
}

/** Clone un personnage, le coiffe et lui met ses outils en main. */
export function createRig(source: Object3D, { color, hat = 'helmet' }: Outfit): Rig {
  const root = clone(source);
  enableShadows(root);
  root.updateWorldMatrix(true, true);
  const bone = (name: string): Object3D => {
    const found = root.getObjectByName(name);
    if (!found) throw new Error(`Os introuvable : ${name}`);
    return found;
  };

  root.traverse((child) => {
    if (!(child instanceof SkinnedMesh)) return;
    // La sphère englobante de la pose de repos ferait disparaître le perso en bord d'écran.
    child.frustumCulled = false;
    if (child.name === 'Head') child.geometry = tuckHair(child.geometry, hat);
  });
  const headwear = createHat(hat, color);
  root.add(headwear);
  headwear.updateWorldMatrix(true, true);
  bone('head').attach(headwear);

  const hammer = createHammer();
  const axe = createAxe();
  const magnifier = createMagnifier();
  const mug = createMug();
  const pipe = createPipe();
  mug.visible = pipe.visible = false;
  bone('handslotr').add(hammer, axe, magnifier, mug, pipe);
  return {
    root,
    hammer,
    axe,
    magnifier,
    mug,
    pipe,
    bones: {
      head: bone('head'),
      upperArmL: bone('upperarml'),
      lowerArmL: bone('lowerarml'),
      handL: bone('handl'),
      upperArmR: bone('upperarmr'),
      lowerArmR: bone('lowerarmr'),
      handR: bone('handr'),
    },
  };
}
