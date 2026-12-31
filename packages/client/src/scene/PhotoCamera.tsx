import { PHOTO } from '@pont/shared';
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { send } from '../game/connection';
import { onShutter } from '../game/shutter';

const QUALITIES = [0.7, 0.5, 0.35, 0.2];

/** Appareil photo : refait une image de la vue en cours, la réduit et l'envoie. Ne rend rien. */
export function PhotoCamera() {
  const { gl, scene, camera } = useThree();
  useEffect(
    () =>
      onShutter(() => {
        // Le navigateur efface l'image après l'avoir affichée : il faut la redessiner juste avant de la copier.
        gl.render(scene, camera);
        const canvas = document.createElement('canvas');
        canvas.width = PHOTO.width;
        canvas.height = PHOTO.height;
        const { width, height } = gl.domElement;
        const scale = Math.max(PHOTO.width / width, PHOTO.height / height);
        const [w, h] = [width * scale, height * scale];
        canvas.getContext('2d')?.drawImage(gl.domElement, (PHOTO.width - w) / 2, (PHOTO.height - h) / 2, w, h);
        const image = QUALITIES.map((quality) => canvas.toDataURL('image/jpeg', quality)).find((data) => data.length <= PHOTO.maxLength);
        if (image) send({ type: 'photo', image });
      }),
    [gl, scene, camera],
  );
  return null;
}
