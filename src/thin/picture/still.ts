import * as THREE from "three";
import type { BodyShape, BodyState, DeformedSurface, MouldId } from "../../core/types";
import { EYE } from "../../arena/feel";
import { CORES, coreField, createFilled, cutBody, deformSurface } from "../../geometry";
import { polygonise } from "../../geometry/polygonise";
import { poseOf } from "../../liquid";
import type { PocketView } from "../../liquid";
import { FLAVOURS, LIQUIDS, type Stage } from "../../render";
import { honeyOf, Lodging } from "../bench/honey";
import { interiorOf } from "../bench/interior";
import { MM, type Spot } from "../contract";

/** Edge of the cells of the lattice, and of the triangles of the surface. */
const CELL = 0.17, SPACING = 0.04;
/** Of the points on the honey by which it is known where that is. */
const FINE = 0.03;

const wall = new Map<MouldId, Float32Array>();
/** Points on the honey of a mould at rest, packed xyz. */
export function wallOf(mould: MouldId): Float32Array {
  const known = wall.get(mould);
  if (known) return known;
  const { points } = polygonise(coreField(CORES[mould]), [-1.2, -0.1, -1.2], [1.2, 1.7, 1.2], FINE), packed = Float32Array.from(points);
  wall.set(mould, packed);
  return packed;
}

/** Takes points at rest to where they are in the deformed body, cell by cell as the solver has it. */
export function carried({ shape: { lattice: { cells, nodeRest, cellSize } }, position }: Pick<BodyState, "shape" | "position">, points: Float32Array): Float32Array {
  const known = new Map<string, number>(), key = (x: number, y: number, z: number) => `${Math.round(x / cellSize)},${Math.round(y / cellSize)},${Math.round(z / cellSize)}`;
  for (let c = 0; c < cells.length; c += 8) {
    const n = 3 * cells[c]!;
    known.set(key(nodeRest[n]!, nodeRest[n + 1]!, nodeRest[n + 2]!), c);
  }
  const out = new Float32Array(points.length), at = (p: number) => Math.floor(p / cellSize + 1e-6);
  for (let i = 0; i < points.length; i += 3) {
    const i0 = at(points[i]!), j0 = at(points[i + 1]!), k0 = at(points[i + 2]!), c = known.get(`${i0},${j0},${k0}`);
    if (c === undefined) {
      out.fill(NaN, i, i + 3);
      continue;
    }
    const u = points[i]! / cellSize - i0, v = points[i + 1]! / cellSize - j0, w = points[i + 2]! / cellSize - k0;
    for (let corner = 0; corner < 8; corner++) {
      const share = (corner & 1 ? u : 1 - u) * (corner & 2 ? v : 1 - v) * (corner & 4 ? w : 1 - w), n = 3 * cells[c + corner]!;
      for (let axis = 0; axis < 3; axis++) out[i + axis]! += share * position[n + axis]!;
    }
  }
  return out;
}

/** Where points are in the picture, packed xy. The eye is where the blade cuts from. */
export function projected(points: Float32Array): Float32Array {
  const out = new Float32Array((2 * points.length) / 3);
  for (let i = 0, k = 0; i < points.length; i += 3) {
    const near = EYE / (EYE - points[i + 2]!);
    out[k++] = points[i]! * near;
    out[k++] = points[i + 1]! * near;
  }
  return out;
}

/** How far out the farthest of these points lies in a direction, which is where a cut across it first touches them. */
export function farthest(places: Float32Array, angle: number): number {
  const x = Math.cos(angle), y = Math.sin(angle);
  let far = -Infinity;
  for (let i = 0; i < places.length; i += 2) far = Math.max(far, x * places[i]! + y * places[i + 1]!);
  return far;
}

interface Part {
  state: BodyState;
  surface: DeformedSurface;
}

/** A jelly that hangs still in any pose and can be cut, without any physics: for pictures and to measure them. */
export class Still {
  private part!: Part;
  private id = 1;
  private version = 0;
  private readonly middle = new THREE.Vector3();
  readonly at = new THREE.Vector3();
  mould: MouldId = "cube";
  private size = 2.5;
  private look!: { flavour: (typeof FLAVOURS)[number]; filling: (typeof LIQUIDS)[number] | null };

  constructor(private readonly stage: Pick<Stage, "addBody" | "updateBody" | "removeBody" | "setLiquids" | "setInterior">) {
    const still = this;
    stage.setLiquids({
      get version() {
        return still.version;
      },
      film: null, thermostat: null, coarse: false,
      drops: { count: 0 } as never,
      viewOf: (): PocketView => ({ pose: poseOf(still.part.state), surface: { slope: new THREE.Vector3(), height: 1, curve: [0, 0, 0, 0, 0, 0] }, full: 1, inside: null }),
    });
  }

  hang(mould: MouldId, { size = 2.5, flavour = "glass", liquid = "honey" as string | null } = {}): void {
    if (this.part) this.stage.removeBody(this.id);
    this.mould = mould;
    this.size = size;
    this.look = { flavour: FLAVOURS.find(({ id }) => id === flavour) ?? FLAVOURS[0]!, filling: LIQUIDS.find(({ id }) => id === liquid) ?? null };
    const shape = createFilled(mould, CELL, SPACING), box = new THREE.Box3().setFromArray(shape.surface.rest);
    box.getCenter(this.middle);
    this.put(shape);
    this.turn(0);
  }

  /** The same jelly with another liquid, or none. */
  fill(liquid: string | null): void {
    this.look.filling = LIQUIDS.find(({ id }) => id === liquid) ?? null;
    this.refresh();
  }

  private put(shape: BodyShape, position = new Float32Array(shape.lattice.nodeRest.length)): void {
    const { rest } = shape.surface;
    this.part = { state: { id: ++this.id, shape, size: this.size, position, velocity: new Float32Array(position.length) }, surface: { position: new Float32Array(rest.length), normal: new Float32Array(rest.length) } };
  }

  /** Turned around the vertical, then tipped towards the eye and aside. `bend` twists it, to see what a jelly that wobbles does. */
  turn(angle: number, lean = 0, aside = 0, bend = 0): void {
    const { state: { shape, position } } = this.part, { nodeRest } = shape.lattice, p = new THREE.Vector3(), way = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, 0, aside));
    const up = new THREE.Vector3(0, 1, 0), spin = new THREE.Quaternion();
    for (let i = 0; i < nodeRest.length; i += 3) {
      p.fromArray(nodeRest, i).sub(this.middle).multiplyScalar(this.size);
      spin.setFromAxisAngle(up, angle + bend * p.y);
      p.x += 0.35 * bend * p.y * p.y;
      p.applyQuaternion(spin).applyQuaternion(way).add(this.at).toArray(position, i);
    }
    this.refresh();
  }

  /** Cuts along a line of the picture, and keeps the part with the most honey. Returns the skin that is left there, in millimetres. */
  cut(from: Spot, to: Spot): number {
    const eye = new THREE.Vector3(0, 0, EYE), a = new THREE.Vector3(from.x, from.y, 0), b = new THREE.Vector3(to.x, to.y, 0);
    const normal = a.clone().sub(eye).cross(b.clone().sub(eye)).normalize(), { state } = this.part;
    const result = cutBody(state, { origin: [a.x, a.y, 0], normal: [normal.x, normal.y, normal.z], roughness: 0, seed: 1 });
    if (!result) return NaN;
    const centre = CORES[this.mould][0]!.at, field = coreField(CORES[this.mould]);
    const near = ({ shape }: { shape: BodyShape }) => shape.lattice.nodeRest.reduce((least, _, i, rest) => (i % 3 ? least : Math.min(least, Math.hypot(rest[i]! - centre[0], rest[i + 1]! - centre[1], rest[i + 2]! - centre[2]))), Infinity);
    const kept = [...result.pieces].sort((x, y) => near(x) - near(y) || y.shape.volume - x.shape.volume)[0]!;
    this.stage.removeBody(this.id);
    this.put(kept.shape, Float32Array.from({ length: 3 * kept.sourceNode.length }, (_, i) => state.position[3 * kept.sourceNode[Math.floor(i / 3)]! + (i % 3)]!));
    const { rest, kind } = kept.shape.surface;
    let skin = Infinity;
    for (let v = 0; v < kind.length; v++) if (kind[v] === 1) skin = Math.min(skin, field(rest[3 * v]!, rest[3 * v + 1]!, rest[3 * v + 2]!));
    this.refresh();
    return skin * this.size * MM;
  }

  /** Cuts the side of the picture that lies in a direction, so that so many millimetres seem to be left there. */
  shave(angle: number, skin: number): number {
    const x = Math.cos(angle), y = Math.sin(angle), far = farthest(this.outline, angle) + skin / MM;
    return this.cut({ x: far * x - 6 * y, y: far * y + 6 * x }, { x: far * x + 6 * y, y: far * y - 6 * x });
  }

  private refresh(): void {
    const { state, surface } = this.part, { shape, position } = state;
    deformSurface(shape, position, surface);
    this.version++;
    this.stage.addBody(this.id, shape, surface, { ...this.look, mould: this.mould });
    if (this.look.filling) this.stage.setInterior(this.id, interiorOf(honeyOf(this.mould), new Lodging(shape), state, poseOf(state)));
  }

  /** Where the honey is in the picture, as the blade has it: points of its wall, packed xy. */
  get outline(): Float32Array {
    return projected(carried(this.part.state, wallOf(this.mould))).filter(Number.isFinite);
  }
}
