import type { JellyBench } from "../bench";
import { honeyOf, Lodging } from "../bench/honey";
import { nearness } from "../bench/outline";
import type { Command, GameEvent, Spot } from "../contract";
import type { View } from "./flat";
import type { Table } from "./players";

/** Lets players made of code look at the real bench as at the flat one: the honey and the jelly as points in the picture. */
export class RealTable implements Table {
  private order: Extract<Command, { kind: "hang" }>["order"] | null = null;
  private burst = false;
  private since = Infinity;

  constructor(private readonly bench: JellyBench) {}

  get half(): Spot {
    return this.bench.half;
  }
  get time(): number {
    return this.bench.time;
  }
  get hanging() {
    return this.order && { order: this.order, burst: this.burst, age: this.time - this.since };
  }
  do(command: Command): void {
    this.obeyed(command);
    this.bench.do(command);
  }
  /** Somebody else has told the bench. */
  obeyed(command: Command): void {
    if (command.kind === "hang") [this.order, this.burst, this.since] = [command.order, false, Infinity];
    else if (command.kind !== "time") this.order = null;
  }
  stroke(phase: "start" | "move" | "end", at: Spot): void {
    this.bench.stroke(phase, at);
  }
  touches(at: Spot): boolean {
    return this.bench.touches(at);
  }
  step(dt: number): readonly GameEvent[] {
    const events = this.bench.step(dt);
    this.happened(events);
    return events;
  }
  /** Somebody else has let it go on. */
  happened(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.kind === "hung") this.since = event.time;
      if (event.kind === "burst") this.burst = true;
    }
  }
  look(ahead = 0): View | null {
    const { order } = this, piece = [...this.bench.pieces.values()].filter((one) => one.order === order).sort((a, b) => b.share - a.share)[0];
    if (!order || !piece) return null;
    const { state } = piece, { points } = honeyOf(order.mould), lodging = new Lodging(state.shape), here: [number, number, number] = [0, 0, 0];
    const honey = new Float32Array((2 * points.length) / 3), jelly = new Float32Array((2 * piece.surface.position.length) / 3);
    // It goes on as it swings and turns now, which people foresee well.
    const { middle: [mx, my, mz], drift: [vx] } = state, [wx, wy, wz] = this.bench.flight.turningOf(state), fast = Math.hypot(wx, wy, wz) || 1, [ax, ay, az] = [wx / fast, wy / fast, wz / fast];
    const cos = Math.cos(fast * ahead), sin = Math.sin(fast * ahead);
    const put = (out: Float32Array, i: number, x: number, y: number, z: number) => {
      const [rx, ry, rz] = [x - mx, y - my, z - mz], along = (ax * rx + ay * ry + az * rz) * (1 - cos);
      const near = nearness(mz + rz * cos + (ax * ry - ay * rx) * sin + az * along);
      out[2 * i] = (mx + vx * ahead + rx * cos + (ay * rz - az * ry) * sin + ax * along) * near;
      out[2 * i + 1] = (my + ry * cos + (az * rx - ax * rz) * sin + ay * along) * near;
    };
    for (let i = 0; i < points.length; i += 3) lodging.place(state.position, points[i]!, points[i + 1]!, points[i + 2]!, here), put(honey, i / 3, ...here);
    const { position: p } = piece.surface;
    for (let i = 0; i < p.length; i += 3) put(jelly, i / 3, p[i]!, p[i + 1]!, p[i + 2]!);
    return { honey, jelly };
  }
}
