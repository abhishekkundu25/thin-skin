import type { SurfaceMesh } from "../core/types";
import { SurfaceKind } from "../core/types";
import type { Field } from "../geometry/polygonise";

/** One flat face that a cut has left, at rest: the jelly lies where dot(normal, p) < reach. */
export interface Face {
  readonly normal: readonly [number, number, number];
  readonly reach: number;
  /** How near the honey is to it, and where it is nearest. */
  readonly skin: number;
  readonly at: readonly [number, number, number];
}

/** Two vertices lie on the same face when their normals and their planes differ by less than this. */
const ALIKE = 0.995, FLAT = 0.03;

/**
 * Finds the faces of all cuts in the mesh of a jelly, those with the least skin first. The mesh says best what is still
 * there: a later cut can have taken a face away.
 */
export function facesOf({ rest, restNormal, kind }: SurfaceMesh, honey: Field): Face[] {
  const found: { normal: number[]; count: number; sum: number; skin: number; at: number }[] = [];
  for (let v = 0, i = 0; v < kind.length; v++, i += 3) {
    if (kind[v] !== SurfaceKind.Cut) continue;
    const x = rest[i]!, y = rest[i + 1]!, z = rest[i + 2]!, nx = restNormal[i]!, ny = restNormal[i + 1]!, nz = restNormal[i + 2]!, reach = nx * x + ny * y + nz * z;
    let face = found.find(({ normal: [a, b, c], sum, count }) => a! * nx + b! * ny + c! * nz > ALIKE && Math.abs(sum / count - reach) < FLAT);
    if (!face) found.push((face = { normal: [nx, ny, nz], count: 0, sum: 0, skin: Infinity, at: i }));
    face.sum += reach;
    face.count++;
    const skin = honey(x, y, z);
    if (skin < face.skin) (face.skin = skin), (face.at = i);
  }
  return found
    .map(({ normal, sum, count, skin, at }) => ({ normal: normal as unknown as Face["normal"], reach: sum / count, skin, at: [rest[at]!, rest[at + 1]!, rest[at + 2]!] as const }))
    .sort((a, b) => a.skin - b.skin);
}
