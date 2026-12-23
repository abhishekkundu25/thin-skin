import * as THREE from "three";
import { WAYS } from "./goal";
import { shader } from "./passes";
import trailVertex from "./shaders/lamp/trail.vert.glsl?raw";
import trailFragment from "./shaders/lamp/trail.frag.glsl?raw";
import bladeVertex from "./shaders/lamp/blade.vert.glsl?raw";
import bladeFragment from "./shaders/lamp/blade.frag.glsl?raw";
import goalVertex from "./shaders/lamp/goal.vert.glsl?raw";
import goalFragment from "./shaders/lamp/goal.frag.glsl?raw";
import sparkVertex from "./shaders/lamp/spark.vert.glsl?raw";
import sparkFragment from "./shaders/lamp/spark.frag.glsl?raw";

type Rgb = readonly [number, number, number];

/** What a light can be. The same numbers are in spark.vert.glsl. */
export const Light = {
  /** A small round drop that falls. */
  Bead: 0,
  /** A line, from `x`, `y` on along `dx`, `dy`, that closes to its middle. */
  Flash: 1,
  /** A thin ring that gets as large as `size`. */
  Ring: 2,
  /** A streak that flies and gets slower. */
  Glint: 3,
  /** A star with four points that opens and closes. */
  Star: 4,
  /** A spark that runs from `x`, `y` to `dx`, `dy` from there, with a tail. */
  Run: 5,
  /** Soft light all around, as wide as `size`. */
  Glow: 6,
} as const;

export interface LightOptions {
  readonly kind: (typeof Light)[keyof typeof Light];
  readonly x: number;
  readonly y: number;
  /** Metres in a second, or for a line or a run where it ends, seen from its start. */
  readonly dx?: number;
  readonly dy?: number;
  readonly size: number;
  /** Seconds. */
  readonly life: number;
  /** As the screen shows it, from 0 to 1, and how strong. */
  readonly color: Rgb;
  readonly power?: number;
  /** Seconds from now. */
  readonly wait?: number;
  /** Downward acceleration. */
  readonly fall?: number;
}

const MOST = 260, FLOATS = 12;
/** Points along the way of the finger. */
export const SAMPLES = 24;

/**
 * Everything that is only light or line, over the finished picture and always at the full size of the screen: the blade,
 * where it is going to cut, the goal, sparks. Sparks know their whole way at birth, so they cost the page nothing.
 */
export class Overlay {
  readonly scene = new THREE.Scene();
  /** Seconds. What falls follows the time of the bench, and light its own. */
  time = 0;
  benchTime = 0;
  /** The straight cut that is about to be made: from where to where, how much of it the finger has made, and how strongly it shows. */
  readonly aim = new THREE.Vector4();
  reached = 0;
  aimed = 0;
  /** How strongly the way of the finger shows. */
  glow = 1;
  /** How strongly the goal shows, and from 0 to 1 whether it has just been met. */
  goal = 0;
  met = 0;
  private readonly trail: THREE.Mesh;
  private readonly blade: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly sparks: THREE.Mesh;
  private readonly points = new THREE.InterleavedBuffer(new Float32Array(12 * SAMPLES), 6).setUsage(THREE.DynamicDrawUsage) as THREE.InterleavedBuffer;
  private readonly goalPoints = new THREE.InterleavedBuffer(new Float32Array(12 * (WAYS + 1)), 6).setUsage(THREE.DynamicDrawUsage) as THREE.InterleavedBuffer;
  private readonly data = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * FLOATS), FLOATS).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
  private readonly uniforms;
  private next = 0;
  /** When the last of them is gone. */
  private until = 0;
  private benchUntil = 0;

  /** `seen` tells which jelly is the nearest for each pixel, and `hanging` which one hangs there. The goal is only drawn in that. */
  constructor(half: THREE.Vector2, seen: THREE.Texture, hanging: THREE.IUniform<number>) {
    this.uniforms = {
      uHalf: { value: half }, uTime: { value: 0 }, uBenchTime: { value: 0 }, uPoint: { value: 0.01 }, uFrontRest: { value: seen }, uFaceCore: hanging,
      uAim: { value: this.aim }, uReached: { value: 0 }, uAimed: { value: 0 }, uTrail: { value: 1 }, uGoal: { value: 0 }, uMet: { value: 0 },
    };
    const over = { uniforms: this.uniforms, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide } as const;
    const band = (buffer: THREE.InterleavedBuffer, count: number): THREE.BufferGeometry => {
      const geometry = new THREE.BufferGeometry(), index: number[] = [];
      geometry.setAttribute("aPlace", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
      geometry.setAttribute("aAcross", new THREE.InterleavedBufferAttribute(buffer, 2, 4));
      for (let i = 0; i < count - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
      geometry.setIndex(index);
      return geometry;
    };
    this.trail = new THREE.Mesh(band(this.points, SAMPLES), shader({ vertex: trailVertex, fragment: trailFragment, ...over }));
    this.ring = new THREE.Mesh(band(this.goalPoints, WAYS + 1), shader({ vertex: goalVertex, fragment: goalFragment, ...over }));

    const square = new THREE.BufferGeometry();
    square.setDrawRange(0, 6);
    square.setIndex([0, 1, 2, 2, 1, 3]);
    this.blade = new THREE.Mesh(square, shader({ vertex: bladeVertex, fragment: bladeFragment, ...over }));

    const squares = new THREE.InstancedBufferGeometry();
    squares.setIndex([0, 1, 2, 2, 1, 3]);
    (this.data.array as Float32Array).fill(-1e3);
    squares.setAttribute("aWay", new THREE.InterleavedBufferAttribute(this.data, 4, 0));
    squares.setAttribute("aTime", new THREE.InterleavedBufferAttribute(this.data, 4, 4));
    squares.setAttribute("aColor", new THREE.InterleavedBufferAttribute(this.data, 4, 8));
    squares.instanceCount = MOST;
    this.sparks = new THREE.Mesh(squares, shader({ vertex: sparkVertex, fragment: sparkFragment, ...over }));

    [this.ring, this.sparks, this.trail, this.blade].forEach((mesh, order) => {
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.scene.add(mesh);
    });
    this.trail.visible = this.ring.visible = this.blade.visible = false;
  }

  /** Metres that a pixel of the page is wide. */
  set point(metres: number) {
    this.uniforms.uPoint.value = metres;
  }

  /** `points` has x, y, how wide and how old for each, the newest first, `count` how many there are. */
  setTrail(points: Float32Array, count: number): void {
    this.trail.visible = count > 1;
    if (count > 1) lay(points, 4, count, this.points, SAMPLES, false);
  }

  /** x and y of the places around the honey that the goal goes through, or null for none. */
  setGoal(points: Float32Array | null): void {
    this.ring.visible = points !== null && this.goal > 0.005;
    if (points && this.ring.visible) lay(points, 2, WAYS, this.goalPoints, WAYS + 1, true);
  }

  add({ kind, x, y, dx = 0, dy = 0, size, life, color, power = 1, wait = 0, fall = 0 }: LightOptions): void {
    const falls = kind === Light.Bead, born = (falls ? this.benchTime : this.time) + wait, at = FLOATS * this.next;
    (this.data.array as Float32Array).set([x, y, dx, dy, born, life, size, kind, color[0] * power, color[1] * power, color[2] * power, fall], at);
    this.data.addUpdateRange(at, FLOATS);
    this.data.needsUpdate = true;
    this.next = (this.next + 1) % MOST;
    if (falls) this.benchUntil = Math.max(this.benchUntil, born + life);
    else this.until = Math.max(this.until, born + life);
  }

  /** Whether there is anything to draw. */
  prepare(): boolean {
    const { uTime, uBenchTime, uReached, uAimed, uTrail, uGoal, uMet } = this.uniforms;
    uTime.value = this.time;
    uBenchTime.value = this.benchTime;
    uReached.value = this.reached;
    uAimed.value = this.aimed;
    uTrail.value = this.glow;
    uGoal.value = this.goal;
    uMet.value = this.met;
    this.blade.visible = this.aimed > 0.005;
    this.sparks.visible = this.time < this.until || this.benchTime < this.benchUntil;
    return this.sparks.visible || this.trail.visible || this.blade.visible || this.ring.visible;
  }

  /** Shows all of it once, so that its shaders are compiled. */
  show(): void {
    this.trail.visible = this.ring.visible = this.blade.visible = this.sparks.visible = true;
  }

  dispose(): void {
    for (const { geometry, material } of [this.trail, this.ring, this.blade, this.sparks]) {
      geometry.dispose();
      (material as THREE.Material).dispose();
    }
  }
}

/** Lays a band along points: for each two vertices with the place, the direction across, the side with the width, and how far along. */
function lay(points: Float32Array, stride: number, count: number, buffer: THREE.InterleavedBuffer, samples: number, isClosed: boolean): void {
  const to = buffer.array as Float32Array, last = count - 1, place = (i: number): number => stride * (isClosed ? (i + count) % count : Math.min(last, Math.max(0, i)));
  let nx = 0, ny = 1, way = 0;
  for (let i = 0; i < samples; i++) {
    const at = place(i), before = place(i - 1), after = place(i + 1), dx = points[after]! - points[before]!, dy = points[after + 1]! - points[before + 1]!, long = Math.hypot(dx, dy);
    if (long > 1e-5) (nx = -dy / long), (ny = dx / long);
    if (isClosed && i > 0) way += Math.hypot(points[at]! - points[before]!, points[at + 1]! - points[before + 1]!);
    for (let side = 0; side < 2; side++) {
      const k = 6 * (2 * i + side);
      to[k] = points[at]!, to[k + 1] = points[at + 1]!, to[k + 2] = nx, to[k + 3] = ny;
      to[k + 4] = (2 * side - 1) * (isClosed ? 1 : points[at + 2]!), to[k + 5] = isClosed ? way : points[at + 3]!;
    }
  }
  buffer.needsUpdate = true;
}
