import { EYE } from "./feel.ts";

/** Directions around the middle in which the outline is known, and vertices that tell it. */
const WAYS = 120, POINTS = 3000;

/** How much larger something looks than it is, for how near to the eye it is. */
export const nearness = (z: number): number => EYE / (EYE - z);

/** Where the jelly ends as it looks from the eye. */
export class Outline {
  /** Its middle, and how far it reaches from there. */
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  private readonly far = new Float32Array(WAYS);

  constructor(position: Float32Array) {
    const stride = 3 * Math.max(1, Math.floor(position.length / 3 / POINTS)), { far } = this;
    let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity, reach = 0;
    for (let i = 0; i < position.length; i += stride) {
      const near = nearness(position[i + 2]!), x = position[i]! * near, y = position[i + 1]! * near;
      left = Math.min(left, x), right = Math.max(right, x), low = Math.min(low, y), high = Math.max(high, y);
    }
    this.x = (left + right) / 2;
    this.y = (low + high) / 2;
    for (let i = 0; i < position.length; i += stride) {
      const near = nearness(position[i + 2]!), x = position[i]! * near - this.x, y = position[i + 1]! * near - this.y, square = x * x + y * y;
      const way = Math.floor(turnOf(x, y) * WAYS) % WAYS;
      if (square > far[way]!) far[way] = square;
      if (square > reach) reach = square;
    }
    this.reach = Math.sqrt(reach);
    for (let k = 0; k < WAYS; k++) far[k] = Math.sqrt(far[k]!);
    // A direction without a vertex is as far as those next to it.
    for (let k = 0; k < WAYS; k++) if (far[k] === 0) far[k] = Math.max(far[(k + 1) % WAYS]!, far[(k + WAYS - 1) % WAYS]!);
  }

  /** How far a place is outside of it, or inside below zero, along the line from its middle. */
  outside({ x, y }: { readonly x: number; readonly y: number }): number {
    const dx = x - this.x, dy = y - this.y, at = turnOf(dx, dy) * WAYS - 0.5 + WAYS, k = Math.floor(at), t = at - k;
    return Math.hypot(dx, dy) - (1 - t) * this.far[k % WAYS]! - t * this.far[(k + 1) % WAYS]!;
  }
}

/** The direction of a way as a part of a whole turn, as if one went around on a square. That is much cheaper than an angle. */
function turnOf(x: number, y: number): number {
  const around = y / (Math.abs(x) + Math.abs(y) + 1e-9);
  return 0.25 * (x >= 0 ? 1 + around : 3 - around);
}
