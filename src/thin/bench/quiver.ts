import * as THREE from "three";
import type { Flight, Flyer } from "../../arena/flight";
import { toWorld, type Pose } from "../../liquid/pocket";
import { QUIVER } from "./feel";

/** A place where the skin over the honey is thin: on the honey at rest, the way out through the skin there, and how many millimetres are left. */
export interface Thin {
  readonly at: THREE.Vector3;
  readonly out: THREE.Vector3;
  readonly skin: number;
}

/**
 * The honey presses against its skin from inside. Where that is thin it bulges a little and trembles. This moves the jelly
 * itself, and the honey and the skin go together, so there is as much skin as was told, and it is drawn and cut where it is.
 */
export function quiver(flight: Flight, body: Flyer, pose: Pose, thin: readonly Thin[], time: number, dt: number): void {
  const { from, press, shake, reach, beats: [one, two, slow] } = QUIVER, across = pose.back.clone().transpose();
  thin.forEach(({ at, out, skin }, k) => {
    if (skin >= from) return;
    const much = (1 - skin / from) ** 2, place = toWorld(pose, at.x, at.y, at.z), way = out.clone().applyMatrix3(across).normalize(), wide = reach * body.size;
    // Never twice the same, and it comes and goes.
    const t = time + 1.7 * k, trembles = Math.sin(6.283 * one * t) * Math.sin(6.283 * two * t + k) * (0.6 + 0.4 * Math.sin(6.283 * slow * t));
    const push = way.multiplyScalar(much * (press + shake * trembles) * dt);
    flight.push(body, (x, y, z, v, i) => {
      const near = 1 - ((x - place.x) ** 2 + (y - place.y) ** 2 + (z - place.z) ** 2) / (wide * wide);
      if (near <= 0) return;
      v[i]! += near * push.x;
      v[i + 1]! += near * push.y;
      v[i + 2]! += near * push.z;
    });
  });
}
