import { Canvas } from '@react-three/fiber';
import { Suspense, useMemo } from 'react';
import { BackSide, Color } from 'three';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import { useTheme } from '../game/useTheme';
import { Blueprints, Fixings, Piles, SuspensionCables } from './BridgeParts';
import { Stars } from './Stars';
import { Effects } from './Effects';
import { Entities } from './Entities';
import { LocalPlayer } from './LocalPlayer';
import { World } from './World';

const SKY_VERTEX = `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAGMENT = `
uniform vec3 horizon;
uniform vec3 zenith;
varying vec3 vDirection;
void main() {
  float height = smoothstep(-0.05, 0.55, normalize(vDirection).y);
  gl_FragColor = vec4(mix(horizon, zenith, height), 1.0);
  #include <colorspace_fragment>
}`;

export function Scene() {
  const { gorge } = useLevel();
  const biome = useGameStore((state) => state.game.biome);
  const theme = useTheme();
  const skyUniforms = useMemo(
    () => ({ horizon: { value: new Color(theme.horizon) }, zenith: { value: new Color(theme.zenith) } }),
    [theme],
  );
  return (
    <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ fov: 58, near: 0.25, far: 330, position: [-54, 6, 0] }}>
      <fog attach="fog" args={[theme.horizon, ...theme.fog]} />
      <mesh frustumCulled={false}>
        <sphereGeometry args={[250, 24, 16]} />
        <shaderMaterial
          key={biome}
          side={BackSide}
          depthWrite={false}
          fog={false}
          uniforms={skyUniforms}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
        />
      </mesh>
      {theme.hasStars && <Stars />}
      <hemisphereLight args={[theme.ambient.sky, theme.ambient.ground, theme.ambient.intensity]} />
      <directionalLight
        key={gorge.right}
        castShadow
        color={theme.sun.color}
        position={theme.sun.position}
        intensity={theme.sun.intensity}
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-76}
        shadow-camera-right={gorge.right + 34}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-far={130}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
      />
      <Suspense fallback={null}>
        <World />
        <Piles />
        <Blueprints />
        <Fixings />
        <SuspensionCables />
        <Entities />
      </Suspense>
      <Effects />
      <LocalPlayer />
    </Canvas>
  );
}
