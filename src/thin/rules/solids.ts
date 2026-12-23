/** The moulds as points, for a bench without jelly. Lengths are those of the mould, as seen from its middle. */
import type { MouldId } from "../../core/types.ts";
import { CORES, coreField } from "../../geometry/core.ts";
import { MOULD_FIELDS } from "../../geometry/fields.ts";
import { polygonise, type Field } from "../../geometry/polygonise.ts";

export interface Solid {
  /** Spread evenly through all of it, with the honey, packed xyz. */
  readonly inside: Float32Array;
  /** On the surface of the honey. */
  readonly honey: Float32Array;
  /** The part of that surface which each of them stands for, and how thick the jelly over it is. */
  readonly share: Float32Array;
  readonly wall: Float32Array;
  /** The surface of the jelly and that of the honey, to be drawn. Three points for each triangle. */
  readonly surface: Float32Array;
  readonly pocket: Float32Array;
  /** How far it is from a point of the honey straight out of the jelly. `way` is one long. */
  thick(point: number, way: readonly [number, number, number]): number;
}

/** Between two points of the honey. The skin is off by no more than a hundredth of a millimetre then. */
const FINE = 0.035;
const COARSE = 0.075, POCKET = 0.09;
/** About how many points are inside. */
const MANY = 3000;

const known = new Map<MouldId, Solid>();

export function solidOf(mould: MouldId): Solid {
  let solid = known.get(mould);
  if (!solid) known.set(mould, (solid = make(mould)));
  return solid;
}

function make(mould: MouldId): Solid {
  const { field, low, high } = MOULD_FIELDS[mould];
  const step = Math.cbrt(((high[0] - low[0]) * (high[1] - low[1]) * (high[2] - low[2])) / (2 * MANY)), points: number[] = [], middle = [0, 0, 0];
  // Each second layer is moved by half a step, so that no cut takes a whole layer at once.
  for (let y = low[1], j = 0; y < high[1]; y += step, j++)
    for (let x = low[0] + (j % 2) * 0.5 * step; x < high[0]; x += step)
      for (let z = low[2] + (j % 3) * 0.33 * step; z < high[2]; z += step) if (field(x, y, z) < 0) points.push(x, y, z);
  points.forEach((a, i) => (middle[i % 3]! += (3 * a) / points.length));
  // Everything turns around the vertical through 0, which is not the middle of all of them.
  const seen = (list: ArrayLike<number>) => Float32Array.from(list, (a, i) => a - (i % 3 === 1 ? middle[1]! : 0));

  const pocket = polygonise(coreField(CORES[mould]), low, high, FINE), share = new Float32Array(pocket.points.length / 3);
  let all = 0;
  for (let i = 0; i < pocket.indices.length; i += 3) {
    const at = (k: number, n: number) => pocket.points[3 * pocket.indices[i + n]! + k]! - pocket.points[3 * pocket.indices[i]! + k]!;
    const area = Math.hypot(at(1, 1) * at(2, 2) - at(2, 1) * at(1, 2), at(2, 1) * at(0, 2) - at(0, 1) * at(2, 2), at(0, 1) * at(1, 2) - at(1, 1) * at(0, 2));
    for (let n = 0; n < 3; n++) share[pocket.indices[i + n]!]! += area;
    all += 3 * area;
  }
  const honey = seen(pocket.points);
  const triangles = (of: Field, spacing: number) => {
    const { points: p, indices } = polygonise(of, low, high, spacing);
    return seen(Array.from(indices).flatMap((v) => [...p.subarray(3 * v, 3 * v + 3)]));
  };
  return {
    inside: seen(points),
    honey,
    share: share.map((area) => area / all),
    // The formulas of the moulds are nearly distances.
    wall: share.map((_, v) => -field(pocket.points[3 * v]!, pocket.points[3 * v + 1]!, pocket.points[3 * v + 2]!)),
    surface: triangles(field, COARSE),
    pocket: triangles(coreField(CORES[mould]), POCKET),
    thick(point, [x, y, z]) {
      let far = 0;
      for (let i = 0; i < 40; i++) {
        const next = -field(honey[3 * point]! + far * x, honey[3 * point + 1]! + middle[1]! + far * y, honey[3 * point + 2]! + far * z);
        if (next < 1e-4) break;
        far += next;
      }
      return far;
    },
  };
}
