import { NETWORK } from '@pont/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { Camera } from 'three';
import { send } from '../game/connection';
import { live } from '../game/live';
import { snapshots } from '../game/snapshots';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import type { Controls, InputSource } from '../input/InputSource';
import { CombinedSource } from '../input/CombinedSource';
import { GamepadSource } from '../input/GamepadSource';
import { KeyboardMouseSource } from '../input/KeyboardMouseSource';
import { TouchSource } from '../input/TouchSource';

const CAMERA = { distance: 6.4, height: 1.2, minPitch: -0.3, maxPitch: 1.25, minY: 0.35 };
const CRANE_VIEW = { distance: 13.5, aimHeight: 0.6 };
/** Tangage de caméra pour lequel le personnage regarde droit devant lui. */
const LEVEL_PITCH = 0.3;
/** Une fenêtre est ouverte : le personnage attend, bras ballants. */
const HANDS_OFF: Controls = {
  strafe: 0,
  forward: 0,
  jump: false,
  use: false,
  inspect: false,
  sabotage: false,
  drop: false,
  ability: false,
  emote: false,
  lookYaw: 0,
  lookPitch: 0,
};
/** Sous ce niveau, on suit une chute dans le ravin : la caméra a le droit de descendre. */
const FALLING_Y = -0.5;

/** Lit les commandes, envoie l'intention au serveur et place la caméra. Ne rend rien. */
export function LocalPlayer() {
  const input = useMemo<InputSource>(() => new CombinedSource([new KeyboardMouseSource(), new GamepadSource(), new TouchSource()]), []);
  const { camera, gl } = useThree();
  const { gorge, area } = useLevel();
  // Regard initial vers le pont (+X).
  const look = useRef({ yaw: -Math.PI / 2, pitch: 0.38 });
  const sinceSend = useRef(0);
  const position = useRef(new Vector3());
  const vehicle = useRef(new Vector3());
  const rotation = useRef(new Quaternion());
  const goal = useRef(new Vector3());
  const target = useRef(new Vector3());

  useEffect(() => input.attach(gl.domElement), [input, gl]);

  useFrame(({ clock }, delta) => {
    const { playerId, game, me, isCinematic, menu } = useGameStore.getState();
    if (!playerId) return;
    const read = input.read();
    const controls = menu ? HANDS_OFF : read;
    look.current.yaw += controls.lookYaw;
    look.current.pitch = MathUtils.clamp(look.current.pitch + controls.lookPitch, CAMERA.minPitch, CAMERA.maxPitch);
    const { yaw, pitch } = look.current;

    // Commandes relatives à la caméra -> direction dans le monde.
    let moveX = -Math.sin(yaw) * controls.forward + Math.cos(yaw) * controls.strafe;
    let moveZ = -Math.cos(yaw) * controls.forward - Math.sin(yaw) * controls.strafe;
    const length = Math.hypot(moveX, moveZ);
    if (length > 1) {
      moveX /= length;
      moveZ /= length;
    }

    sinceSend.current += delta;
    if (sinceSend.current >= 1 / NETWORK.inputRate) {
      sinceSend.current = 0;
      const { jump, use, inspect, sabotage, drop, ability, emote } = controls;
      // La caméra est derrière le personnage : il regarde à l'opposé.
      const gaze = { yaw: yaw + Math.PI, pitch: pitch - LEVEL_PITCH };
      send({ type: 'intent', intent: { moveX, moveZ, look: gaze, jump, use, inspect, sabotage, drop, ability, emote } });
    }

    if (!snapshots.sample(playerId, position.current, rotation.current)) return;
    const isTesting = game.phase === 'test' && snapshots.sample('vehicle', vehicle.current, rotation.current);
    // À bord du convoi, la vue du passager vaut toutes les caméras de cinéma.
    if (isTesting && isCinematic && !me.isRiding) {
      // Vue de côté, qui se rapproche au moment où ça casse.
      const { x, y } = vehicle.current;
      const drama = y < 0.4 ? 1 : 0;
      const cameraX = MathUtils.clamp(x, gorge.left + 3, gorge.right - 3);
      // Au-dessus du ravin, juste devant les falaises : plus loin, elles boucheraient la vue.
      const cameraZ = area.halfDepth + 1;
      goal.current.set(Math.min(cameraX + 2, gorge.right - 2), 3.2 - drama * 3.5, cameraZ - drama * 2);
      target.current.set(MathUtils.clamp(x, gorge.left - 6, gorge.right + 2) + 1, Math.max(-7, y) - 1, 0);
      moveCamera(camera, goal.current, target.current, 1 - Math.exp(-delta * 2.6));
    } else {
      const { x, y, z } = position.current;
      const horizontal = Math.cos(pitch) * CAMERA.distance;
      const cameraY = y + CAMERA.height + Math.sin(pitch) * CAMERA.distance;
      if (me.crane && live.crane) {
        // Aux commandes de la grue, on suit le crochet : c'est lui qu'on conduit.
        const [hookX, hookY, hookZ] = live.crane;
        const aim = CRANE_VIEW.aimHeight + hookY * 0.5;
        goal.current.set(
          hookX + Math.sin(yaw) * Math.cos(pitch) * CRANE_VIEW.distance,
          Math.max(1.5, aim + Math.sin(pitch) * CRANE_VIEW.distance),
          hookZ + Math.cos(yaw) * Math.cos(pitch) * CRANE_VIEW.distance,
        );
        target.current.set(hookX, aim, hookZ);
        moveCamera(camera, goal.current, target.current, 1 - Math.exp(-delta * 9));
        return;
      }
      goal.current.set(
        x + Math.sin(yaw) * horizontal,
        y > FALLING_Y ? Math.max(CAMERA.minY, cameraY) : cameraY,
        z + Math.cos(yaw) * horizontal,
      );
      target.current.set(x, y + CAMERA.height, z);
      // Léger retard : la caméra suit sans coller, la souris reste immédiate.
      moveCamera(camera, goal.current, target.current, goal.current.distanceTo(camera.position) > 12 ? 1 : 1 - Math.exp(-delta * 22));
      // Un verre ça va, trois l'horizon s'en va.
      const t = clock.elapsedTime;
      camera.rotateZ(Math.sin(t * 1.4) * 0.028 * me.drinks + (me.highSeconds > 0 ? Math.sin(t * 0.9) * 0.05 : 0));
    }
  });

  return null;
}

const lookTargets = new WeakMap<Camera, Vector3>();

function moveCamera(camera: Camera, goal: Vector3, target: Vector3, blend: number): void {
  const looked = lookTargets.get(camera) ?? target.clone();
  lookTargets.set(camera, looked);
  camera.position.lerp(goal, blend);
  looked.lerp(target, blend);
  camera.lookAt(looked);
  const amount = live.shake * 0.35;
  camera.position.x += (Math.random() - 0.5) * amount;
  camera.position.y += (Math.random() - 0.5) * amount;
  camera.rotateZ((Math.random() - 0.5) * amount * 0.06);
}
