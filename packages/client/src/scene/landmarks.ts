import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from './landscape';

/** Éléments propres à un paysage, modelés à la main dans le style à facettes du reste du jeu. */
export type LandmarkId =
  | 'sunflower'
  | 'snowman'
  | 'mushroom'
  | 'arch'
  | 'deadTree'
  | 'menhir'
  | 'gorse'
  | 'cactus'
  | 'palm'
  | 'cherry'
  | 'basalt'
  | 'crystal';

const UP = new Vector3(0, 1, 0);

/** Ceux qui brillent dans le noir. */
export const isGlowing = (id: LandmarkId): boolean => id === 'crystal';

class Sculpture {
  private readonly parts: BufferGeometry[] = [];
  private readonly random: () => number;

  constructor(seed: number) {
    this.random = createRandom(seed);
  }

  /** Ajoute un volume coloré, facetté, avec un peu de relief si `roughness` > 0. */
  add(source: BufferGeometry, color: string, position: [number, number, number], options: { scale?: [number, number, number]; tilt?: Quaternion; roughness?: number } = {}): this {
    const { scale = [1, 1, 1], tilt = new Quaternion(), roughness = 0 } = options;
    if (roughness > 0) this.roughen(source, roughness);
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.deleteAttribute('uv');
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(...position), tilt, new Vector3(...scale)));
    geometry.computeVertexNormals();
    const base = new Color(color);
    const count = geometry.getAttribute('position').count;
    const colors: number[] = [];
    for (let i = 0; i < count; i += 3) {
      const shade = 0.93 + this.random() * 0.13;
      for (let k = 0; k < 3; k++) colors.push(base.r * shade, base.g * shade, base.b * shade);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    this.parts.push(geometry);
    return this;
  }

  /** Branche ou tronc entre deux points. */
  limb(from: [number, number, number], to: [number, number, number], radius: number, color: string, endRadius = radius * 0.65): this {
    const start = new Vector3(...from);
    const end = new Vector3(...to);
    const direction = end.clone().sub(start);
    const tilt = new Quaternion().setFromUnitVectors(UP, direction.clone().normalize());
    const middle = start.add(end).multiplyScalar(0.5);
    return this.add(new CylinderGeometry(endRadius, radius, direction.length(), 6), color, [middle.x, middle.y, middle.z], { tilt });
  }

  build(): BufferGeometry {
    return mergeGeometries(this.parts);
  }

  /** Décale les sommets, les jumeaux ensemble pour ne pas ouvrir de fissures. */
  private roughen(geometry: BufferGeometry, amount: number): void {
    const positions = geometry.getAttribute('position');
    const offsets = new Map<string, Vector3>();
    for (let i = 0; i < positions.count; i++) {
      const key = [positions.getX(i), positions.getY(i), positions.getZ(i)].map((value) => value.toFixed(3)).join();
      const offset = offsets.get(key) ?? new Vector3(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).multiplyScalar(amount);
      offsets.set(key, offset);
      positions.setXYZ(i, positions.getX(i) + offset.x, positions.getY(i) + offset.y, positions.getZ(i) + offset.z);
    }
  }
}

const BUILDERS: Record<LandmarkId, () => Sculpture> = {
  sunflower: () =>
    new Sculpture(3)
      .limb([0, 0, 0], [0, 1.1, 0], 0.05, '#5f9440')
      .add(new ConeGeometry(0.14, 0.34, 4), '#6faa48', [0.13, 0.5, 0], { tilt: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -1.1) })
      .add(new CylinderGeometry(0.32, 0.32, 0.06, 9), '#f5c400', [0, 1.15, 0.05], { tilt: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.2) })
      .add(new CylinderGeometry(0.15, 0.15, 0.1, 8), '#6a4526', [0, 1.16, 0.07], { tilt: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.2) }),
  snowman: () =>
    new Sculpture(5)
      .add(new IcosahedronGeometry(0.75, 1), '#ffffff', [0, 0.6, 0])
      .add(new IcosahedronGeometry(0.52, 1), '#f6fafd', [0, 1.55, 0])
      .add(new IcosahedronGeometry(0.36, 1), '#ffffff', [0, 2.25, 0])
      .add(new ConeGeometry(0.08, 0.45, 5), '#e8792e', [0, 2.25, 0.5], { tilt: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2) })
      .add(new SphereGeometry(0.06, 5, 4), '#26343d', [0.13, 2.38, 0.31])
      .add(new SphereGeometry(0.06, 5, 4), '#26343d', [-0.13, 2.38, 0.31])
      .add(new SphereGeometry(0.4, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#f5c400', [0, 2.4, 0])
      .add(new CylinderGeometry(0.47, 0.47, 0.05, 10), '#f5c400', [0, 2.41, 0])
      .limb([0.4, 1.6, 0], [1.15, 2.1, 0.1], 0.05, '#6a4526')
      .limb([-0.4, 1.6, 0], [-1.1, 1.3, 0.2], 0.05, '#6a4526'),
  mushroom: () =>
    new Sculpture(7)
      .add(new CylinderGeometry(0.16, 0.24, 0.8, 7), '#f1e6d2', [0, 0.4, 0])
      .add(new SphereGeometry(0.62, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#d3452f', [0, 0.72, 0], { scale: [1, 0.8, 1] })
      .add(new IcosahedronGeometry(0.1, 0), '#ffffff', [0.3, 1.1, 0.2])
      .add(new IcosahedronGeometry(0.08, 0), '#ffffff', [-0.25, 1.14, 0.22])
      .add(new IcosahedronGeometry(0.1, 0), '#ffffff', [-0.1, 1.12, -0.33]),
  arch: () => {
    const arch = new Sculpture(11);
    for (let i = 0; i <= 8; i++) {
      const angle = (i / 8) * Math.PI;
      const color = i % 2 ? '#b4694a' : '#c98058';
      arch.add(new DodecahedronGeometry(0.85), color, [Math.cos(angle) * 2.4, Math.sin(angle) * 2.8 - 0.2, 0], { roughness: 0.3, scale: [1, 1, 0.9] });
    }
    return arch;
  },
  deadTree: () =>
    new Sculpture(13)
      .limb([0, 0, 0], [0.15, 1.7, 0], 0.26, '#5a4a44', 0.17)
      .limb([0.15, 1.6, 0], [-0.4, 3.1, 0.2], 0.16, '#5a4a44', 0.07)
      .limb([0.15, 1.5, 0], [1.1, 2.6, -0.2], 0.12, '#66554d', 0.04)
      .limb([-0.15, 2.4, 0.1], [-1.1, 2.9, 0.5], 0.08, '#66554d', 0.03)
      .limb([0.65, 2.1, -0.1], [0.8, 3, 0.4], 0.07, '#5a4a44', 0.03)
      .limb([-0.4, 3, 0.2], [0.1, 3.8, -0.2], 0.07, '#66554d', 0.02),
  menhir: () =>
    new Sculpture(17)
      .add(new CylinderGeometry(0.28, 0.62, 2.6, 7, 3), '#9a9c9d', [0, 1.15, 0], { roughness: 0.28, scale: [1, 1, 0.65] })
      .add(new DodecahedronGeometry(0.34), '#7f9156', [0.35, 0.05, 0.25], { scale: [1.5, 0.4, 1.2] }),
  gorse: () =>
    new Sculpture(19)
      .add(new IcosahedronGeometry(0.6, 1), '#5d7f3f', [0, 0.3, 0], { roughness: 0.25 })
      .add(new IcosahedronGeometry(0.34, 0), '#f2c522', [0.3, 0.62, 0.2], { roughness: 0.1 })
      .add(new IcosahedronGeometry(0.28, 0), '#f2c522', [-0.32, 0.55, 0.18], { roughness: 0.1 })
      .add(new IcosahedronGeometry(0.26, 0), '#e8b91a', [0, 0.72, -0.28], { roughness: 0.1 }),
  cactus: () =>
    new Sculpture(23)
      .add(new CylinderGeometry(0.3, 0.34, 2.4, 8), '#5a9a57', [0, 1.2, 0])
      .add(new SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#66a862', [0, 2.4, 0])
      .limb([0.2, 1.1, 0], [0.85, 1.2, 0], 0.18, '#5a9a57', 0.18)
      .limb([0.82, 1.1, 0], [0.82, 2, 0], 0.18, '#66a862', 0.14)
      .limb([-0.2, 1.4, 0], [-0.75, 1.5, 0], 0.16, '#5a9a57', 0.16)
      .limb([-0.72, 1.4, 0], [-0.72, 2.05, 0], 0.16, '#66a862', 0.12)
      .add(new IcosahedronGeometry(0.14, 0), '#f07ba4', [0, 2.74, 0]),
  palm: () => {
    const palm = new Sculpture(29)
      .limb([0, 0, 0], [0.25, 1.6, 0], 0.24, '#a5794b', 0.19)
      .limb([0.25, 1.5, 0], [0.75, 3.3, 0], 0.19, '#96693d', 0.14);
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      const tilt = new Quaternion().setFromUnitVectors(UP, new Vector3(dx, -0.35, dz).normalize());
      palm.add(new ConeGeometry(0.34, 1.9, 4), i % 2 ? '#4f9a4c' : '#61ad55', [0.75 + dx * 0.9, 3.15, dz * 0.9], { tilt, scale: [1, 1, 0.35] });
    }
    return palm.add(new IcosahedronGeometry(0.16, 0), '#6a4526', [0.9, 3.05, 0.14]);
  },
  cherry: () =>
    new Sculpture(31)
      .limb([0, 0, 0], [0.1, 1.5, 0], 0.22, '#6b4a42', 0.15)
      .limb([0.1, 1.4, 0], [0.9, 2.3, 0.2], 0.12, '#6b4a42')
      .limb([0.1, 1.4, 0], [-0.7, 2.4, -0.1], 0.12, '#6b4a42')
      .add(new IcosahedronGeometry(1.05, 1), '#f7a8c4', [0, 2.9, 0], { roughness: 0.3, scale: [1.1, 0.8, 1.1] })
      .add(new IcosahedronGeometry(0.75, 1), '#fbc0d5', [1, 2.6, 0.3], { roughness: 0.25, scale: [1, 0.8, 1] })
      .add(new IcosahedronGeometry(0.75, 1), '#f493b5', [-0.95, 2.6, -0.1], { roughness: 0.25, scale: [1, 0.8, 1] })
      .add(new IcosahedronGeometry(0.55, 1), '#ffd4e2', [0.1, 3.5, 0.2], { roughness: 0.2, scale: [1, 0.8, 1] }),
  basalt: () => {
    const basalt = new Sculpture(37);
    [[0, 0, 2.2], [0.72, 0.1, 1.6], [-0.7, 0.15, 1.3], [0.32, 0.65, 1.1], [-0.38, -0.62, 1.7], [0.36, -0.62, 0.8]].forEach(([x = 0, z = 0, height = 1], i) =>
      basalt.add(new CylinderGeometry(0.4, 0.42, height, 6), i % 2 ? '#3b3237' : '#4b4146', [x, height / 2, z]),
    );
    return basalt;
  },
  crystal: () => {
    const crystal = new Sculpture(41);
    [[0, 0, 1.7, 0], [0.4, 0.1, 1.1, -0.4], [-0.38, 0.15, 1.2, 0.4], [0.05, -0.4, 0.8, 0.1]].forEach(([x = 0, z = 0, height = 1, lean = 0], i) =>
      crystal.add(new ConeGeometry(0.24, height, 5), i % 2 ? '#74e0ff' : '#a99bff', [x, height / 2, z], {
        tilt: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), lean),
      }),
    );
    return crystal;
  },
};

const cache = new Map<LandmarkId, BufferGeometry>();

export function getLandmark(id: LandmarkId): BufferGeometry {
  const known = cache.get(id);
  if (known) return known;
  const geometry = BUILDERS[id]().build();
  cache.set(id, geometry);
  return geometry;
}
