import type { MouldId } from "../core/types";
import { CORES, coreField } from "../geometry/core";
import type { Pose } from "../liquid/pocket";
import type { Interior } from "./stage";

/** Points on each part of the honey, and more on one that is a ring. */
const POINTS = 420, ON_RING = 1300;
/** Directions around it in which it is known how far it reaches. */
export const WAYS = 90;
/** Everything that is seen lies on the plane of the blade as it looks from the eye. */
const near = (eye: number, z: number): number => eye / (eye - z);

const known = new Map<MouldId, Float32Array>();

/** Points spread over the honey of a mould at rest, packed xyz. Those that lie in another part of it are left out. */
export function honeyPoints(mould: MouldId): Float32Array {
  const before = known.get(mould);
  if (before) return before;
  const field = coreField(CORES[mould]), found: number[] = [], e = 1e-3;
  for (const { at, radii, major = 0 } of CORES[mould]) {
    const count = major > 0 ? ON_RING : POINTS;
    for (let i = 0; i < count; i++) {
      // Even steps in height and golden ones around it.
      const up = 1 - (2 * i + 1) / count, turn = 2.39996 * i, out = Math.sqrt(1 - up * up);
      let x: number, y: number, z: number;
      if (major > 0) {
        const wide = major + radii[0] * Math.cos(2 * Math.PI * ((i * 0.618034) % 1)), around = (2 * Math.PI * i) / count;
        [x, y, z] = [wide * Math.cos(around), at[1] + radii[1] * Math.sin(2 * Math.PI * ((i * 0.618034) % 1)), wide * Math.sin(around)];
      } else [x, y, z] = [at[0] + radii[0] * out * Math.cos(turn), at[1] + radii[1] * up, at[2] + radii[2] * out * Math.sin(turn)];
      if (field(x, y, z) < -0.03) continue;
      // Where parts melt together the honey stands out a little farther than each of them.
      for (let k = 0; k < 8; k++) {
        const d = field(x, y, z), gx = (field(x + e, y, z) - field(x - e, y, z)) / (2 * e), gy = (field(x, y + e, z) - field(x, y - e, z)) / (2 * e), gz = (field(x, y, z + e) - field(x, y, z - e)) / (2 * e);
        const step = d / (gx * gx + gy * gy + gz * gz || 1);
        x -= step * gx, y -= step * gy, z -= step * gz;
      }
      found.push(x, y, z);
    }
  }
  const packed = Float32Array.from(found);
  known.set(mould, packed);
  return packed;
}

/**
 * The line that a straight cut has to get inside of, so that no more than `skin` metres are left between it and the honey: the
 * outline of the honey as the eye has it, moved outwards by that. Writes x and y of `WAYS` places around it.
 */
export function goalLine(points: Float32Array, { place, turn: { elements: m }, middle }: Pose, interior: Interior | null, eye: number, skin: number, out: Float32Array): void {
  const count = points.length / 3;
  if (seen.length < 3 * count) seen = new Float64Array(3 * count);
  let cx = 0, cy = 0;
  for (let i = 0; i < 3 * count; i += 3) {
    let u = points[i]! - middle.x, v = points[i + 1]! - middle.y, w = points[i + 2]! - middle.z, x = 0, y = 0, z = 0;
    for (let round = 0; ; round++) {
      x = m[0]! * u + m[3]! * v + m[6]! * w + place.x, y = m[1]! * u + m[4]! * v + m[7]! * w + place.y, z = m[2]! * u + m[5]! * v + m[8]! * w + place.z;
      if (!interior || round === 2) break;
      // What is there really is another place at rest, by which it goes on to the right one.
      restIn(interior, x, y, z);
      u += points[i]! - found[0]!, v += points[i + 1]! - found[1]!, w += points[i + 2]! - found[2]!;
    }
    const scale = near(eye, z);
    seen[i] = x * scale, seen[i + 1] = y * scale, seen[i + 2] = scale;
    cx += seen[i]! / count, cy += seen[i + 1]! / count;
  }
  far.fill(-Infinity);
  for (let i = 0; i < 3 * count; i += 3) {
    const x = seen[i]!, y = seen[i + 1]!, scale = seen[i + 2]!, first = Math.round(((Math.atan2(y - cy, x - cx) / (2 * Math.PI)) * WAYS + WAYS)) - WAYS / 4;
    // From the middle of it, a place is never the farthest in a direction that points away from it. The skin looks larger where it
    // is nearer to the eye, so it belongs to each place: the line around all of them never folds over itself.
    for (let n = 0; n <= WAYS / 2; n++) {
      const k = Math.floor(first + n) % WAYS, reach = COS[k]! * x + SIN[k]! * y + skin * scale;
      if (reach > far[k]!) far[k] = reach;
    }
  }
  // The curve that all these straight lines touch.
  const step = (2 * Math.PI) / WAYS;
  for (let k = 0; k < WAYS; k++) {
    const slope = (far[(k + 1) % WAYS]! - far[(k + WAYS - 1) % WAYS]!) / (2 * step);
    out[2 * k] = far[k]! * COS[k]! - slope * SIN[k]!;
    out[2 * k + 1] = far[k]! * SIN[k]! + slope * COS[k]!;
  }
}

const found = new Float64Array(3);
/** The place at rest of one in the world, between the points of the grid. */
function restIn({ from, size, count, rest }: Interior, x: number, y: number, z: number): void {
  const most = count - 1, at = (p: number, k: number): number => Math.min(most - 1e-6, Math.max(0, ((p - from[k]!) / size[k]!) * most));
  const a = at(x, 0), b = at(y, 1), c = at(z, 2), i = Math.floor(a), j = Math.floor(b), l = Math.floor(c), u = a - i, v = b - j, w = c - l;
  found.fill(0);
  for (let corner = 0; corner < 8; corner++) {
    const much = (corner & 1 ? u : 1 - u) * (corner & 2 ? v : 1 - v) * (corner & 4 ? w : 1 - w), n = 4 * (i + (corner & 1) + count * (j + ((corner >> 1) & 1) + count * (l + (corner >> 2))));
    for (let k = 0; k < 3; k++) found[k]! += much * rest[n + k]!;
  }
}

/** x, y and how much larger it looks, for each point. */
let seen = new Float64Array(0);
const far = new Float64Array(WAYS);
const COS = Float64Array.from({ length: WAYS }, (_, k) => Math.cos((2 * Math.PI * k) / WAYS)), SIN = Float64Array.from({ length: WAYS }, (_, k) => Math.sin((2 * Math.PI * k) / WAYS));
