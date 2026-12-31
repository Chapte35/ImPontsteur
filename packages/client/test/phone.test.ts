import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { LADDER, QualityPilot } from '../src/game/quality';
import { stickToMove } from '../src/input/touch';
import { bake } from '../src/scene/bake';

/** Fait tourner le pilote sur une machine dont la fluidité dépend de l'échelon. */
function drive(pilot: QualityPilot, fpsAt: (rung: number) => number, seconds: number): void {
  for (let t = 0; t < seconds; ) {
    const delta = 1 / fpsAt(pilot.rung);
    pilot.tick(delta);
    t += delta;
  }
}

test('une bonne machine garde la belle image', () => {
  const pilot = new QualityPilot(0);
  drive(pilot, () => 60, 60);
  assert.equal(pilot.rung, 0);
});

test('une machine moyenne descend juste ce qu’il faut', () => {
  const pilot = new QualityPilot(0);
  drive(pilot, (rung) => (rung >= 2 ? 55 : 25), 60);
  assert.equal(pilot.rung, 2);
});

test('si alléger ne change rien, la belle image revient et reste', () => {
  const pilot = new QualityPilot(1);
  drive(pilot, () => 30, 120);
  assert.equal(pilot.rung, 1);
});

test('une machine lente finit au plus léger', () => {
  const pilot = new QualityPilot(0);
  drive(pilot, (rung) => 8 + rung * 5, 120);
  assert.equal(pilot.rung, LADDER.length - 1);
});

test('un onglet resté caché ne compte pas', () => {
  const pilot = new QualityPilot(0);
  drive(pilot, () => 60, 10);
  for (let i = 0; i < 5; i++) pilot.tick(30);
  drive(pilot, () => 60, 10);
  assert.equal(pilot.rung, 0);
});

test('le joystick pardonne un pouce qui tremble et court avant le bord', () => {
  assert.deepEqual(stickToMove(0.1, -0.05), { strafe: 0, forward: 0 });
  assert.equal(stickToMove(0, -0.85).forward, 1);
  const { strafe, forward } = stickToMove(0.4, -0.4);
  assert.ok(strafe > 0 && Math.abs(strafe - forward) < 1e-9 && Math.hypot(strafe, forward) < 1);
});

test('le décor fondu garde sa place, ses couleurs et ses matières', () => {
  const root = new Group();
  root.position.set(50, 0, 0);
  const wood = (color: string, x: number): Mesh => {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color, roughness: 0.9 }));
    mesh.position.x = x;
    return mesh;
  };
  const metal = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ metalness: 0.6 }));
  root.add(wood('#ff0000', 0), wood('#00ff00', 4), metal);
  const baked = bake(root);
  assert.equal(baked?.length, 2, 'un bloc de bois, un bloc de métal');
  const [planks] = baked ?? [];
  assert.ok(planks);
  planks.geometry.computeBoundingBox();
  assert.deepEqual([planks.geometry.boundingBox?.min.x, planks.geometry.boundingBox?.max.x], [-0.5, 4.5]);
  const colors = planks.geometry.getAttribute('color');
  assert.deepEqual([colors.getX(0), colors.getY(0)], [1, 0]);
  assert.deepEqual([colors.getX(24), colors.getY(24)], [0, 1]);
});

test('une pièce transparente fait renoncer à la fonte plutôt que de disparaître', () => {
  const root = new Group();
  root.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ transparent: true })));
  assert.equal(bake(root), null);
});
