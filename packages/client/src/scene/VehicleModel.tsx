import { getVehicle } from '@pont/shared';
import type { VehicleId, VehicleSpec } from '@pont/shared';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import type { Group, Object3D } from 'three';
import { BoatModel } from './BoatModel';
import { getLandmark } from './landmarks';
import { Prop, useProp } from './models';

const CAR_LENGTH = 0.94;
const CAR_BOTTOM = 0.06;
const ROOF_HEIGHT = 0.31;

const CARS: Record<VehicleId, string> = {
  taxi: 'car_taxi',
  granny: 'car_sedan',
  icecream: 'car_hatchback',
  moving: 'car_stationwagon',
  cider: 'car_stationwagon',
  sheep: 'car_hatchback',
  castle: 'car_police',
  menhir: 'car_stationwagon',
  yacht: 'car_police',
};

export function VehicleModel({ vehicle }: { vehicle: VehicleId }) {
  return <Car spec={getVehicle(vehicle)} />;
}

function Car({ spec }: { spec: VehicleSpec }) {
  const car = useProp(CARS[spec.id]);
  const group = useRef<Group>(null);
  const position = useRef(new Vector3());
  const lastX = useRef<number | null>(null);
  const wheels = useMemo(() => {
    const found: Object3D[] = [];
    car.traverse((child) => {
      if (child.name.includes('wheel')) found.push(child);
    });
    return found;
  }, [car]);
  const scale = spec.size.x / CAR_LENGTH;

  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.getWorldPosition(position.current);
    const { x } = position.current;
    const step = lastX.current === null ? 0 : x - lastX.current;
    lastX.current = x;
    for (const wheel of wheels) wheel.rotation.x += step / spec.wheelRadius;
    // Le moteur vibre et la cargaison avec.
    group.current.position.y = -spec.size.y / 2 + Math.sin(clock.elapsedTime * 38) * 0.012;
  });

  return (
    // Le modèle regarde vers +Z, le convoi roule vers +X.
    <group ref={group} rotation-y={Math.PI / 2}>
      <group scale={scale} position-y={CAR_BOTTOM * scale}>
        <primitive object={car} />
      </group>
      <group position-y={(ROOF_HEIGHT + CAR_BOTTOM) * scale}>
        <Cargo vehicle={spec.id} />
      </group>
    </group>
  );
}

function Cargo({ vehicle }: { vehicle: VehicleId }) {
  switch (vehicle) {
    case 'taxi':
      return <Prop name="crate_long_A" position={[0, 0.28, -0.7]} scale={3.2} />;
    case 'granny':
      return (
        <>
          <Prop name="armchair_pillows" position={[0, 0, -0.5]} rotation={Math.PI} scale={0.62} />
          <Prop name="lamp_standing" position={[0.5, 0, 0.2]} rotation={0.4} scale={0.75} />
          <Prop name="cactus_medium_A" position={[-0.4, 0, 0.3]} scale={0.9} />
        </>
      );
    case 'icecream':
      return <IceCream />;
    case 'cider':
      return (
        <>
          <Prop name="barrel_small_stack" position={[0, 0, -0.75]} scale={0.95} />
          <Prop name="barrel" position={[0, 0, 0.35]} scale={5} />
        </>
      );
    case 'sheep':
      return (
        <>
          {[[-0.35, -1.1], [0.35, -0.7], [-0.3, -0.1], [0.32, 0.35]].map(([x = 0, z = 0], i) => (
            <Sheep key={i} x={x} z={z} phase={i * 1.7} />
          ))}
        </>
      );
    case 'menhir':
      return (
        <>
          <Prop name="pallet" position={[0, -0.05, 0]} scale={9} />
          <mesh castShadow geometry={getLandmark('menhir')} position={[0, 0.4, -0.2]} scale={1.75} rotation-y={0.5}>
            <meshStandardMaterial vertexColors roughness={0.95} />
          </mesh>
        </>
      );
    case 'yacht':
      return (
        <group position={[0, 0.85, 0]} rotation-y={Math.PI}>
          <BoatModel scale={0.62} />
        </group>
      );
    case 'moving':
      return (
        <>
          <Prop name="couch_pillows" position={[0, -0.05, -0.5]} rotation={Math.PI / 2} scale={0.8} />
          <Prop name="cabinet_medium_decorated" position={[0, 0.5, -1]} rotation={0.2} scale={0.75} />
          <Prop name="lamp_standing" position={[0.5, 0.35, 0.4]} rotation={0.5} scale={0.8} />
          <Prop name="cactus_medium_A" position={[-0.45, 0.45, 0.3]} scale={1} />
          <Prop name="armchair_pillows" position={[0, -0.75, 1.5]} rotation={0.4} scale={0.55} />
        </>
      );
    case 'castle':
      return (
        <>
          <Prop name="pallet" position={[0, -0.05, 0]} scale={9} />
          <Prop name="building_castle_red" position={[0, 0.5, 0]} scale={1.25} />
        </>
      );
  }
}

function IceCream() {
  return (
    <group position={[0, 0.05, -0.5]}>
      <mesh castShadow position-y={0.75} rotation-x={Math.PI}>
        <coneGeometry args={[0.5, 1.5, 9]} />
        <meshStandardMaterial color="#d79a4c" flatShading roughness={0.9} />
      </mesh>
      {(['#ffc2d6', '#fff3d1', '#a6dcc4'] as const).map((color, i) => (
        <mesh key={color} castShadow position={[0, 1.65 + i * 0.52, 0]}>
          <icosahedronGeometry args={[0.58 - i * 0.1, 1]} />
          <meshStandardMaterial color={color} flatShading roughness={0.7} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 3.15, 0]}>
        <sphereGeometry args={[0.13, 8, 6]} />
        <meshStandardMaterial color="#d8402a" />
      </mesh>
    </group>
  );
}

/** Mouton de toit. Il a l'air de savoir où il va. */
function Sheep({ x, z, phase }: { x: number; z: number; phase: number }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = Math.abs(Math.sin(clock.elapsedTime * 7 + phase)) * 0.12;
  });
  return (
    <group ref={ref} position={[x, 0, z]} rotation-y={Math.sin(phase) * 0.6}>
      <mesh castShadow position-y={0.42} scale={[0.8, 0.78, 1.1]}>
        <icosahedronGeometry args={[0.34, 1]} />
        <meshStandardMaterial color="#fffaf0" flatShading roughness={1} />
      </mesh>
      <mesh castShadow position={[0, 0.56, 0.42]}>
        <boxGeometry args={[0.2, 0.24, 0.28]} />
        <meshStandardMaterial color="#39322e" />
      </mesh>
      {[[-0.12, -0.18], [0.12, -0.18], [-0.12, 0.2], [0.12, 0.2]].map(([legX = 0, legZ = 0], i) => (
        <mesh key={i} position={[legX, 0.1, legZ]}>
          <boxGeometry args={[0.07, 0.22, 0.07]} />
          <meshStandardMaterial color="#39322e" />
        </mesh>
      ))}
    </group>
  );
}
