import type { BodyShape, MouldId } from "../../core/types.ts";
import { createFilled, rememberMould } from "../../geometry/mould.ts";
import { middleOf } from "../../arena/flight.ts";
import { pointsIn } from "../../liquid/pocket.ts";
import { honeyOf, rememberHoney, type Honey } from "./honey.ts";

/**
 * Edge of the cells of the lattice, and of the triangles of the surface. There is one jelly and it is large, so it is finer
 * than one that flies. Even finer triangles could not be told from these, and would make every cut longer.
 */
const CELL = 0.17, SPACING = 0.05;

/** The shape of a jelly with honey in it. It is made only once, which takes up to 100 ms. */
export const shapeOf = (mould: MouldId): BodyShape => createFilled(mould, CELL, SPACING);

export interface Made {
  readonly mould: MouldId;
  readonly shape: BodyShape;
  readonly honey: Honey;
}

export const make = (mould: MouldId): Made => ({ mould, shape: shapeOf(mould), honey: honeyOf(mould) });

/**
 * Has them made on another thread while the page starts, in this order. Settles with the first one. The others are there long
 * before a run has got to them, and whoever needs one sooner makes it.
 */
export async function prepareMoulds(moulds: readonly MouldId[]): Promise<void> {
  if (typeof Worker === "undefined") return;
  try {
    const worker = new Worker(new URL("./moulds.worker.ts", import.meta.url), { type: "module" });
    let left = moulds.length;
    await new Promise<void>((done) => {
      worker.onerror = () => done();
      worker.onmessage = ({ data: { mould, shape, honey } }: MessageEvent<Made>) => {
        rememberMould(mould, shape, CELL, SPACING);
        rememberHoney(honey);
        // What is worked out once for each, so that this need not be when it is first hung up.
        middleOf(shape);
        pointsIn(mould);
        done();
        if (--left === 0) worker.terminate();
      };
      worker.postMessage(moulds);
    });
  } catch {
    // Each is made when it is ordered.
  }
}
