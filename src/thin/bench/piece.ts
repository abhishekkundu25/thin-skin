import type { Flyer } from "../../arena/flight";
import type { DeformedSurface } from "../../core/types";
import type { Side } from "../../liquid/pocket";
import type { Order } from "../contract";

/** The jelly, or a part of one. */
export interface Piece {
  readonly state: Flyer;
  readonly surface: DeformedSurface;
  readonly order: Order;
  /** Of the whole jelly. */
  readonly share: number;
  readonly sides: readonly Side[];
  /** Seconds until it has shrunk to nothing, if it has to go. */
  fades: number;
}

/** A part that a cut has made, and the side of the plane on which it is. */
export interface Part {
  readonly piece: Piece;
  readonly side: 1 | -1;
}
