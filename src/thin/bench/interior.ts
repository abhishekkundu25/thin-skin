import type { BodyState } from "../../core/types.ts";
import { toRest, toWorld, type Pose } from "../../liquid/pocket.ts";
import type { Honey, Lodging, Vec } from "./honey.ts";
import * as THREE from "three";

/** Points along each edge of the grid. Eight leave an outline that is off by less than a tenth of a millimetre while the jelly is at its wildest. */
const COUNT = 8;
/** So far the box goes beyond the honey, as a part of its size. */
const ROOM = 0.06;

/**
 * Where the inside of a jelly is at rest, for places in a box of the world around its honey. A jelly that wobbles is bent
 * inside as well, so nobody can tell that from its two faces alone. Between the points it is nearly straight.
 */
export interface Interior {
  /** The lowest corner of the box, and its size. */
  readonly from: Vec;
  readonly size: Vec;
  readonly count: number;
  /** For each point its place at rest as x, y and z, and a 1. x runs fastest, then y. */
  readonly rest: Float32Array;
}

/** Finds it again for the jelly as it is now. What is in `out` is written over, and the next one is found sooner. */
export function interiorOf({ points }: Honey, lodging: Lodging, { position }: Pick<BodyState, "position">, pose: Pose, out: Interior = { from: [0, 0, 0], size: [1, 1, 1], count: COUNT, rest: new Float32Array(4 * COUNT ** 3).fill(1) }): Interior {
  const { from, size, count, rest } = out, here: Vec = [0, 0, 0], low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], p = new THREE.Vector3();
  for (let v = 0; v < points.length; v += 21) {
    toWorld(pose, points[v]!, points[v + 1]!, points[v + 2]!, p).toArray(here);
    for (let k = 0; k < 3; k++) (low[k] = Math.min(low[k]!, here[k]!)), (high[k] = Math.max(high[k]!, here[k]!));
  }
  for (let k = 0; k < 3; k++) {
    const room = ROOM * (high[k]! - low[k]!) + 0.05;
    from[k] = low[k]! - room;
    size[k] = high[k]! - low[k]! + 2 * room;
  }
  /** By how much each differs from the straight map, and whether that is known, because the place is in the jelly. */
  const off = new Float32Array(3 * count ** 3), isKnown = new Uint8Array(count ** 3), m = pose.back.elements, step = size.map((a) => a / (count - 1));
  for (let n = 0; n < count ** 3; n++) {
    const x = from[0] + step[0]! * (n % count), y = from[1] + step[1]! * (Math.floor(n / count) % count), z = from[2] + step[2]! * Math.floor(n / count ** 2);
    toRest(pose, x, y, z, p).toArray(rest, 4 * n);
    // The one before is a good guess.
    let a = 0, b = 0, c = 0;
    if (n % count && isKnown[n - 1]) (a = off[3 * n - 3]!), (b = off[3 * n - 2]!), (c = off[3 * n - 1]!);
    for (let i = 0; i < 6; i++) {
      if (!lodging.place(position, p.x + a, p.y + b, p.z + c, here)) break;
      const dx = x - here[0], dy = y - here[1], dz = z - here[2];
      if (dx * dx + dy * dy + dz * dz < 1e-7) {
        isKnown[n] = 1;
        break;
      }
      a += m[0]! * dx + m[3]! * dy + m[6]! * dz;
      b += m[1]! * dx + m[4]! * dy + m[7]! * dz;
      c += m[2]! * dx + m[5]! * dy + m[8]! * dz;
    }
    if (isKnown[n]) (off[3 * n] = a), (off[3 * n + 1] = b), (off[3 * n + 2] = c);
  }
  goOn(off, isKnown, count);
  for (let n = 0; n < count ** 3; n++) for (let k = 0; k < 3; k++) rest[4 * n + k]! += off[3 * n + k]!;
  return out;
}

/** Carries it on beyond the jelly, where a cut has taken that away: straight on from two points in a row, or else from one. */
function goOn(off: Float32Array, isKnown: Uint8Array, count: number): void {
  const strides = [1, count, count * count], sum: Vec = [0, 0, 0];
  for (let round = 0; round < 2 * count; round++) {
    const found: number[] = [];
    for (let n = 0; n < isKnown.length; n++) {
      if (isKnown[n]) continue;
      let weight = 0;
      sum.fill(0);
      for (let k = 0; k < 3; k++) {
        const at = Math.floor(n / strides[k]!) % count;
        for (const way of [1, -1]) {
          const one = at + way < 0 || at + way >= count ? -1 : n + way * strides[k]!, two = at + 2 * way < 0 || at + 2 * way >= count ? -1 : n + 2 * way * strides[k]!;
          if (one < 0 || isKnown[one] !== 1) continue;
          const isStraight = two >= 0 && isKnown[two] === 1, much = isStraight ? 1 : 0.01;
          for (let i = 0; i < 3; i++) sum[i]! += much * (isStraight ? 2 * off[3 * one + i]! - off[3 * two + i]! : off[3 * one + i]!);
          weight += much;
        }
      }
      if (weight === 0) continue;
      for (let i = 0; i < 3; i++) off[3 * n + i] = sum[i]! / weight;
      found.push(n);
    }
    if (found.length === 0) return;
    for (const n of found) isKnown[n] = 1;
  }
}
