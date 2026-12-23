import * as THREE from "three";
import type { Flight } from "../../arena/flight";
import type { CutPlane } from "../../core/types";
import { poseOf, toWorld, type Pose, type Side } from "../../liquid/pocket";
import * as feel from "./feel";
import type { Vec } from "./honey";
import type { Part, Piece } from "./piece";
import type { Thread } from "./thread";

/** What a wreck needs of the bench. */
interface Hands {
  readonly flight: Flight;
  /** Cuts a piece and its honey. Returns the parts, or null when nothing was cut. */
  split(piece: Piece, plane: CutPlane): readonly Part[] | null;
  /** Pushes honey that is loose. */
  push(at: Vec, way: Vec, reach: number): void;
}

/** Where the honey was hit, in the jelly at rest. */
interface Wound {
  readonly at: THREE.Vector3;
  /** The face of the cut. Its normal points out of the jelly. */
  readonly face: Side;
  /** How far the tear goes on into the jelly from there, in metres. */
  readonly deep: number;
  /** How wide it gets. */
  readonly wide: number;
}

/**
 * What is left of a jelly when its honey was hit. The skin around the wound tears off and into pieces, the honey is pressed
 * out, and the jelly turns its wound to the eye, sags and lets it all run out.
 */
export class Wreck {
  private age = 0;
  private steps = 0;
  /** What was torn off and has yet to tear in two. */
  private torn: Piece[] = [];
  /** In the jelly at rest: the way that is to the side when the wound looks at the eye. */
  private readonly aside: THREE.Vector3;

  constructor(private readonly hands: Hands, public body: Piece, private readonly thread: Thread, private readonly wound: Wound) {
    const { y, z, over } = feel.BURST.shows, pose = poseOf(body.state), out = this.outOf(pose), now = thread.wayOf(pose);
    const turn = new THREE.Quaternion().setFromUnitVectors(out, new THREE.Vector3(0.35 * out.x, 0.35 * out.y + y, 0.2 * out.z + z).normalize());
    this.aside = new THREE.Vector3(1, 0, 0).applyQuaternion(turn.clone().multiply(now).invert());
    thread.face(now, turn.multiply(now), over);
  }

  /** The way out of the wound, in the world. */
  private outOf({ back }: Pose): THREE.Vector3 {
    return this.wound.face.normal.clone().applyMatrix3(back.clone().transpose()).normalize();
  }

  private placeOf(pose: Pose): THREE.Vector3 {
    const { x, y, z } = this.wound.at;
    return toWorld(pose, x, y, z);
  }

  step(dt: number, fall: number): void {
    const { BURST } = feel, { hands: { flight }, thread } = this;
    this.age += dt;
    // One cut in a frame, and the first was that of the blade.
    if (++this.steps === 2) this.tear();
    else if (this.torn.length > 0) this.part();
    if (this.age < BURST.presses) this.press((BURST.press * dt) / BURST.presses);
    if (this.age > BURST.holds) return;
    // It hangs by its upper half, and so it gets longer.
    const { state } = this.body, [, my] = state.middle, pull = (fall * BURST.sags * dt) / state.reach;
    state.fall = 0;
    state.firm = BURST.soft;
    thread.step(dt);
    thread.lead(flight, state, poseOf(state), dt, BURST.force);
    flight.push(state, (_x, y, _z, v, i) => (v[i + 1]! += pull * (y - my)));
  }

  /** The skin around the wound comes off in one ring. */
  private tear(): void {
    const { hands, body, wound: { deep } } = this, pose = poseOf(body.state), out = this.outOf(pose);
    if (deep <= 0) return;
    const parts = hands.split(body, planeAt(this.placeOf(pose).addScaledVector(out, -deep), out, feel.BURST.rough, 7)) ?? [], inner = parts.filter(({ side }) => side < 0);
    if (inner.length === 0) return;
    this.body = inner.reduce((a, b) => (a.piece.share > b.piece.share ? a : b)).piece;
    this.torn = parts.filter(({ side }) => side > 0).map(({ piece }) => piece);
  }

  /** The ring tears through its middle, and its halves fly to both sides, so that nothing hides the wound. */
  private part(): void {
    const { hands, body, aside, torn } = this, pose = poseOf(body.state), out = this.outOf(pose), from = this.placeOf(pose), { fling, opens, along } = feel.BURST.torn;
    const across = aside.clone().applyQuaternion(this.thread.wayOf(pose)).projectOnPlane(out).normalize();
    for (const piece of torn)
      for (const { state } of (hands.split(piece, planeAt(from, across, feel.BURST.rough, 31)) ?? []).map(({ piece }) => piece)) {
        const [mx, my, mz] = state.middle, side = new THREE.Vector3(mx, my, mz).sub(from).dot(across) > 0 ? 1 : -1;
        const speed = across.clone().multiplyScalar(side * fling).addScaledVector(out, along);
        // The inner edge comes up and over.
        const spin = out.clone().cross(across).multiplyScalar(side * opens);
        hands.flight.push(state, (x, y, z, v, i) => {
          v[i]! += speed.x + spin.y * (z - mz) - spin.z * (y - my);
          v[i + 1]! += speed.y + spin.z * (x - mx) - spin.x * (z - mz);
          v[i + 2]! += speed.z + spin.x * (y - my) - spin.y * (x - mx);
        });
      }
    this.torn = [];
  }

  /** Honey comes out of the wound, fastest in its middle. */
  private press(speed: number): void {
    const { hands, body, wound: { wide } } = this, pose = poseOf(body.state), out = this.outOf(pose);
    hands.push(this.placeOf(pose).addScaledVector(out, -0.3 * wide).toArray(), out.multiplyScalar(speed).toArray(), 1.1 * wide);
  }
}

const planeAt = (at: THREE.Vector3, { x, y, z }: THREE.Vector3, roughness: number, seed: number): CutPlane => ({ origin: [at.x, at.y, at.z], normal: [x, y, z], roughness, seed });
