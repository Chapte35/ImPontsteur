import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three';
import type { Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, paint, post } from './geometry-kit';

const LENGTH = 7.6;
const WIDTH = 3;

/** Coque vue de dessus, proue vers -Z, puis montée en hauteur. */
function createHull(): BufferGeometry {
  const outline = (scale: number): Shape => {
    const [w, l] = [(WIDTH / 2) * scale, (LENGTH / 2) * scale];
    const shape = new Shape();
    shape.moveTo(-w, -l);
    shape.lineTo(w, -l);
    shape.lineTo(w, l * 0.35);
    shape.quadraticCurveTo(w * 0.9, l * 0.8, 0, l);
    shape.quadraticCurveTo(-w * 0.9, l * 0.8, -w, l * 0.35);
    shape.closePath();
    return shape;
  };
  // L'extrusion part vers +Z : on la couche pour que la profondeur devienne la hauteur.
  const layer = (scale: number, height: number, y: number, color: string): BufferGeometry => {
    const geometry = new ExtrudeGeometry(outline(scale), { depth: height, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
    geometry.deleteAttribute('uv');
    return paint(geometry, color, [0, y, 0]);
  };
  const flat = (geometry: BufferGeometry): BufferGeometry => {
    const result = geometry.index ? geometry.toNonIndexed() : geometry;
    result.deleteAttribute('uv');
    return result;
  };
  return mergeGeometries(
    [
      layer(0.82, 0.6, -0.95, '#8f2f22'),
      layer(1, 0.95, -0.35, '#2e6f93'),
      layer(1.04, 0.16, 0.55, '#f4f1e8'),
      layer(0.88, 0.06, 0.68, '#c98f4e'),
      box([1.7, 1.25, 1.9], '#f4f1e8', [0, 1.3, 1.6]),
      box([1.95, 0.16, 2.15], '#d8402a', [0, 2, 1.6]),
      box([1.74, 0.42, 0.9], '#7fb7d4', [0, 1.5, 1.4]),
      post(0.13, 11, '#8a5a34', [0, 6, 0]),
      box([0.1, 0.1, 3.4], '#8a5a34', [0, 2.6, 1.7]),
    ].map(flat),
  );
}

const createSail = (): BufferGeometry =>
  new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0, 2.9, 0.2, 0, 10.8, 0.2, 0, 2.9, 3.3], 3));

/** Le bateau du soir. Il a la priorité, et il le sait. */
export function BoatModel({ scale = 1 }: { scale?: number }) {
  const ref = useRef<Group>(null);
  const hull = useMemo(createHull, []);
  const sail = useMemo(() => {
    const geometry = createSail();
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.3) * 0.035;
  });
  return (
    <group ref={ref} scale={scale}>
      <mesh geometry={hull} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.7} flatShading />
      </mesh>
      <mesh geometry={sail} castShadow>
        <meshStandardMaterial color="#fffaf0" side={2} roughness={0.9} />
      </mesh>
    </group>
  );
}
