/** Draws the flat bench on a canvas, simple and quick: to try the rules by hand, and to work on the page without jelly. */
import { MM, type GameEvent, type Spot } from "../contract.ts";
import type { FlatBench, Face, Hanging } from "./flat.ts";

/** Three points for each triangle, packed xyz. */
type Soup = Float32Array;
type See = (x: number, y: number, z: number) => Spot;

/** Splits triangles at a plane. The face that this opens is added to both sides, as a fan around its middle. */
function split(soup: Soup, { normal: [nx, ny, nz], far }: Face): { readonly inside: Soup; readonly outside: Soup } {
  const parts: [number[], number[]] = [[], []], rim: number[] = [], over = (i: number) => soup[i]! * nx + soup[i + 1]! * ny + soup[i + 2]! * nz - far;
  for (let i = 0; i < soup.length; i += 9) {
    const d = [over(i), over(i + 3), over(i + 6)] as const;
    for (const side of [0, 1] as const) {
      const sign = side ? 1 : -1, ring: number[] = [], cut: number[] = [];
      for (let k = 0; k < 3; k++) {
        const a = i + 3 * k, b = i + 3 * ((k + 1) % 3), da = sign * d[k]!, db = sign * d[(k + 1) % 3]!;
        if (da >= 0) ring.push(soup[a]!, soup[a + 1]!, soup[a + 2]!);
        if (da >= 0 === db >= 0) continue;
        const t = da / (da - db), p = [0, 1, 2].map((n) => soup[a + n]! + t * (soup[b + n]! - soup[a + n]!)) as [number, number, number];
        ring.push(...p);
        cut.push(...p);
      }
      for (let k = 3; k + 3 < ring.length; k += 3) parts[side].push(...ring.slice(0, 3), ...ring.slice(k, k + 6));
      if (!side && cut.length === 6) rim.push(...cut);
    }
  }
  const middle = [0, 1, 2].map((n) => rim.reduce((sum, a, i) => (i % 3 === n ? sum + a : sum), 0) / (rim.length / 3 || 1)) as [number, number, number];
  for (let i = 0; i < rim.length; i += 6) {
    // The face looks out of each side.
    const [a, b] = [rim.slice(i, i + 3), rim.slice(i + 3, i + 6)] as [number[], number[]], u = a.map((p, n) => p - middle[n]!), v = b.map((p, n) => p - middle[n]!);
    const out = (u[1]! * v[2]! - u[2]! * v[1]!) * nx + (u[2]! * v[0]! - u[0]! * v[2]!) * ny + (u[0]! * v[1]! - u[1]! * v[0]!) * nz;
    parts[0].push(...middle, ...(out > 0 ? [...a, ...b] : [...b, ...a]));
    parts[1].push(...middle, ...(out > 0 ? [...b, ...a] : [...a, ...b]));
  }
  return { inside: Float32Array.from(parts[0]), outside: Float32Array.from(parts[1]) };
}

interface Slice {
  readonly path: Path2D;
  x: number;
  y: number;
  readonly vx: number;
  vy: number;
  age: number;
}

export interface FlatPicture {
  /** `events` are those of the bench and of the rules. */
  draw(events: readonly GameEvent[], dt: number): void;
}

const GLOW = "#ffb43a";

export function createFlatPicture(canvas: HTMLCanvasElement, bench: FlatBench): FlatPicture {
  const pen = canvas.getContext("2d", { alpha: false })!;
  let shown: Hanging["order"] | null = null, soup: Soup = new Float32Array(), cuts = 0, slices: Slice[] = [], drops: { x: number; y: number; vx: number; vy: number; r: number }[] = [];
  let need = Infinity, trail: Spot[] = [], flash = 0, leaving: { path: Path2D; age: number } | null = null;

  const scale = () => canvas.width / (2 * bench.half.x), px = ({ x, y }: Spot): [number, number] => [canvas.width / 2 + x * scale(), canvas.height / 2 - y * scale()];

  /** What of it one sees: all triangles that look at the eye, in one shape. */
  function shapeOf(soup: Soup, see: See): Path2D {
    const path = new Path2D();
    for (let i = 0; i < soup.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => px(see(soup[i + k]!, soup[i + k + 1]!, soup[i + k + 2]!))) as [[number, number], [number, number], [number, number]];
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0) continue;
      path.moveTo(...a);
      path.lineTo(...b);
      path.lineTo(...c);
      path.closePath();
    }
    return path;
  }

  /** The line that a straight cut has to get inside of: the honey as one sees it, and so much more. */
  function goalLine(honey: Float32Array, more: number): Path2D {
    const path = new Path2D(), WAYS = 120, far = Array.from({ length: WAYS }, (_, k) => {
      const x = Math.cos((2 * Math.PI * k) / WAYS), y = Math.sin((2 * Math.PI * k) / WAYS);
      let most = -Infinity;
      for (let i = 0; i < honey.length; i += 2) most = Math.max(most, honey[i]! * x + honey[i + 1]! * y);
      return most + more;
    });
    far.forEach((f, k) => {
      const a = (2 * Math.PI * k) / WAYS, slope = ((far[(k + 1) % WAYS]! - far[(k + WAYS - 1) % WAYS]!) * WAYS) / (4 * Math.PI);
      path.lineTo(...px({ x: f * Math.cos(a) - slope * Math.sin(a), y: f * Math.sin(a) + slope * Math.cos(a) }));
    });
    path.closePath();
    return path;
  }

  function hear(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.kind === "goal") need = event.need;
      else if (event.kind === "pot") need = event.need ?? need;
      else if (event.kind === "blade") trail.push(event.at);
      else if (event.kind === "stroke") trail = event.phase === "start" ? [event.at] : [];
      else if (event.kind === "burst") {
        flash = 1;
        for (let i = 0; i < 70; i++) {
          const a = i * 2.4, v = 1 + 4 * ((i * 0.618) % 1);
          drops.push({ x: event.at.x, y: event.at.y, vx: v * Math.cos(a), vy: 1 + v * Math.sin(a), r: 0.05 + 0.16 * ((i * 0.37) % 1) });
        }
      } else if (event.kind === "kept" && bench.hanging) leaving = { path: shapeOf(soup, bench.see()), age: 0 };
    }
  }

  /** Takes over what was cut since the last picture. */
  function follow(hanging: Hanging): void {
    if (hanging.order !== shown) [shown, soup, cuts] = [hanging.order, hanging.solid.surface, 0];
    for (; cuts < hanging.faces.length; cuts++) {
      const { inside, outside } = split(soup, hanging.faces[cuts]!), [nx, ny, nz] = hanging.faces[cuts]!.normal, see = bench.see(), from = see(0, 0, 0), to = see(nx, ny, nz);
      const vx = to.x - from.x, vy = to.y - from.y;
      soup = inside;
      slices.push({ path: shapeOf(outside, see), x: 0, y: 0, vx: 1.3 * vx, vy: 1.3 * vy + 1, age: 0 });
    }
  }

  return {
    draw(events, dt) {
      const { width, height } = canvas, { hanging } = bench;
      hear(events);
      const wall = pen.createRadialGradient(width / 2, 0.42 * height, 0, width / 2, 0.42 * height, 0.75 * Math.max(width, height));
      wall.addColorStop(0, "#4a2a12");
      wall.addColorStop(0.45, "#22130a");
      wall.addColorStop(1, "#0b0604");
      pen.fillStyle = wall;
      pen.fillRect(0, 0, width, height);

      slices = slices.filter((slice) => (slice.age += dt) < 0.9);
      for (const slice of slices) {
        slice.vy -= 9 * dt;
        slice.x += slice.vx * dt;
        slice.y += slice.vy * dt;
        pen.save();
        pen.translate(slice.x * scale(), -slice.y * scale());
        pen.globalAlpha = 0.32 * Math.min(1, 3 * (0.9 - slice.age));
        pen.fillStyle = "#f3dcc4";
        pen.fill(slice.path);
        pen.restore();
      }
      if (leaving && (leaving.age += dt) < 0.3) {
        pen.save();
        pen.translate(0, -height * (leaving.age / 0.3) ** 2);
        pen.globalAlpha = 0.5;
        pen.fillStyle = GLOW;
        pen.fill(leaving.path);
        pen.restore();
      } else leaving = null;

      if (hanging) {
        follow(hanging);
        const see = bench.see(), size = Math.min(1, hanging.age / 0.28), jelly = shapeOf(soup, see), view = bench.look()!, honey = shapeOf(hanging.solid.pocket, see), middle = px(see(0, 0, 0));
        pen.save();
        pen.translate(...middle);
        pen.scale(size, size);
        pen.translate(-middle[0], -middle[1]);
        pen.fillStyle = "rgb(255 226 190 / 0.2)";
        pen.fill(jelly);
        pen.strokeStyle = "rgb(255 236 210 / 0.08)";
        pen.lineWidth = 1;
        pen.stroke(jelly);
        pen.save();
        pen.clip(jelly);
        const reach = 1.25 * hanging.order.size * scale(), light = pen.createRadialGradient(middle[0], middle[1], 0, middle[0], middle[1], reach);
        light.addColorStop(0, "#ffd873");
        light.addColorStop(0.35, "#f59a16");
        light.addColorStop(0.75, "#a84a06");
        pen.globalAlpha = hanging.burst ? 0.35 : 1;
        pen.fillStyle = light;
        pen.fill(honey);
        pen.globalAlpha = 1;
        if (!hanging.burst && need < Infinity) {
          pen.setLineDash([0.09 * scale(), 0.07 * scale()]);
          pen.strokeStyle = "rgb(255 214 130 / 0.75)";
          pen.lineWidth = Math.max(1, 0.018 * scale());
          pen.stroke(goalLine(view.honey, need / MM));
        }
        pen.restore();
        pen.restore();
      }

      for (const drop of drops) {
        drop.vy -= 8 * dt;
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        pen.beginPath();
        pen.arc(...px(drop), drop.r * scale(), 0, 2 * Math.PI);
        pen.fillStyle = GLOW;
        pen.fill();
      }
      drops = drops.filter(({ y }) => y > -bench.half.y - 1);
      if (trail.length > 1) {
        const [from, to] = [trail[0]!, trail.at(-1)!];
        pen.beginPath();
        pen.moveTo(...px(from));
        pen.lineTo(...px(to));
        pen.strokeStyle = "rgb(255 250 240 / 0.85)";
        pen.lineWidth = Math.max(1.5, 0.02 * scale());
        pen.stroke();
      }
      if (flash > 0) {
        pen.fillStyle = `rgb(255 190 80 / ${0.4 * flash})`;
        pen.fillRect(0, 0, width, height);
        flash -= 4 * dt;
      }
    },
  };
}
