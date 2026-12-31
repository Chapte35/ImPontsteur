import { ConeGeometry, SphereGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { box, paint } from './geometry-kit';

/** Mouette, bec vers +Z. `lift` : hauteur du ventre, `scale` : taille. Les ailes sont repliées. */
export function createGull(scale: number, lift = 0): BufferGeometry[] {
  return [
    paint(new SphereGeometry(0.2, 12, 9).scale(0.85, 0.8, 1.55), '#ffffff'),
    paint(new SphereGeometry(0.12, 10, 8), '#ffffff', [0, 0.17, 0.27]),
    paint(new ConeGeometry(0.045, 0.17, 6).rotateX(Math.PI / 2), '#f0a020', [0, 0.15, 0.44]),
    box([0.05, 0.035, 0.035], '#1f2a30', [0.075, 0.2, 0.35]),
    box([0.05, 0.035, 0.035], '#1f2a30', [-0.075, 0.2, 0.35]),
    box([0.16, 0.03, 0.2], '#e6ebee', [0, 0.02, -0.36]),
    ...[-1, 1].map((side) => box([0.05, 0.16, 0.42], '#aab7c0', [side * 0.17, 0.04, -0.08])),
    ...[-1, 1].map((side) => box([0.03, 0.12, 0.03], '#f0a020', [side * 0.07, -0.19, 0])),
  ].map((part) => part.scale(scale, scale, scale).translate(0, lift, 0));
}
