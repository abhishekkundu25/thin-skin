import * as THREE from "three";
import type { Flight, Flyer } from "../../arena/flight";
import { toWorld, type Pose } from "../../liquid/pocket";
import type { Order } from "../contract";
import { HOLD, TIP } from "./feel";

const UP = new THREE.Vector3(0, 1, 0);

/**
 * What a jelly hangs on, which nobody sees. It leads one point of the jelly to its place and turns it around there. It moves
 * all of the jelly alike, so however fast that goes it never bends it.
 */
export class Thread {
  /** Where the point is to be, and how fast that place moves. */
  readonly place = new THREE.Vector3();
  readonly speed = new THREE.Vector3();
  /** How far it has turned, and how fast it does, in radians. */
  angle: number;
  rate: number;
  private readonly lean: THREE.Quaternion;
  private readonly wanted = new THREE.Quaternion();
  private clock = 0;
  /** A turn from one way round to another, that takes the place of the turning around. */
  private turning: { readonly from: THREE.Quaternion; readonly to: THREE.Quaternion; readonly over: number; readonly axis: THREE.Vector3; age: number } | null = null;

  /** `point` is the one that it leads, in the jelly at rest. */
  constructor(private readonly order: Pick<Order, "turn" | "lean" | "swing" | "beat">, readonly point: THREE.Vector3, angle: number, rate: number) {
    this.angle = angle;
    this.rate = rate;
    this.lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(TIP, 0, order.lean, "ZXY"));
  }

  /** The way round in which it is to be now. */
  get turn(): THREE.Quaternion {
    const { turning } = this;
    if (turning) return this.wanted.slerpQuaternions(turning.from, turning.to, eased(turning.age / turning.over));
    return this.wanted.setFromAxisAngle(UP, this.angle).premultiply(this.lean);
  }

  /** How fast that turns, in radians in a second around each axis. */
  private get spin(): THREE.Vector3 {
    const { turning } = this;
    if (!turning) return UP.clone().applyQuaternion(this.lean).multiplyScalar(this.rate);
    const t = turning.age / turning.over;
    return turning.axis.clone().multiplyScalar(t < 1 ? (6 * t * (1 - t)) / turning.over : 0);
  }

  /** Turns the jelly from one way round to another in so many seconds, and not around any more. */
  face(from: THREE.Quaternion, to: THREE.Quaternion, over: number): void {
    const way = to.clone().multiply(from.clone().invert()), half = Math.hypot(way.x, way.y, way.z), angle = 2 * Math.atan2(half, way.w);
    this.turning = { from: from.clone(), to: to.clone(), over, axis: new THREE.Vector3(way.x, way.y, way.z).multiplyScalar(half > 1e-6 ? angle / half : 0), age: 0 };
  }

  /** How a jelly is turned. */
  wayOf({ turn }: Pose): THREE.Quaternion {
    return rotationOf(turn);
  }

  /** Goes on with the turning and the swinging. */
  step(dt: number): void {
    const { swing, beat, turn } = this.order, before = this.place.x, omega = 2 * Math.PI * beat;
    this.clock += dt;
    if (this.turning) this.turning.age += dt;
    this.rate += (2 * Math.PI * turn - this.rate) * (1 - Math.exp(-7 * dt));
    this.angle += this.rate * dt;
    this.place.x = swing * Math.sin(omega * this.clock);
    this.speed.x = dt > 0 ? (this.place.x - before) / dt : 0;
  }

  /** Pulls a jelly along that is there as a whole now. `force` is the part of its strength. */
  lead(flight: Flight, body: Flyer, pose: Pose, dt: number, force = 1): void {
    const at = toWorld(pose, ...this.point.toArray()), omega = new THREE.Vector3(...flight.turningOf(body));
    const speed = new THREE.Vector3(...body.drift).add(omega.clone().cross(at.clone().sub(new THREE.Vector3(...body.middle))));
    const { pull, rest, turn, still } = HOLD, hard = force * pull * pull, brake = force * 2 * rest * pull;
    const push = this.place.clone().sub(at).multiplyScalar(hard).addScaledVector(this.speed.clone().sub(speed), brake).multiplyScalar(dt);
    // The short way round from how it is turned to how it should be.
    const off = this.turn.clone().multiply(rotationOf(pose.turn).invert());
    if (off.w < 0) off.set(-off.x, -off.y, -off.z, -off.w);
    const spin = new THREE.Vector3(off.x, off.y, off.z).multiplyScalar(2 * force * turn * turn).addScaledVector(this.spin.sub(omega), force * 2 * still * turn).multiplyScalar(dt);
    flight.push(body, (x, y, z, v, i) => {
      const rx = x - at.x, ry = y - at.y, rz = z - at.z;
      v[i]! += push.x + spin.y * rz - spin.z * ry;
      v[i + 1]! += push.y + spin.z * rx - spin.x * rz;
      v[i + 2]! += push.z + spin.x * ry - spin.y * rx;
    });
  }
}

/** From 0 to 1, slow at both ends. */
const eased = (t: number): number => (t >= 1 ? 1 : t * t * (3 - 2 * t));

/** The turn in a map that also stretches: the nearest one without that. */
function rotationOf(turn: THREE.Matrix3): THREE.Quaternion {
  const now = turn.clone().multiplyScalar(1 / Math.cbrt(turn.determinant())), other = new THREE.Matrix3();
  for (let i = 0; i < 6; i++) {
    other.copy(now).invert().transpose();
    for (let k = 0; k < 9; k++) now.elements[k] = (now.elements[k]! + other.elements[k]!) / 2;
  }
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().setFromMatrix3(now));
}
