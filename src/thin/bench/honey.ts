import type { BodyShape, BodyState, MouldId } from "../../core/types.ts";
import { CORES, coreField } from "../../geometry/core.ts";
import { MOULD_FIELDS } from "../../geometry/fields.ts";
import { polygonise, type Field } from "../../geometry/polygonise.ts";

export type Vec = [number, number, number];

/** The surface of the honey in a mould at rest, as points spread evenly over it. */
export interface Honey {
  readonly mould: MouldId;
  /** Packed xyz, and the way out of the honey there. */
  readonly points: Float32Array;
  readonly normals: Float32Array;
  /** The part of the whole surface that each stands for. Together they are 1. */
  readonly shares: Float32Array;
  /** How thick the jelly over each is in a whole one: the way to the nearest place outside. */
  readonly walls: Float32Array;
}

/** About how far two points of the honey are apart, and two of the outside that the walls are measured to. */
const SPACING = 0.05, OUTSIDE = 0.06;

const known = new Map<MouldId, Honey>();

export function honeyOf(mould: MouldId): Honey {
  let honey = known.get(mould);
  if (!honey) known.set(mould, (honey = findHoney(mould)));
  return honey;
}

/** Takes over what another thread has found out. */
export function rememberHoney(honey: Honey): void {
  if (!known.has(honey.mould)) known.set(honey.mould, honey);
}

function findHoney(mould: MouldId): Honey {
  const { field, low, high } = MOULD_FIELDS[mould], { points, normals, indices } = polygonise(coreField(CORES[mould]), low, high, SPACING);
  const shares = new Float32Array(points.length / 3);
  let all = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]!, indices[i + 1]!, indices[i + 2]!], at = (k: number, v: number) => points[3 * v + k]! - points[3 * a + k]!;
    const area = Math.hypot(at(1, b) * at(2, c) - at(2, b) * at(1, c), at(2, b) * at(0, c) - at(0, b) * at(2, c), at(0, b) * at(1, c) - at(1, b) * at(0, c));
    for (const v of [a, b, c]) shares[v]! += area;
    all += 3 * area;
  }
  const outside = polygonise(field, low.map((a) => a - OUTSIDE), high.map((a) => a + OUTSIDE), OUTSIDE).points;
  const walls = Float32Array.from(shares, (_, v) => wallAt(field, outside, [points[3 * v]!, points[3 * v + 1]!, points[3 * v + 2]!]));
  return { mould, points: Float32Array.from(points), normals: Float32Array.from(normals), shares: shares.map((area) => area / all), walls };
}

/** How far a place is from the surface of a field, of which some points are known. */
function wallAt(field: Field, outside: Float64Array, p: Vec): number {
  let nearest = 0, least = Infinity;
  for (let i = 0; i < outside.length; i += 3) {
    const far = (outside[i]! - p[0]) ** 2 + (outside[i + 1]! - p[1]) ** 2 + (outside[i + 2]! - p[2]) ** 2;
    if (far < least) (least = far), (nearest = i);
  }
  let foot: Vec = [outside[nearest]!, outside[nearest + 1]!, outside[nearest + 2]!], best = Math.sqrt(least), step = 1;
  for (let i = 0; i < 8; i++) {
    // Along the surface to below the place, less far where that has not come nearer.
    const g = slopeOf(field, foot), square = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1, way: Vec = [p[0] - foot[0], p[1] - foot[1], p[2] - foot[2]];
    const up = (way[0] * g[0] + way[1] * g[1] + way[2] * g[2]) / square, next = ontoSurface(field, [0, 1, 2].map((k) => foot[k]! + step * (way[k]! - up * g[k]!)) as Vec);
    const far = Math.hypot(next[0] - p[0], next[1] - p[1], next[2] - p[2]);
    if (far < best) (best = far), (foot = next);
    else step /= 2;
  }
  return best;
}

/** The gradient of a field, by which a point is brought onto its surface. */
function slopeOf(field: Field, [x, y, z]: Vec): Vec {
  const e = 1e-3;
  return [(field(x + e, y, z) - field(x - e, y, z)) / (2 * e), (field(x, y + e, z) - field(x, y - e, z)) / (2 * e), (field(x, y, z + e) - field(x, y, z - e)) / (2 * e)];
}

function ontoSurface(field: Field, p: Vec): Vec {
  for (let i = 0; i < 3; i++) {
    const g = slopeOf(field, p), step = field(...p) / (g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1);
    p = [p[0] - step * g[0], p[1] - step * g[1], p[2] - step * g[2]];
  }
  return p;
}

/** Goes from a point of a surface to where `cost` is least nearby, in steps that get shorter `rounds` times. */
function slide(field: Field, from: Vec, step: number, rounds: number, cost: (p: Vec) => number): Vec {
  let best = from, least = cost(from);
  for (let round = 0, tries = 0; round < rounds; ) {
    const g = slopeOf(field, best), long = Math.hypot(...g) || 1, n: Vec = [g[0] / long, g[1] / long, g[2] / long];
    const side: Vec = Math.abs(n[1]) < 0.8 ? [n[2], 0, -n[0]] : [0, -n[2], n[1]], wide = Math.hypot(...side);
    const u: Vec = [side[0] / wide, side[1] / wide, side[2] / wide], v: Vec = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    let found = false;
    for (let k = 0; k < 8; k++) {
      const a = step * Math.cos((k * Math.PI) / 4), b = step * Math.sin((k * Math.PI) / 4);
      const p = ontoSurface(field, [best[0] + a * u[0] + b * v[0], best[1] + a * u[1] + b * v[1], best[2] + a * u[2] + b * v[2]]), now = cost(p);
      if (now < least) (best = p), (least = now), (found = true);
    }
    // A long way in small steps means that the start was bad, which is no reason to go on for ever.
    if (!found || ++tries > 24) (step /= 2), round++, (tries = 0);
  }
  return best;
}

/** The cells of a lattice by their place at rest, to find where a point of the jelly is now. */
export class Lodging {
  private readonly cells: Uint32Array;
  private readonly scale: number;
  /** The first cube of the box around them, and how many there are along each axis. */
  private readonly low: Vec = [Infinity, Infinity, Infinity];
  private readonly size: Vec = [0, 0, 0];
  /** Where the corners of the cell in each cube begin in `cells`, or -1. */
  private readonly at: Int32Array;

  constructor({ lattice: { cells, nodeRest, cellSize } }: BodyShape) {
    const { low, size } = this, scale = (this.scale = 1 / cellSize), high: Vec = [-Infinity, -Infinity, -Infinity], cube = (c: number, k: number) => Math.round(nodeRest[3 * cells[c]! + k]! * scale);
    this.cells = cells;
    for (let c = 0; c < cells.length; c += 8) for (let k = 0; k < 3; k++) (low[k] = Math.min(low[k]!, cube(c, k))), (high[k] = Math.max(high[k]!, cube(c, k)));
    for (let k = 0; k < 3; k++) size[k] = high[k]! - low[k]! + 1;
    this.at = new Int32Array(size[0] * size[1] * size[2]).fill(-1);
    for (let c = 0; c < cells.length; c += 8) this.at[cube(c, 0) - low[0] + size[0] * (cube(c, 1) - low[1] + size[1] * (cube(c, 2) - low[2]))] = c;
  }

  /** Whether the jelly at this place at rest is a part of the body. */
  has(x: number, y: number, z: number): boolean {
    return this.cellAt(Math.floor(x * this.scale), Math.floor(y * this.scale), Math.floor(z * this.scale)) >= 0;
  }

  private cellAt(i: number, j: number, k: number): number {
    const { low, size } = this, u = i - low[0], v = j - low[1], w = k - low[2];
    return u >= 0 && v >= 0 && w >= 0 && u < size[0] && v < size[1] && w < size[2] ? this.at[u + size[0] * (v + size[1] * w)]! : -1;
  }

  /** Where a place at rest is now, given where the nodes are. Returns whether it is in the body at all. */
  place(position: ArrayLike<number>, x: number, y: number, z: number, out: { [k: number]: number }, at = 0): boolean {
    const { cells, scale } = this, u = x * scale, v = y * scale, w = z * scale, i = Math.floor(u), j = Math.floor(v), l = Math.floor(w), cell = this.cellAt(i, j, l);
    if (cell < 0) return false;
    const a = u - i, b = v - j, c = w - l;
    let px = 0, py = 0, pz = 0;
    for (let k = 0; k < 8; k++) {
      const much = (k & 1 ? a : 1 - a) * (k & 2 ? b : 1 - b) * (k & 4 ? c : 1 - c), n = 3 * cells[cell + k]!;
      px += much * position[n]!;
      py += much * position[n + 1]!;
      pz += much * position[n + 2]!;
    }
    out[at] = px;
    out[at + 1] = py;
    out[at + 2] = pz;
    return true;
  }
}

/** A plane in the world: dot(normal, p) - far is the distance from it. The normal has length 1. */
export interface Face {
  readonly normal: readonly [number, number, number];
  readonly far: number;
}

/** How far the honey is from a plane on either side, in metres: the least and the most of the distance, and where in the world that is. */
export interface Clearance {
  readonly low: number;
  readonly lowAt: Vec;
  readonly high: number;
  readonly highAt: Vec;
  /** The distance of every point. */
  readonly all: Float32Array;
}

/**
 * Looks at the honey as it lies in the jelly at this moment, bent and stretched with it, and so as it is drawn. Exact to
 * about a hundredth of a millimetre: the nearest points are only where the search begins.
 */
export function clearanceOf(honey: Honey, lodging: Lodging, { position }: Pick<BodyState, "position">, { normal: [nx, ny, nz], far }: Face): Clearance {
  const { points, mould } = honey, all = new Float32Array(points.length / 3), here: Vec = [0, 0, 0];
  let first = 0, last = 0;
  for (let v = 0; v < all.length; v++) {
    lodging.place(position, points[3 * v]!, points[3 * v + 1]!, points[3 * v + 2]!, here);
    all[v] = nx * here[0] + ny * here[1] + nz * here[2] - far;
    if (all[v]! < all[first]!) first = v;
    if (all[v]! > all[last]!) last = v;
  }
  const field = coreField(CORES[mould]), distance = (p: Vec): number => (lodging.place(position, ...p, here) ? nx * here[0] + ny * here[1] + nz * here[2] - far : NaN);
  const end = (v: number, sign: 1 | -1): [number, Vec] => {
    const at = slide(field, [points[3 * v]!, points[3 * v + 1]!, points[3 * v + 2]!], SPACING, 7, (p) => sign * distance(p));
    const found = distance(at);
    return [found, [...here]];
  };
  const [low, lowAt] = end(first, 1), [high, highAt] = end(last, -1);
  return { low, lowAt, high, highAt, all };
}

/** A face of the jelly as triangles, packed xyz for each corner, where they are now and where they are at rest. */
export interface Facet {
  readonly now: readonly number[];
  readonly rest: readonly number[];
}

/** How far a face is from the honey at the least, where that is on the honey, and where on the face. */
export function gapOf({ points, normals, mould }: Honey, lodging: Lodging, { position }: Pick<BodyState, "position">, { now, rest }: Facet): { readonly far: number; readonly at: Vec; readonly from: Vec } {
  let from = 0, first = 0, least = Infinity;
  for (let i = 0; i < rest.length; i += 9) {
    const x = rest[i]!, y = rest[i + 1]!, z = rest[i + 2]!;
    let near = 0, square = Infinity;
    for (let v = 0; v < points.length; v += 3) {
      const dx = points[v]! - x, dy = points[v + 1]! - y, dz = points[v + 2]! - z, far = dx * dx + dy * dy + dz * dz;
      if (far < square) (square = far), (near = v);
    }
    // The honey is nearly flat from there to the next point, but at its rim that can be the last one.
    const up = (x - points[near]!) * normals[near]! + (y - points[near + 1]!) * normals[near + 1]! + (z - points[near + 2]!) * normals[near + 2]!;
    const far = Math.hypot(up, Math.max(0, Math.sqrt(Math.max(0, square - up * up)) - 0.6 * SPACING));
    if (far < least) (least = far), (from = i), (first = near);
  }
  const field = coreField(CORES[mould]), here: Vec = [0, 0, 0];
  let place: Vec = [now[from]!, now[from + 1]!, now[from + 2]!], on: Vec = [points[first]!, points[first + 1]!, points[first + 2]!], best = { far: Infinity, at: here, from: place };
  // From the face to the honey and back, until both stay where they are.
  for (let round = 0; round < 12; round++) {
    const [x, y, z] = place, away = (p: Vec): number => (lodging.place(position, ...p, here) ? Math.hypot(here[0] - x, here[1] - y, here[2] - z) : NaN);
    on = slide(field, on, round ? 0.4 * SPACING : SPACING, 7, away);
    const far = away(on);
    if (!(far < best.far - 1e-6)) break;
    best = { far, at: [...here], from: place };
    place = nearestOn(now, best.at);
  }
  return best;
}

/** The place on some triangles that is nearest to a point. */
function nearestOn(corners: readonly number[], [x, y, z]: Vec): Vec {
  let best: Vec = [NaN, NaN, NaN], least = Infinity;
  const offer = (px: number, py: number, pz: number): void => {
    const far = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
    if (far < least) (least = far), (best = [px, py, pz]);
  };
  for (let i = 0; i < corners.length; i += 9) {
    const at = (k: number) => corners[i + k]!, ux = at(3) - at(0), uy = at(4) - at(1), uz = at(5) - at(2), vx = at(6) - at(0), vy = at(7) - at(1), vz = at(8) - at(2), wx = x - at(0), wy = y - at(1), wz = z - at(2);
    const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, uw = ux * wx + uy * wy + uz * wz, vw = vx * wx + vy * wy + vz * wz, all = uu * vv - uv * uv;
    const s = (vv * uw - uv * vw) / all, t = (uu * vw - uv * uw) / all;
    if (s >= 0 && t >= 0 && s + t <= 1) offer(at(0) + s * ux + t * vx, at(1) + s * uy + t * vy, at(2) + s * uz + t * vz);
    else for (let k = 0; k < 9; k += 3) {
      const l = (k + 3) % 9, ex = at(l) - at(k), ey = at(l + 1) - at(k + 1), ez = at(l + 2) - at(k + 2);
      const r = Math.min(1, Math.max(0, ((x - at(k)) * ex + (y - at(k + 1)) * ey + (z - at(k + 2)) * ez) / (ex * ex + ey * ey + ez * ez || 1)));
      offer(at(k) + r * ex, at(k + 1) + r * ey, at(k + 2) + r * ez);
    }
  }
  return best;
}
