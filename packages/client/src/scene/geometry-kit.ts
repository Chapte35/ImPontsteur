import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute } from 'three';
import type { BufferGeometry } from 'three';

export type Triple = [number, number, number];

export const HALF_TURN = Math.PI / 2;

/** Colore une géométrie et la place : la brique de base de tout ce qui est modelé dans le code. */
export function paint(geometry: BufferGeometry, color: string, position: Triple = [0, 0, 0]): BufferGeometry {
  geometry.translate(...position);
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  return geometry;
}

export const box = (size: Triple, color: string, position?: Triple, tilt = 0): BufferGeometry =>
  paint(new BoxGeometry(...size).rotateZ(tilt), color, position);

/** Cylindre couché le long de x. */
export const rod = (radius: number, length: number, color: string, position?: Triple, sides = 8): BufferGeometry =>
  paint(new CylinderGeometry(radius, radius, length, sides).rotateZ(HALF_TURN), color, position);

export const post = (radius: number, height: number, color: string, position?: Triple, sides = 8): BufferGeometry =>
  paint(new CylinderGeometry(radius, radius, height, sides), color, position);

export const range = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
export const cycle = (colors: readonly string[], i: number): string => colors[i % colors.length] ?? '#ffffff';
