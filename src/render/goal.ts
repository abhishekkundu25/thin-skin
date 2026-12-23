import type { MouldId } from "../core/types";
import { CORES, coreField } from "../geometry/core";
import type { Pose } from "../liquid/pocket";

/** Points on each part of the honey, and directions around it in which it is known how far it reaches. */
const POINTS = 420;
export const WAYS = 90;
/** Everything that is seen lies on the plane of the blade as it looks from the eye. */
const near = (eye: number, z: number): number => eye / (eye - z);

const known = new Map<MouldId, Float32Array>();

/** Points spread over the honey of a mould at rest, packed xyz. Those that lie in another part of it are left out. */
export function honeyPoints(mould: MouldId): Float32Array {
  const before = known.get(mould);
  if (before) return before;
  const field = coreField(CORES[mould]), found: number[] = [], e = 1e-3;
  for (const { at, radii, major = 0 } of CORES[mould])
    for (let i = 0; i < POINTS; i++) {
      // Even steps in height and golden ones around it.
      const up = 1 - (2 * i + 1) / POINTS, turn = 2.39996 * i, out = Math.sqrt(1 - up * up);
      let x: number, y: number, z: number;
      if (major > 0) {
        const wide = major + radii[0] * Math.cos(2 * Math.PI * ((i * 0.618034) % 1)), around = (2 * Math.PI * i) / POINTS;
        [x, y, z] = [wide * Math.cos(around), at[1] + radii[1] * Math.sin(2 * Math.PI * ((i * 0.618034) % 1)), wide * Math.sin(around)];
      } else [x, y, z] = [at[0] + radii[0] * out * Math.cos(turn), at[1] + radii[1] * up, at[2] + radii[2] * out * Math.sin(turn)];
      if (field(x, y, z) < -0.03) continue;
      // Where parts melt together the honey stands out a little farther than each of them.
      for (let k = 0; k < 3; k++) {
        const d = field(x, y, z), gx = (field(x + e, y, z) - field(x - e, y, z)) / (2 * e), gy = (field(x, y + e, z) - field(x, y - e, z)) / (2 * e), gz = (field(x, y, z + e) - field(x, y, z - e)) / (2 * e);
        const step = d / (gx * gx + gy * gy + gz * gz || 1);
        x -= step * gx, y -= step * gy, z -= step * gz;
      }
      found.push(x, y, z);
    }
  const packed = Float32Array.from(found);
  known.set(mould, packed);
  return packed;
}

/**
 * The line that a straight cut has to get inside of, so that no more than `skin` metres are left between it and the honey: the
 * outline of the honey as the eye has it, moved outwards by that. Writes x and y of `WAYS` places around it.
 */
export function goalLine(points: Float32Array, { place, turn: { elements: m }, middle }: Pose, eye: number, skin: number, out: Float32Array): void {
  for (let k = 0; k < WAYS; k++) far[k] = -Infinity;
  for (let i = 0; i < points.length; i += 3) {
    const u = points[i]! - middle.x, v = points[i + 1]! - middle.y, w = points[i + 2]! - middle.z;
    const z = m[2]! * u + m[5]! * v + m[8]! * w + place.z, scale = near(eye, z);
    const x = scale * (m[0]! * u + m[3]! * v + m[6]! * w + place.x), y = scale * (m[1]! * u + m[4]! * v + m[7]! * w + place.y);
    for (let k = 0; k < WAYS; k++) {
      const reach = COS[k]! * x + SIN[k]! * y;
      if (reach > far[k]!) (far[k] = reach), (depth[k] = scale);
    }
  }
  for (let k = 0; k < WAYS; k++) far[k] = far[k]! + skin * depth[k]!;
  // The curve that all these straight lines touch.
  const step = (2 * Math.PI) / WAYS;
  for (let k = 0; k < WAYS; k++) {
    const slope = (far[(k + 1) % WAYS]! - far[(k + WAYS - 1) % WAYS]!) / (2 * step);
    out[2 * k] = far[k]! * COS[k]! - slope * SIN[k]!;
    out[2 * k + 1] = far[k]! * SIN[k]! + slope * COS[k]!;
  }
}

const far = new Float64Array(WAYS), depth = new Float64Array(WAYS);
const COS = Float64Array.from({ length: WAYS }, (_, k) => Math.cos((2 * Math.PI * k) / WAYS)), SIN = Float64Array.from({ length: WAYS }, (_, k) => Math.sin((2 * Math.PI * k) / WAYS));
