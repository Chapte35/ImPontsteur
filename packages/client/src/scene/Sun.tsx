import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { createPilot, useAutoRung } from '../game/quality';
import { useSettings } from '../game/settings';
import { useLevel } from '../game/useLevel';
import { useQuality } from '../game/useQuality';
import { useTheme } from '../game/useTheme';

/** Soleil et ombres. La carte des ombres est le poste le plus cher de l'image : c'est elle qui s'adapte. */
export function Sun() {
  const { gorge } = useLevel();
  const { sun } = useTheme();
  const { shadows, shadowEvery } = useQuality();
  const { gl } = useThree();
  const frame = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = shadowEvery === 1;
    gl.shadowMap.needsUpdate = true;
  }, [gl, shadowEvery, shadows]);
  useFrame(() => {
    if (++frame.current % shadowEvery === 0) gl.shadowMap.needsUpdate = true;
  });
  return (
    <directionalLight
      key={`${gorge.right}:${shadows}`}
      castShadow={shadows > 0}
      color={sun.color}
      position={sun.position}
      intensity={sun.intensity}
      shadow-mapSize={[shadows || 1, shadows || 1]}
      shadow-camera-left={-76}
      shadow-camera-right={gorge.right + 34}
      shadow-camera-top={36}
      shadow-camera-bottom={-36}
      shadow-camera-far={130}
      shadow-bias={-0.0003}
      shadow-normalBias={0.04}
    />
  );
}

/** Mesure la fluidité et baisse la qualité tant que ça rame. Ne rend rien. */
export function QualityWatcher() {
  const pilot = useRef(createPilot());
  useFrame((_, delta) => {
    if (useSettings.getState().quality !== 'auto') return;
    if (pilot.current.tick(delta)) useAutoRung.setState({ rung: pilot.current.rung });
  });
  return null;
}
