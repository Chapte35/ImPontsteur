import { NETWORK } from '@pont/shared';
import type { EntityTransform } from '@pont/shared';
import { Quaternion, Vector3 } from 'three';

interface Snapshot {
  time: number;
  transforms: Map<string, EntityTransform>;
}

const MAX_SNAPSHOTS = 30;
const TELEPORT_DISTANCE = 3;

/**
 * Tampon des positions reçues, hors de React : un re-rendu à chaque instantané serait ruineux.
 * On affiche légèrement dans le passé pour toujours interpoler entre deux instantanés connus.
 */
class SnapshotBuffer {
  private snapshots: Snapshot[] = [];
  /** Horloge locale moins horloge serveur, au plus proche de la latence minimale observée. */
  private clockOffset: number | null = null;
  private readonly nextPosition = new Vector3();
  private readonly nextRotation = new Quaternion();

  push(time: number, transforms: EntityTransform[]): void {
    const offset = performance.now() - time;
    this.clockOffset =
      this.clockOffset === null || offset < this.clockOffset
        ? offset
        : this.clockOffset + (offset - this.clockOffset) * 0.02;
    this.snapshots.push({ time, transforms: new Map(transforms.map((item) => [item[0], item])) });
    if (this.snapshots.length > MAX_SNAPSHOTS) this.snapshots.shift();
  }

  clear(): void {
    this.snapshots = [];
    this.clockOffset = null;
  }

  /** Écrit la pose interpolée dans les objets fournis. Retourne false si l'entité est inconnue. */
  sample(id: string, position: Vector3, rotation: Quaternion): boolean {
    const latest = this.snapshots.at(-1);
    if (!latest || this.clockOffset === null) return false;
    const renderTime = performance.now() - this.clockOffset - NETWORK.interpolationDelayMs;
    let nextIndex = this.snapshots.findIndex((snapshot) => snapshot.time >= renderTime);
    if (nextIndex === -1) nextIndex = this.snapshots.length - 1;
    const next = this.snapshots[nextIndex] ?? latest;
    const previous = this.snapshots[nextIndex - 1] ?? next;
    const to = next.transforms.get(id) ?? latest.transforms.get(id);
    if (!to) return false;
    const known = previous.transforms.get(id) ?? to;
    // Réapparition : on saute au nouvel endroit au lieu de traverser le décor.
    const isTeleport = Math.hypot(to[1] - known[1], to[2] - known[2], to[3] - known[3]) > TELEPORT_DISTANCE;
    const from = isTeleport ? to : known;
    const span = next.time - previous.time;
    const alpha = span > 0 ? Math.min(1, Math.max(0, (renderTime - previous.time) / span)) : 1;

    position.set(from[1], from[2], from[3]).lerp(this.nextPosition.set(to[1], to[2], to[3]), alpha);
    rotation.set(from[4], from[5], from[6], from[7]).slerp(this.nextRotation.set(to[4], to[5], to[6], to[7]), alpha);
    return true;
  }
}

export const snapshots = new SnapshotBuffer();
