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
  /** When it was told to come. It swings from then on. */
  private told = 0;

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
    if (command.kind === "hang") [this.order, this.burst, this.since, this.told] = [command.order, false, Infinity, this.time];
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
    // It goes on to turn around the point that it hangs on, and that to swing, which people foresee well.
    const swung = (time: number) => order.swing * Math.sin(2 * Math.PI * order.beat * time), now = this.time - this.told, from = swung(now), to = swung(now + ahead);
    const [wx, wy, wz] = this.bench.flight.turningOf(state), fast = Math.hypot(wx, wy, wz) || 1, [ax, ay, az] = [wx / fast, wy / fast, wz / fast];
    const cos = Math.cos(fast * ahead), sin = Math.sin(fast * ahead);
    const put = (out: Float32Array, i: number, x: number, y: number, z: number) => {
      const rx = x - from, along = (ax * rx + ay * y + az * z) * (1 - cos), near = nearness(z * cos + (ax * y - ay * rx) * sin + az * along);
      out[2 * i] = (to + rx * cos + (ay * z - az * y) * sin + ax * along) * near;
      out[2 * i + 1] = (y * cos + (az * rx - ax * z) * sin + ay * along) * near;
    };
    for (let i = 0; i < points.length; i += 3) lodging.place(state.position, points[i]!, points[i + 1]!, points[i + 2]!, here), put(honey, i / 3, ...here);
    const { position: p } = piece.surface;
    for (let i = 0; i < p.length; i += 3) put(jelly, i / 3, p[i]!, p[i + 1]!, p[i + 2]!);
    return { honey, jelly };
  }
}
