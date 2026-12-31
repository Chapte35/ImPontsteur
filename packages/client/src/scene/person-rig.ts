import {
  Box3,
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
import { enableShadows } from './models';

/** Géométries partagées entre tous les ouvriers. Casque dimensionné pour une tête de largeur 1. */
const HELMET = {
  dome: new SphereGeometry(0.56, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  brim: new CylinderGeometry(0.63, 0.63, 0.06, 16),
  visor: new BoxGeometry(0.7, 0.05, 0.45),
  ridge: new BoxGeometry(0.14, 0.62, 0.98),
  band: new CylinderGeometry(0.56, 0.56, 0.2, 14),
  tube: new CylinderGeometry(0.58, 0.5, 0.62, 12),
  puff: new SphereGeometry(0.72, 10, 7).scale(1, 0.55, 1),
};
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

function createHelmet(color: string): Group {
  const helmet = new Group();
  const material = new MeshStandardMaterial({ color, roughness: 0.35 });
  const add = (mesh: Mesh, y: number, z = 0): void => {
    mesh.position.set(0, y, z);
    mesh.castShadow = true;
    helmet.add(mesh);
  };
  add(new Mesh(HELMET.dome, material), 0);
  add(new Mesh(HELMET.brim, material), 0.01);
  add(new Mesh(HELMET.visor, material), 0.02, 0.5);
  add(new Mesh(HELMET.ridge, material), 0.27);
  return helmet;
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

/** Toque de cuistot, avec un bandeau à la couleur du joueur : on doit toujours savoir qui c'est. */
function createToque(color: string): Group {
  const toque = new Group();
  const white = new MeshStandardMaterial({ color: '#fffaf0', roughness: 0.9 });
  const band = new Mesh(HELMET.band, new MeshStandardMaterial({ color, roughness: 0.6 }));
  const tube = new Mesh(HELMET.tube, white);
  const puff = new Mesh(HELMET.puff, white);
  band.position.y = 0.06;
  tube.position.y = 0.42;
  puff.position.y = 0.86;
  for (const mesh of [band, tube, puff]) mesh.castShadow = true;
  toque.add(band, tube, puff);
  return toque;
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
  hat?: 'helmet' | 'toque';
}

/** Clone un personnage, le coiffe d'un casque et lui met ses outils en main. */
export function createRig(source: Object3D, { color, hat = 'helmet' }: Outfit): Rig {
  const root = clone(source);
  enableShadows(root);
  root.updateWorldMatrix(true, true);
  const bone = (name: string): Object3D => {
    const found = root.getObjectByName(name);
    if (!found) throw new Error(`Os introuvable : ${name}`);
    return found;
  };

  // Le casque se cale sur le haut du crâne, quel que soit le personnage.
  const headBounds = new Box3();
  root.traverse((child) => {
    // La sphère englobante de la pose de repos ferait disparaître le perso en bord d'écran.
    if (child instanceof SkinnedMesh) child.frustumCulled = false;
    if (child instanceof Mesh && /_Head/.test(child.name)) {
      child.geometry.computeBoundingBox();
      if (child.geometry.boundingBox) headBounds.union(child.geometry.boundingBox);
    }
  });
  const helmet = hat === 'toque' ? createToque(color) : createHelmet(color);
  const center = headBounds.getCenter(new Vector3());
  const width = headBounds.max.x - headBounds.min.x;
  helmet.scale.setScalar(width * 0.88);
  helmet.position.set(center.x, headBounds.max.y - width * 0.33, center.z);
  root.add(helmet);
  helmet.updateWorldMatrix(true, true);
  bone('head').attach(helmet);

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
