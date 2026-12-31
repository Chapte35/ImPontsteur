import { CHOP, MONDAY, PLAYER, WORK } from '@pont/shared';
import type { PersonInfo, Pose } from '@pont/shared';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, LoopRepeat, Quaternion, Vector3 } from 'three';
import type { AnimationAction } from 'three';
import { live } from '../game/live';
import { useGameStore } from '../game/store';
import { ANIMATIONS_URL, useModel, workerUrl } from './models';
import { GroundMark } from './GroundMark';
import { aimBone, createRig } from './person-rig';
import type { Rig } from './person-rig';

const SCALE = 0.72;
const FADE_SECONDS = 0.14;
const FEET_Y = -(PLAYER.halfHeight + PLAYER.radius);

/** Clip et vitesse de lecture pour chaque attitude annoncée par le serveur. */
const CLIPS: Record<Pose, { clip: string; seconds?: number }> = {
  idle: { clip: 'Idle' },
  run: { clip: 'Running_A' },
  // Le saut du pack écarte les bras en croix : on garde les jambes en course et on anime les bras nous-mêmes.
  air: { clip: 'Running_A', seconds: 1.9 },
  flail: { clip: 'Running_A', seconds: 0.34 },
  chop: { clip: '1H_Melee_Attack_Chop', seconds: CHOP.seconds / CHOP.strikes },
  carry: { clip: 'Idle' },
  carryRun: { clip: 'Running_A' },
  // Un coup de marteau dans l'animation = un coup de marteau entendu.
  hammer: { clip: '1H_Melee_Attack_Chop', seconds: WORK.seconds / WORK.strikes },
  inspect: { clip: 'Interact' },
  cheer: { clip: 'Cheer' },
  sit: { clip: 'Sit_Floor_Idle' },
  swim: { clip: 'Running_A', seconds: 0.9 },
  drink: { clip: 'Idle' },
  duel: { clip: 'Idle' },
  hang: { clip: 'Running_A', seconds: 0.5 },
};

const UP = new Vector3(0, 1, 0);

export function PersonModel({ person }: { person: PersonInfo }) {
  const { scene } = useModel(workerUrl(person.job));
  const { animations } = useModel(ANIMATIONS_URL);
  const isLocal = useGameStore((state) => state.playerId === person.id);
  const hat = person.hat !== 'job' ? person.hat : person.job === 'cook' ? 'toque' : 'helmet';
  const isLobby = useGameStore((state) => state.game.phase === 'lobby');
  const isTiny = useGameStore((state) => state.game.mondayRules.includes('giant'));
  const scale = SCALE * (isTiny ? MONDAY.smallScale : 1);
  const rig = useMemo(() => createRig(scene, { color: person.color, hat }), [scene, person.color, hat]);
  const mixer = useMemo(() => new AnimationMixer(rig.root), [rig]);
  const head = useMemo(() => new HeadTurner(rig), [rig]);
  const current = useRef<{ pose: Pose; action: AnimationAction } | null>(null);

  useEffect(() => {
    rig.mug.visible = person.held === 'mug';
    rig.pipe.visible = person.held === 'pipe';
  }, [rig, person.held]);

  useEffect(
    () => () => {
      mixer.stopAllAction();
      current.current = null;
    },
    [mixer],
  );

  useFrame(({ clock }, delta) => {
    const pose = live.poses[person.id] ?? 'idle';
    if (current.current?.pose !== pose) {
      const { clip: name, seconds } = CLIPS[pose];
      const clip = animations.find((item) => item.name === name);
      if (clip) {
        const action = mixer.clipAction(clip);
        const previous = current.current?.action;
        if (action !== previous) {
          action.reset().setLoop(LoopRepeat, Infinity).fadeIn(FADE_SECONDS).play();
          previous?.fadeOut(FADE_SECONDS);
        }
        action.setEffectiveTimeScale(seconds ? clip.duration / seconds : 1);
        current.current = { pose, action };
      }
      rig.hammer.visible = pose === 'hammer';
      rig.axe.visible = pose === 'chop';
      rig.magnifier.visible = pose === 'inspect';
    }
    head.release();
    mixer.update(Math.min(delta, 0.1));
    // Projeté en l'air, on tourne sur soi-même ; sinon on se redresse vite.
    const spin = pose === 'flail' ? Math.sin(clock.elapsedTime * 9) * 0.55 : 0;
    rig.root.rotation.z += (spin - rig.root.rotation.z) * Math.min(1, delta * 12);
    const swing = ARM_SWINGS[pose];
    if (swing) poseArms(rig, swing, clock.elapsedTime);
    head.turn(live.looks[person.id], delta);
  });

  return (
    <>
    <GroundMark />
    <group position-y={FEET_Y} scale={scale}>
      <primitive object={rig.root} />
      {!isLocal && (
        <Html center position={[0, 3, 0]} className="nameplate" zIndexRange={[5, 0]}>
          {person.suspended && '🚫 '}
          {person.bot && '🤖 '}
          {person.name}
          {isLobby && person.title && <em>{person.title}</em>}
        </Html>
      )}
    </group>
    </>
  );
}

/** Direction de chaque bras (haut, écart, avant) quand le pack n'a pas l'animation qu'il faut. */
type ArmSwing = (time: number, sign: -1 | 1) => { up: number; out: number; forward: number };

const ARM_SWINGS: Partial<Record<Pose, ArmSwing>> = {
  carry: () => ({ up: 1, out: 0.35, forward: 0 }),
  carryRun: () => ({ up: 1, out: 0.35, forward: 0 }),
  air: (_, sign) => ({ up: 0.55, out: 0.55, forward: 0.6 * sign }),
  // Le coude levé, le reste du corps suit.
  drink: (_, sign) => (sign === 1 ? { up: 0.75, out: -0.35, forward: 0.8 } : { up: -1, out: 0.3, forward: 0 }),
  // Suspendu par le col, il pédale dans le vide.
  hang: (time, sign) => ({ up: 1, out: 0.12 + Math.sin(time * 9 + sign) * 0.06, forward: 0 }),
  duel: (time, sign) => (sign === 1 ? { up: 0.35, out: 0.1 + Math.sin(time * 19) * 0.08, forward: 1 } : { up: -0.4, out: 0.6, forward: 0.4 }),
  swim: (time, sign) => ({ up: 0.7 + Math.sin(time * 7 + sign) * 0.5, out: 0.7, forward: Math.cos(time * 7 + sign) * 0.4 }),
  // Moulinets paniqués, un bras en retard sur l'autre.
  flail: (time, sign) => ({ up: Math.sin(time * 17 + sign), out: 0.45, forward: Math.cos(time * 17 + sign) }),
};

/** Tourne la tête par-dessus l'animation en cours : on doit voir qui regarde quoi, et surtout qui regarde ailleurs. */
class HeadTurner {
  private readonly animated = new Quaternion();
  private isTurned = false;
  private yaw = 0;
  private pitch = 0;

  constructor(private readonly rig: Rig) {}

  /** Rend la tête à l'animation. Sans ça, les rotations s'additionneraient d'une image à l'autre. */
  release(): void {
    if (this.isTurned) this.rig.bones.head.quaternion.copy(this.animated);
    this.isTurned = false;
  }

  turn([yaw, pitch]: [number, number] = [0, 0], delta: number): void {
    const { root, bones } = this.rig;
    const blend = 1 - Math.exp(-delta * 16);
    this.yaw += (yaw - this.yaw) * blend;
    this.pitch += (pitch - this.pitch) * blend;
    this.animated.copy(bones.head.quaternion);
    this.isTurned = true;
    root.updateWorldMatrix(true, true);
    root.getWorldQuaternion(rootRotation);
    bones.head.parent?.getWorldQuaternion(parentRotation);
    // Rotation voulue dans le repère du corps, ramenée dans celui de l'os parent.
    headTurn.setFromAxisAngle(UP, this.yaw).multiply(headPitch.setFromAxisAngle(RIGHT, this.pitch));
    headTurn.premultiply(rootRotation).multiply(rootRotation.invert());
    headTurn.premultiply(headPitch.copy(parentRotation).invert()).multiply(parentRotation);
    bones.head.quaternion.premultiply(headTurn);
  }
}

const RIGHT = new Vector3(1, 0, 0);
const rootRotation = new Quaternion();
const parentRotation = new Quaternion();
const headTurn = new Quaternion();
const headPitch = new Quaternion();

const center = new Vector3();
const outward = new Vector3();
const forward = new Vector3();
const reach = new Vector3();

function poseArms({ root, bones }: Rig, swing: ArmSwing, time: number): void {
  root.updateWorldMatrix(true, true);
  root.getWorldPosition(center);
  root.getWorldDirection(forward);
  for (const [sign, upper, lower, hand] of [
    [-1, bones.upperArmL, bones.lowerArmL, bones.handL],
    [1, bones.upperArmR, bones.lowerArmR, bones.handR],
  ] as const) {
    upper.getWorldPosition(outward).sub(center).setY(0).normalize();
    const { up, out, forward: ahead } = swing(time, sign);
    reach.copy(UP).multiplyScalar(up).addScaledVector(outward, out).addScaledVector(forward, ahead).normalize();
    aimBone(upper, lower, reach);
    aimBone(lower, hand, reach.addScaledVector(UP, 0.5).normalize());
  }
}
