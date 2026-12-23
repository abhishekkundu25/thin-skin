import * as THREE from "three";
import type { Liquids } from "../liquid";
import type { BodyShape, DeformedSurface, MouldId } from "../core/types";
import { Governor } from "../app/governor";
import { BakedCube } from "./cube";
import { Cores } from "./cores";
import { CORES, coreField } from "../geometry/core";
import { MM } from "../thin/contract";
import { facesOf, isSame, type Face } from "./faces";
import { goalLine, honeyPoints, WAYS } from "./goal";
import { Overlay } from "./overlay";
import { lookThrough } from "./eye";
import { LIQUIDS, MEDIA, mediumIndex } from "./flavours";
import { Herd } from "./herd";
import type { Look } from "./look";
import { clear, drawsFloats, floatTarget, screenMesh, ScreenPass, screenShader, shader, type Uniforms } from "./passes";
import { Skin } from "./skin";
import { seenThrough } from "./clear";
import pocketsChunk from "./shaders/pockets.glsl?raw";
import toneChunk from "./shaders/air/tone.glsl?raw";
import faceChunk from "./shaders/lamp/face.glsl?raw";
import formChunk from "./shaders/lamp/form.glsl?raw";
import facesVertex from "./shaders/lamp/faces.vert.glsl?raw";
import facesFragment from "./shaders/lamp/faces.frag.glsl?raw";
import honeyChunk from "./shaders/lamp/honey.glsl?raw";
import lightChunk from "./shaders/lamp/light.glsl?raw";
import jellyFragment from "./shaders/lamp/jelly.frag.glsl?raw";
import roomFragment from "./shaders/lamp/room.frag.glsl?raw";
import wallFragment from "./shaders/lamp/wall.frag.glsl?raw";
import stretchFragment from "./shaders/lamp/stretch.frag.glsl?raw";
import copyFragment from "./shaders/lamp/copy.frag.glsl?raw";
import dustVertex from "./shaders/lamp/dust.vert.glsl?raw";
import dustFragment from "./shaders/lamp/dust.frag.glsl?raw";
import bloomFragment from "./shaders/air/bloom.frag.glsl?raw";
import bloomUpFragment from "./shaders/air/bloomup.frag.glsl?raw";
import developFragment from "./shaders/lamp/develop.frag.glsl?raw";

/** How the room feels. Whoever turns what happens into light sets it, and the picture follows. */
export interface Mood {
  /** Real seconds, for light that moves by itself, and those of the bench, in which dust drifts. */
  clock: number;
  dust: number;
  /** How bright the lamp is: 1 as usual, 0 in the dark. */
  lamp: number;
  /** How much brighter than usual honey shines through thin skin: 1 as usual. */
  shine: number;
  /** So many millimetres of skin show like one, on a screen where nobody can cut finer. */
  grip: number;
  /** 0 to 1: how much is at stake. The lamp draws in and gets redder, and what is behind the jelly comes nearer. */
  dare: number;
  /** 0 to 1: a heart that beats in the light behind the jelly. */
  beat: number;
  /** Where the eye has gone, in metres. Only what is behind the jelly follows it, because the blade cuts as if it stood still. */
  readonly eye: THREE.Vector2;
  /** What the honey throws on the bench below. */
  readonly spill: THREE.Color;
  /** Light that floods the room from a place in the picture. */
  readonly flood: { readonly at: THREE.Vector2; readonly color: THREE.Color };
  /** 0 to 1: how much light is still in honey that runs out. */
  molten: number;
  /** Small lights that jelly catches: the tip of the blade, the last cut, and honey that runs out. */
  readonly glows: readonly { readonly at: THREE.Vector3; readonly color: THREE.Color }[];
  /** Millimetres that a cut may leave at most. The line of it is drawn as strongly as `overlay.goal` says. */
  need: number;
  /**
   * What the light does on the face of the last cut. It runs over it along `way` in the picture: `run` goes from -1 on one side
   * to 1 on the other. And a glint goes around its rim, `around` in radians.
   */
  readonly fresh: { readonly way: THREE.Vector2; run: number; running: number; around: number; glinting: number };
}

export interface Stage {
  readonly camera: THREE.PerspectiveCamera;
  readonly mood: Mood;
  /** What is drawn over the picture: the blade, the goal and all that sparks. */
  readonly overlay: Overlay;
  /** Half of the picture in the plane of the blade, in metres. */
  readonly half: THREE.Vector2;
  /**
   * Waits until the browser has compiled what the first picture needs, without holding up the page, and draws it once. The
   * full jelly takes much longer on Windows, so where that is so the simple one is shown until `change`.
   */
  start(): Promise<void>;
  /** Changes over to the full jelly if that is there by now. The first use can take a moment, so call it when nobody plays. */
  change(): void;
  /** Whether there is a GPU. Without one `render` does nothing. It comes back by itself, with everything in its place, or never. */
  readonly isAlive: boolean;
  /** Whether it stays with the simple jelly, because the GPU was lost over the full one or there is none. */
  readonly isPlain: boolean;
  resize(width: number, height: number, pixelRatio: number): void;
  addBody(id: number, shape: BodyShape, surface: DeformedSurface, look: Look): void;
  /** Its surface has changed. */
  updateBody(id: number): void;
  removeBody(id: number): void;
  /** How the inside of a body is bent, which its surface does not tell. It counts until the next `updateBody`, and without it the inside is straight. */
  setInterior(id: number, interior: Interior): void;
  setLiquids(liquids: Pick<Liquids, "version" | "film" | "drops" | "viewOf" | "thermostat"> & { coarse: boolean }): void;
  /** One of the DETAILS, or null to let the frame rate choose. Takes effect at once. */
  setQuality(quality: number | null): void;
  /** `dt` is real time. The picture gets simpler when `gap`, the seconds since the last one, is too long too often. */
  render(dt: number, gap?: number): void;
  dispose(): void;
}

/** Where the places in a box of the world are at rest in a jelly, on a grid of `count` points along each edge. */
export interface Interior {
  /** The lowest corner of the box, and its size. */
  readonly from: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly count: number;
  /** x, y, z and a 1 for each point. x runs fastest, then y. */
  readonly rest: Float32Array;
}
/** Points along each edge of it. */
export const INTERIOR = 8;

/** What a quality spends. Nothing here may be baked into a shader, or switching would stall while it compiles. */
interface Detail {
  /** Of the picture in which jelly is drawn, relative to the screen. The blade always has all of it. */
  readonly scale: number;
  /** Whether there is time for what is small. */
  readonly fine: boolean;
  /** Whether jelly behind jelly is drawn. */
  readonly deep: boolean;
  /** Whether the surface of loose honey has fewer triangles. */
  readonly coarse: boolean;
}

/** From best looking to fastest. */
const DETAILS: readonly Detail[] = [
  { scale: 1, fine: true, deep: true, coarse: false },
  { scale: 0.8, fine: true, deep: true, coarse: false },
  { scale: 0.66, fine: false, deep: true, coarse: false },
  { scale: 0.52, fine: false, deep: true, coarse: true },
  { scale: 0.42, fine: false, deep: false, coarse: true },
];
/** So many milliseconds it waits for the full jelly. If that is not there by then, the simple one is compiled as well, to begin with. */
const SOON = 500;
/** The name of the programs of the full jelly. */
const FULL = "full jelly";
/** If the GPU is lost within so many milliseconds after the change to the full jelly, that was the reason. */
const BLAME = 5000;
/** Between two looks at whether a program is there. */
const LOOK = 10;
/** Names of GPUs that are none. The processor draws everything there. */
const NO_GPU = /SwiftShader|llvmpipe|softpipe|Basic Render/i;
/** Seconds of late frames until the picture gets simpler. Nobody may play a jerky game for longer. */
const PATIENCE = 0.6;
/** More pixels than this for each one of the page cannot be seen. */
const MOST_RATIO = 2, MOST_PIXELS = 4.2e6;
const LAMPS = 3;
/** What is small and out of focus: jewels on the bench, lights far away and dust. */
const JEWELS = 34, LIGHTS = 7, DUST = 90;
/** Where the lamp is, in units of so many metres, and how far down the far edge of the bench is, as a part of half the picture. */
const PLACES = { LAMP_AT: "vec2(-0.06, 0.12)", UNIT: "4.5", BENCH: "-0.72" };
/** So many faces of cuts at most show how thin the skin is behind them when one sees them from the side: those with the least. */
const FACES = 12;
/** Steps along a line of sight through the honey. */
const MARCH = 40;
/** Places on a line of sight at which is looked whether there still is honey in an open pocket. */
const LOOKS = 10;
/** Every so many vertices tell where in the picture there is jelly. */
const SKIPS = 24;
/** For all jelly at once, so that no buffer has to grow while somebody plays. */
const ROOM = { vertices: 90_000, indices: 540_000 };
const NOTHING_IN_FRONT = 100;
/** What is seen from the eye across the picture, and at least so much from side to side. */
const VERTICAL_FOV = 28, MIN_HORIZONTAL_TANGENT = 0.225;
/** The lamp stands behind and above. The same is in room.frag.glsl. */
const TO_LAMP = new THREE.Vector3(-0.16, 0.42, -1).normalize();

/** Jelly and honey in front of a lamp at night, seen from `eye` metres before the plane in which the blade moves. `isPlain` tells that the full jelly has been too much here before. */
export function createStage(canvas: HTMLCanvasElement, eye: number, isPlain = false): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
  if (!drawsFloats(renderer)) throw new Error("This GPU cannot draw the jelly");
  renderer.autoClear = false;
  const camera = new THREE.PerspectiveCamera(VERTICAL_FOV, 1, 0.2, 60);
  camera.position.set(0, 0, eye);

  const room = new BakedCube(256, roomFragment);
  const mood: Mood = {
    clock: 0, dust: 0, lamp: 1, shine: 1, grip: 1, dare: 0, beat: 0, eye: new THREE.Vector2(), spill: new THREE.Color(0), flood: { at: new THREE.Vector2(), color: new THREE.Color(0) }, molten: 0, need: 0,
    fresh: { way: new THREE.Vector2(1, 0), run: 0, running: 0, around: 0, glinting: 0 },
    glows: Array.from({ length: LAMPS }, () => ({ at: new THREE.Vector3(0, 0, 1), color: new THREE.Color(0) })),
  };
  const cores = new Cores(), flow = new Skin(LIQUIDS.map(mediumIndex)), herd = new Herd(ROOM), bodies = new Map<number, DeformedSurface>();
  const jelly = new THREE.Scene();
  jelly.matrixWorldAutoUpdate = false;
  jelly.add(flow.mesh, herd.mesh);
  let liquids: Parameters<Stage["setLiquids"]>[0] | null = null, shownLiquid = -1, moved = true, detail = DETAILS[0]!;
  let screen: Parameters<Stage["resize"]> = [1, 1, 1];

  const half = new THREE.Vector2(1, 1);
  /** Phones begin a step lower. Nobody can see that at arm's length, and it spares them the first late frames. */
  const governor = new Governor(DETAILS, PATIENCE, matchMedia("(pointer: coarse)").matches ? 1 : 0);
  let isFree = true;
  const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, bytes = { type: THREE.UnsignedByteType } as const;
  const faces = () => floatTarget(1, 1, { depthBuffer: true, count: 2, ...nearest });
  /** The first two faces that a line of sight meets, and those of the jelly behind them at half the size. */
  const layers = [0, 1].map(() => ({ front: faces(), back: faces() }));
  const behind = floatTarget(1, 1), picture = floatTarget(1, 1, bytes);
  /** The room is so far out of focus that an eighth of the pixels in each direction show all of it. */
  const wallTarget = floatTarget(1, 1);
  /** From a quarter of the size on. */
  const bloom = Array.from({ length: 4 }, () => floatTarget(1, 1));

  const nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  nothing.needsUpdate = true;

  const interiorData = new Uint16Array(4 * INTERIOR ** 3), interior = new THREE.Data3DTexture(interiorData, INTERIOR, INTERIOR, INTERIOR);
  Object.assign(interior, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });

  const seen = MEDIA.map(seenThrough), vectors = (pick: "absorb" | "scatter") => seen.map((dye) => new THREE.Vector3(...dye[pick]));
  const shared = {
    uAbsorb: { value: vectors("absorb") }, uScatter: { value: vectors("scatter") },
    uHalf: { value: half }, uDrift: { value: mood.eye }, uSpill: { value: mood.spill },
    uClock: { value: 0 }, uDust: { value: 0 }, uLamp: { value: 1 },
    uRoom: { value: room.target.texture }, uToLamp: { value: TO_LAMP },
    uGlowAt: { value: mood.glows.map(({ at }) => at) }, uGlow: { value: mood.glows.map(({ color }) => color) },
    uAura: { value: bloom[3]!.texture }, uFine: { value: true }, uAlone: { value: false }, uHair: { value: 1 },
    uFaces: { value: Array.from({ length: FACES }, () => new THREE.Vector4()) }, uFaceCount: { value: 0 }, uFaceCore: { value: -1 },
    uInterior: { value: interior }, uInteriorFrom: { value: new THREE.Vector3() }, uInteriorSize: { value: new THREE.Vector3(1, 1, 1) }, uInteriorTurn: { value: new THREE.Matrix3() }, uInteriorRest: { value: new THREE.Vector3() }, uInteriorCore: { value: -1 },
    uFresh: { value: new THREE.Vector4() }, uFreshMiddle: { value: new THREE.Vector4(0, 0, 0, 1) }, uFreshWay: { value: new THREE.Vector3(1, 0, 0) }, uRun: { value: new THREE.Vector4() },
    uShine: { value: 1 }, uGrip: { value: 1 }, uDare: { value: 0 }, uBeat: { value: 0 }, uMolten: { value: 0 }, uFlood: { value: mood.flood.color }, uFloodAt: { value: mood.flood.at },
    uViewProjection: { value: new THREE.Matrix4() }, uEye: { value: camera.position }, uForward: { value: new THREE.Vector3(0, 0, -1) },
    uRayX: { value: new THREE.Vector3() }, uRayY: { value: new THREE.Vector3() }, uFocusZ: { value: eye },
  } satisfies Uniforms;

  const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false } as const;
  const wall = new ScreenPass(wallFragment, shared, PLACES);
  const backdrop = new THREE.Scene(), stretched = screenMesh(screenShader(stretchFragment, { uSource: { value: wallTarget.texture } }));
  const squares = new THREE.InstancedBufferGeometry();
  squares.setDrawRange(0, 6);
  squares.setIndex([0, 1, 2, 2, 1, 3]);
  squares.instanceCount = JEWELS + LIGHTS + DUST;
  const dust = new THREE.Mesh(squares, shader({ vertex: dustVertex, fragment: dustFragment, uniforms: shared, defines: { JEWELS, LIGHTS, ...PLACES }, ...add }));
  dust.frustumCulled = false;
  stretched.renderOrder = -1;
  backdrop.add(stretched, dust);

  const peeling = { ...shared, uPrevious: { value: null as THREE.Texture | null }, uPreviousRest: { value: null as THREE.Texture | null }, uPreviousScale: { value: new THREE.Vector2() } };
  const surface = (defines: Record<string, number>, side: THREE.Side) => shader({ vertex: facesVertex, fragment: [pocketsChunk, faceChunk, formChunk, facesFragment].join("\n"), uniforms: peeling, defines, side, blocks: [cores.block] });
  const firstFront = surface({ FRONT: 1 }, THREE.FrontSide), nextFront = surface({ FRONT: 1, BEHIND: 1 }, THREE.FrontSide), nextBack = surface({ BEHIND: 1 }, THREE.BackSide);

  const jellyShader = [pocketsChunk, lightChunk, toneChunk, faceChunk, formChunk, honeyChunk, jellyFragment].join("\n");
  /** The full jelly, and the simple one that compiles quickly. */
  const [shades, simple] = ([{}, { PLAIN: 1 }] as Record<string, number>[]).map((defines) => layers.map(({ front, back }, i) => new ScreenPass(jellyShader, {
    ...shared, uFront: { value: front.textures[0] }, uFrontRest: { value: front.textures[1] }, uBack: { value: back.textures[0] }, uBackRest: { value: back.textures[1] },
    // Behind the second layer is only the room, which cannot be read while it is drawn on. The lights around are enough.
    uScene: { value: i === 0 ? behind.texture : nothing },
  }, { LAMPS, MARCH, LOOKS, FACES, INTERIOR, MM: MM.toFixed(1), ...(i === 1 ? { BEHIND: 1 } : {}), ...defines }, [cores.block, cores.shares]))) as [ScreenPass[], ScreenPass[]];
  const copy = new ScreenPass(`${toneChunk}\n${copyFragment}`, { uScene: { value: behind.texture } });
  const bloomDown = new ScreenPass(bloomFragment, { uSource: { value: null }, uFirst: { value: false } });
  const bloomUp = new ScreenPass(bloomUpFragment, { uSource: { value: null }, uGain: { value: 0.8 } });
  Object.assign(bloomUp.material, add);
  const develop = new ScreenPass(developFragment, { uSource: { value: picture.texture }, uBloom: { value: bloom[0]!.texture }, uDare: shared.uDare, uHalf: shared.uHalf });
  const overlay = new Overlay(half, layers[0]!.front.textures[1]!, shared.uFaceCore);

  function resize(width: number, height: number, wantedRatio: number): void {
    screen = [width, height, wantedRatio];
    const ratio = Math.min(Math.max(wantedRatio, 1), MOST_RATIO, Math.sqrt(MOST_PIXELS / (width * height)));
    const wide = Math.max(1, Math.round(width * ratio)), high = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== wide || canvas.height !== high) renderer.setSize(wide, high, false);
    Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
    camera.aspect = width / height;
    const tangent = Math.max(Math.tan(THREE.MathUtils.degToRad(VERTICAL_FOV / 2)), MIN_HORIZONTAL_TANGENT / camera.aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tangent));
    half.set(eye * tangent * camera.aspect, eye * tangent);
    lookThrough(half, camera, 0, 0, eye);
    overlay.point = (2 * half.x) / width;
    shared.uHair.value = Math.max(0.8, 0.6 * ratio * detail.scale);
    shared.uRayX.value.set(half.x / eye, 0, 0);
    shared.uRayY.value.set(0, half.y / eye, 0);
    shared.uViewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    const w = Math.max(2, Math.round(wide * detail.scale)), h = Math.max(2, Math.round(high * detail.scale)), hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    for (const target of [layers[0]!.front, layers[0]!.back, picture]) target.setSize(w, h);
    for (const target of [layers[1]!.front, layers[1]!.back, behind]) target.setSize(hw, hh);
    wallTarget.setSize(Math.ceil(w / 8), Math.ceil(h / 8));
    bloom.forEach((target, i) => target.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))));
  }

  function peel(target: THREE.WebGLRenderTarget, previous: THREE.WebGLRenderTarget | null, material: THREE.Material, empty: number): void {
    peeling.uPrevious.value = previous?.textures[0] ?? null;
    peeling.uPreviousRest.value = previous?.textures[1] ?? null;
    if (previous) peeling.uPreviousScale.value.set(previous.width / target.width, previous.height / target.height);
    clear(renderer, target, empty);
    jelly.overrideMaterial = material;
    renderer.render(jelly, camera);
  }

  /** Whether everything is drawn without any jelly, only so that it is compiled and has been used once. */
  let isTrying = false;
  const area = new THREE.Vector4(), corners = new THREE.Vector4();
  /** Finds the part of the picture in which there is jelly or honey. The shader for it is so large that it costs a lot also where there is none. */
  function findJelly(): void {
    corners.set(1, 1, -1, -1);
    const reach = (x: number, y: number, z: number, room: number): void => {
      const near = eye / (eye - z), u = (x * near) / half.x, v = (y * near) / half.y, wide = room / half.x, high = room / half.y;
      corners.set(Math.min(corners.x, u - wide), Math.min(corners.y, v - high), Math.max(corners.z, u + wide), Math.max(corners.w, v + high));
    };
    for (const { position } of bodies.values()) for (let i = 0; i < position.length; i += 3 * SKIPS) reach(position[i]!, position[i + 1]!, position[i + 2]!, 0.25);
    const { min, max } = flow.bounds;
    if (flow.mesh.visible) for (const z of [min.z, max.z]) reach(min.x, min.y, z, 0.1), reach(max.x, max.y, z, 0.1);
  }
  /** That part in the pixels of a target, or null when there is none. */
  function areaOf({ width, height }: THREE.WebGLRenderTarget): THREE.Vector4 | null {
    if (isTrying) return area.set(0, 0, width, height);
    const at = (a: number, size: number): number => Math.round((0.5 + 0.5 * Math.min(1, Math.max(-1, a))) * size), x = at(corners.x, width), y = at(corners.y, height), wide = at(corners.z, width) - x, high = at(corners.w, height) - y;
    return wide > 0 && high > 0 ? area.set(x, y, wide, high) : null;
  }

  function showLiquid(): void {
    if (!liquids || liquids.version === shownLiquid) return;
    const all = liquids, { version, film, thermostat, coarse } = all, start = thermostat ? performance.now() : 0;
    shownLiquid = version;
    cores.update((id) => all.viewOf(id));
    if (film) flow.place(film, true);
    else {
      flow.show(all.drops, bodies.values(), coarse, true);
      thermostat?.drew(performance.now() - start);
    }
  }

  function apply(step: Detail): void {
    detail = step;
    shared.uFine.value = step.fine;
    shared.uAlone.value = !step.deep;
    if (liquids) liquids.coarse = step.coarse;
    shownLiquid = -1;
    resize(...screen);
  }

  function render(_dt: number, gap = _dt): void {
    if (!isAlive) return;
    // Late because of the liquid is not late because of the picture.
    if (isFree && governor.watch(gap, liquids?.thermostat?.isOver)) apply(governor.quality);
    showLiquid();
    if (moved) {
      herd.update();
      moved = false;
    }
    shared.uClock.value = mood.clock;
    shared.uDust.value = mood.dust;
    shared.uLamp.value = mood.lamp;
    shared.uShine.value = mood.shine;
    shared.uGrip.value = mood.grip;
    shared.uDare.value = mood.dare;
    shared.uBeat.value = mood.beat;
    shared.uMolten.value = mood.molten;
    shared.uInteriorCore.value = inside && !inside.isOld ? cores.slotOf(inside.id) : -1;
    showHanging();
    const [first, second] = layers as [typeof layers[0], typeof layers[0]];
    peel(first.front, null, firstFront, NOTHING_IN_FRONT);
    peel(first.back, first.front, nextBack, -NOTHING_IN_FRONT);
    if (detail.deep) {
      peel(second.front, first.back, nextFront, NOTHING_IN_FRONT);
      peel(second.back, second.front, nextBack, -NOTHING_IN_FRONT);
    }
    jelly.overrideMaterial = null;
    wall.draw(renderer, wallTarget);
    renderer.setRenderTarget(behind);
    renderer.render(backdrop, camera);
    const [ahead, beyond] = isFull ? shades : simple;
    findJelly();
    if (detail.deep && areaOf(behind)) beyond!.draw(renderer, behind, area);
    copy.draw(renderer, picture);
    if (areaOf(picture)) ahead!.draw(renderer, picture, area);
    let from = picture;
    for (const target of bloom) {
      bloomDown.uniforms.uSource!.value = from.texture;
      bloomDown.uniforms.uFirst!.value = from === picture;
      bloomDown.draw(renderer, target);
      from = target;
    }
    for (let i = bloom.length - 1; i > 0; i--) {
      bloomUp.uniforms.uSource!.value = bloom[i]!.texture;
      bloomUp.draw(renderer, bloom[i - 1]!);
    }
    develop.draw(renderer, null);
    if (overlay.prepare()) renderer.render(overlay.scene, camera);
  }

  /** Finds the straight map that is nearest to an interior, from the corners of its box. */
  function straighten({ size, count, rest }: Interior): void {
    const { uInteriorTurn: { value: { elements: m } }, uInteriorRest: { value: middle } } = shared, last = count - 1, sum = [0, 0, 0];
    m.fill(0);
    for (let corner = 0; corner < 8; corner++) {
      const n = 4 * last * ((corner & 1) + count * (((corner >> 1) & 1) + count * (corner >> 2)));
      for (let k = 0; k < 3; k++) {
        sum[k]! += rest[n + k]! / 8;
        for (let axis = 0; axis < 3; axis++) m[3 * axis + k]! += ((corner >> axis) & 1 ? rest[n + k]! : -rest[n + k]!) / (4 * size[axis]!);
      }
    }
    middle.fromArray(sum);
  }

  const goalAt = new Float32Array(2 * WAYS), way = new THREE.Vector3();
  /** What follows the jelly that hangs there: the goal around its honey, and the light on the face that was cut last. */
  function showHanging(): void {
    const pose = hanging && liquids?.viewOf(hanging.id)?.pose, { fresh, need } = mood;
    if (!pose) return overlay.setGoal(null);
    if (overlay.goal > 0.005) goalLine(honeyPoints(hanging!.mould), pose, inside?.id === hanging!.id && !inside.isOld ? inside.interior : null, eye, need / MM, goalAt);
    overlay.setGoal(overlay.goal > 0.005 ? goalAt : null);
    shared.uRun.value.set(fresh.run, fresh.running, fresh.around, fresh.glinting);
    if (fresh.running + fresh.glinting === 0) return;
    const { x, y, z } = shared.uFresh.value, across = shared.uFreshWay.value;
    way.set(fresh.way.x, fresh.way.y, 0).applyMatrix3(pose.back);
    across.set(x, y, z);
    across.copy(way).addScaledVector(across, -way.dot(across)).normalize();
  }

  /** The first use of a shader waits until it is compiled. So all are sent off before anything is drawn. */
  function send(drawing: () => void): void {
    const { render: draw } = renderer;
    renderer.render = (scene, view) => {
      const { overrideMaterial } = scene as THREE.Scene, own = new Map<THREE.Mesh, THREE.Mesh["material"]>();
      if (overrideMaterial) (scene as THREE.Scene).traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.material) own.set(mesh, mesh.material), (mesh.material = overrideMaterial);
      });
      renderer.compile(scene, view);
      for (const [mesh, material] of own) mesh.material = material;
    };
    drawing();
    renderer.render = draw;
    renderer.getContext().flush();
  }

  type Program = { readonly name: string; isReady(): boolean };
  const programs = () => [...(renderer.info.programs as unknown as Program[])];
  for (const { material } of shades) material.name = FULL;
  let sent = 0;
  let isAlive = false, isThere = false, isFull = false, fullSince = 0;
  /** Grows when the GPU is lost, so that whoever waited for the one before stops. */
  let life = 0;

  /** Sends what a picture needs, with the full jelly or with the simple one. */
  function sendWith(full: boolean): void {
    // Everything has to be sent, but nothing is there yet to be drawn.
    isAlive = isTrying = true;
    isFull = full;
    send(() => {
      room.draw(renderer);
      render(0);
      overlay.show();
      renderer.compile(overlay.scene, camera);
    });
    isAlive = isFull = isTrying = false;
  }

  function sendAll(): void {
    sent = performance.now();
    sendWith(!isPlain);
  }

  /** Whoever asks for a program that is not there yet holds up the GPU for all pages, and Chrome ends it after some seconds of that. */
  async function until(list: readonly Program[], patience = Infinity): Promise<boolean> {
    const now = life, gl = renderer.getContext();
    while (!list.every((one) => one.isReady())) {
      if (now !== life || gl.isContextLost() || performance.now() - sent > patience) return false;
      await new Promise((done) => setTimeout(done, LOOK));
    }
    return now === life && !gl.isContextLost();
  }

  async function start(): Promise<void> {
    const now = life, all = programs();
    const isQuick = !isPlain && (await until(all, SOON));
    if (now !== life) return;
    if (!isQuick) {
      if (!isPlain) sendWith(false);
      if (!(await until(programs().filter(({ name }) => name !== FULL)))) return;
    }
    isAlive = true;
    isThere = isFull = isQuick;
    fullSince = performance.now();
    room.draw(renderer);
    warmUp();
    shownLiquid = -1;
    if (!isQuick && !isPlain) void until(all).then((ready) => (isThere = ready));
  }

  function change(): void {
    if (isFull || !isThere || isPlain) return;
    isFull = true;
    fullSince = performance.now();
  }

  const lose = (): void => {
    if (isFull && performance.now() - fullSince < BLAME) isPlain = true;
    life++;
    isAlive = isThere = isFull = false;
  };
  // A phone takes the GPU away from a page that was in the background. three.js sends everything again but what was drawn only once.
  const restore = (): void => {
    sendAll();
    void start();
  };
  canvas.addEventListener("webglcontextlost", lose);
  canvas.addEventListener("webglcontextrestored", restore);

  function warmUp(): void {
    // Without the liquid of the game. Its first picture leaves out numbers of the blocks that three.js must have seen once.
    const given = liquids;
    liquids = null;
    isTrying = true;
    cores.sendAll();
    render(0);
    overlay.show();
    renderer.render(overlay.scene, camera);
    isTrying = false;
    liquids = given;
  }

  /** The body whose inside is known, and how that is. It only counts until its surface moves on without it. */
  let inside: { readonly id: number; readonly interior: Interior; isOld: boolean } | null = null;

  /** The jelly with honey that has come last, or was cut last, and the faces that cuts have left on it. */
  let hanging: { readonly id: number; readonly mould: MouldId } | null = null, cutFaces: Face[] = [];

  function hang(id: number, core: number, mould: MouldId, { surface }: BodyShape): void {
    const before = cutFaces, { uFaceCore, uFaceCount, uFaces, uFresh, uFreshMiddle } = shared;
    cutFaces = facesOf(surface, coreField(CORES[mould]));
    hanging = { id, mould };
    uFaceCore.value = core;
    uFaceCount.value = Math.min(FACES, cutFaces.length);
    cutFaces.slice(0, FACES).forEach(({ normal, reach }, i) => uFaces.value[i]!.set(...normal, reach));
    const fresh = cutFaces.find((face) => !before.some((old) => isSame(old, face)));
    if (!fresh) return;
    uFresh.value.set(...fresh.normal, fresh.reach);
    uFreshMiddle.value.set(...fresh.middle, fresh.wide);
  }

  function removeBody(id: number): void {
    if (!bodies.delete(id)) return;
    herd.remove(id);
    cores.remove(id);
    if (hanging?.id === id) hanging = null;
    if (inside?.id === id) inside = null;
    moved = true;
  }

  apply(governor.quality);
  const name = renderer.getContext().getExtension("WEBGL_debug_renderer_info");
  isPlain ||= name !== null && NO_GPU.test(String(renderer.getContext().getParameter(name.UNMASKED_RENDERER_WEBGL)));
  sendAll();

  return {
    camera, mood, overlay, half, resize, removeBody, render, start, change,
    get isAlive() {
      return isAlive;
    },
    get isPlain() {
      return isPlain;
    },
    addBody(id, shape, deformed, { flavour, filling, mould }) {
      removeBody(id);
      const { kind, rest, indices } = shape.surface, { position, normal } = deformed, medium = mediumIndex(flavour);
      const core = filling && mould ? cores.add(id, mould, STRAIGHT, filling, medium) : 0, base = core > 0 ? 1025 + 4 * (core - 1) : 1 + 4 * medium;
      shownLiquid = -1;
      herd.add(id, { position, normal, rest, code: Float32Array.from(kind, (k) => base + k), gap: new Float32Array(kind.length), indices });
      bodies.set(id, deformed);
      moved = true;
      if (core > 0) hang(id, core - 1, mould!, shape);
    },
    updateBody(id) {
      if (!bodies.has(id)) return;
      herd.move(id);
      moved = true;
      if (inside?.id === id) inside.isOld = true;
    },
    setInterior(id, given) {
      const { from, size, count, rest } = given;
      if (count !== INTERIOR) return;
      straighten(given);
      inside = { id, interior: given, isOld: false };
      shared.uInteriorFrom.value.set(...from);
      shared.uInteriorSize.value.set(...size);
      const { elements: m } = shared.uInteriorTurn.value, { x, y, z } = shared.uInteriorRest.value, middle = [x, y, z];
      for (let n = 0; n < count ** 3; n++) {
        const u = ((n % count) / (count - 1) - 0.5) * size[0], v = ((Math.floor(n / count) % count) / (count - 1) - 0.5) * size[1], w = (Math.floor(n / count ** 2) / (count - 1) - 0.5) * size[2];
        for (let k = 0; k < 3; k++) interiorData[4 * n + k] = THREE.DataUtils.toHalfFloat(rest[4 * n + k]! - middle[k]! - m[k]! * u - m[3 + k]! * v - m[6 + k]! * w);
      }
      interior.needsUpdate = true;
    },
    setLiquids(all) {
      liquids = all;
      all.coarse = detail.coarse;
      shownLiquid = -1;
    },
    setQuality(quality) {
      isFree = quality === null;
      apply(quality === null ? governor.quality : DETAILS[quality]!);
    },
    dispose() {
      lose();
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
      herd.dispose();
      overlay.dispose();
      for (const mesh of [flow.mesh, stretched, dust]) mesh.geometry.dispose();
      for (const { material } of [stretched, dust]) (material as THREE.Material).dispose();
      for (const material of [firstFront, nextFront, nextBack]) material.dispose();
      for (const pass of [...shades, ...simple, room, wall, copy, bloomDown, bloomUp, develop]) pass.dispose();
      for (const target of [behind, picture, wallTarget, ...bloom, ...layers.flatMap(({ front, back }) => [front, back])]) target.dispose();
      nothing.dispose();
      interior.dispose();
      renderer.dispose();
    },
  };
}

/** The space of the pocket is that of the mould. */
const STRAIGHT = { middle: [0, 0, 0], scale: 1, taper: 0 } as const;
