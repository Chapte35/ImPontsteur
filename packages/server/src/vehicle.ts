import RAPIER from '@dimforge/rapier3d-compat';
import { APPROACH, PHYSICS } from '@pont/shared';
import type { EntityInfo, VehicleSpec } from '@pont/shared';
import { FENCE_GROUP } from './scenery';

const FALLEN_BELOW_Y = -3;
const ACCELERATION = 4;
const TIMEOUT_SECONDS = 45;
const COLLISIONS = (0x0001 << 16) | (0xffff & ~FENCE_GROUP);
/** Le convoi continue sa route dans le village, puis se gare hors de vue. */
const PARKING_DISTANCE = 75;
/** Affaissement à partir duquel le convoi n'est plus sur la route. */
const DERAIL_DROP = 0.15;
const STRAIGHTEN = 10;
const STALL_SECONDS = 6;

export type VehicleOutcome = 'crossed' | 'fallen' | 'stuck' | null;

/**
 * Le convoi du jour. Tant qu'il roule sur la route ou le tablier, il est guidé : ni dérive ni
 * tête-à-queue. S'il n'arrive pas en face, c'est la faute du pont, jamais celle d'un tonneau.
 */
export class Vehicle {
  readonly body: RAPIER.RigidBody;
  readonly info: EntityInfo;
  private elapsed = 0;
  private isStalled = false;
  private stalledSteps = 0;
  private isGuided = true;

  constructor(
    world: RAPIER.World,
    private readonly spec: VehicleSpec,
    private readonly finishX: number,
    startX: number,
  ) {
    this.info = { id: 'vehicle', kind: 'vehicle', vehicle: spec.id };
    const { x, y, z } = spec.size;
    const radius = spec.wheelRadius;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(startX, y / 2 + 0.05, 0)
        .setLinvel(APPROACH.speed, 0, 0)
        .enabledTranslations(true, true, false)
        .enabledRotations(true, false, true)
        .setCanSleep(false)
        .setCcdEnabled(true),
    );
    const clearance = radius * 0.7;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(x / 2, (y - clearance) / 2, z / 2)
        .setTranslation(0, clearance / 2, 0)
        .setCollisionGroups(COLLISIONS)
        .setMass(spec.tons * 1000),
      this.body,
    );
    // Roues = billes sans frottement : elles portent le poids, la poussée vient de drive().
    for (const wheelX of [-x * 0.3, x * 0.3]) {
      for (const wheelZ of [-z / 2 + radius, z / 2 - radius]) {
        world.createCollider(
          RAPIER.ColliderDesc.ball(radius)
            .setTranslation(wheelX, -y / 2 + radius, wheelZ)
            .setCollisionGroups(COLLISIONS)
            .setFriction(0)
            .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
            .setMass(1),
          this.body,
        );
      }
    }
  }

  /** Le pont vient de céder sous lui : le moteur cale, la suite appartient à la gravité. */
  stall(): void {
    if (this.isStalled) return;
    this.isStalled = true;
    this.derail();
    const { x, y, z } = this.body.linvel();
    this.body.setLinvel({ x: x * 0.4, y, z }, true);
  }

  /** À appeler avant chaque pas de simulation. */
  drive(): void {
    this.elapsed += 1 / PHYSICS.tickRate;
    const { x, y } = this.body.translation();
    if (this.isGuided && y < this.spec.size.y / 2 - DERAIL_DROP) this.derail();
    if (this.isStalled || y < this.spec.size.y / 2 - 0.5) return;
    const velocity = this.body.linvel();
    const mass = this.body.mass();
    const maxChange = ACCELERATION / PHYSICS.tickRate;
    const targetSpeed = this.targetSpeed(x);
    const change = Math.min(maxChange, Math.max(-maxChange, targetSpeed - velocity.x));
    this.body.applyImpulse({ x: change * mass, y: 0, z: 0 }, true);
    if (!this.isGuided) return;
    // Les chocs laissent un soupçon de lacet malgré le verrou : on redresse avant que ça se voie.
    const spin = this.body.angvel();
    this.body.setAngvel({ x: spin.x, y: -this.body.rotation().y * STRAIGHTEN, z: spin.z }, true);
  }

  /** Pied au plancher sur la route, puis freinage pour aborder le pont à l'allure prévue. */
  private targetSpeed(x: number): number {
    if (x > this.finishX + PARKING_DISTANCE) return 0;
    const brakingDistance = Math.max(0, APPROACH.slowFromX - x);
    return Math.min(APPROACH.speed, Math.sqrt(this.spec.speed ** 2 + 2 * APPROACH.braking * brakingDistance));
  }

  /** Vrai tant qu'il roule normalement. */
  get isRolling(): boolean {
    return this.isGuided;
  }

  /** Rend au convoi le droit de verser : le vide l'attend. */
  private derail(): void {
    this.isGuided = false;
    this.body.setEnabledTranslations(true, true, true, true);
    this.body.setEnabledRotations(true, true, true, true);
  }

  outcome(): VehicleOutcome {
    const { x, y } = this.body.translation();
    if (y < FALLEN_BELOW_Y) return 'fallen';
    if (x > this.finishX) return 'crossed';
    // Calé en équilibre au bord du vide : inutile d'attendre la fin du chrono.
    if (this.isStalled && ++this.stalledSteps > STALL_SECONDS * PHYSICS.tickRate) return 'stuck';
    if (this.elapsed > TIMEOUT_SECONDS) return 'stuck';
    return null;
  }
}
