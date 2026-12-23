/**
 * What the parts of the game know of each other. The rules decide, the bench does it with real jelly and tells what
 * happened, and sound, picture and page only listen. Nobody else talks to anybody. Change it only together.
 */
import type { MouldId } from "../core/types";

export type JellyId = number;
export type LiquidId = "honey" | "cherry" | "raspberry";
/** Metres of the bench: x to the right, y up, seen from the front, with 0 in the middle of the picture. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}
/**
 * Millimetres that a player reads in a metre of the bench. A jelly of size 1 is about 2 wide, so 20 mm, and one that hangs
 * there about 50. So a tenth of a millimetre is half a pixel on a phone and nearly one on a computer, which a hand can feel.
 */
export const MM = 10;

/** A jelly that the rules want on the bench. */
export interface Order {
  readonly id: JellyId;
  readonly mould: MouldId;
  readonly flavour: string;
  readonly liquid: LiquidId;
  /** 1 is as large as in Jelly Lab. */
  readonly size: number;
  /** Turns around the vertical in a second, and how far the axis leans, in radians. */
  readonly turn: number;
  readonly lean: number;
  /** How far it swings to each side, in metres, and how often in a second. */
  readonly swing: number;
  readonly beat: number;
}

/** What the rules tell the bench. */
export type Command =
  /** Comes in and hangs in the middle, in place of what hung there. */
  | { readonly kind: "hang"; readonly order: Order }
  /** What hangs there is whisked away, whole and safe. */
  | { readonly kind: "take" }
  /** How fast time runs, reached in `over` seconds. */
  | { readonly kind: "time"; readonly pace: number; readonly over: number }
  | { readonly kind: "clear" };

/** What happens, for everybody. Times are those of the simulation, in seconds, and `skin` is always in millimetres. */
export type GameEvent =
  /** From the bench. */
  | { readonly kind: "hung"; readonly time: number; readonly id: JellyId; readonly at: Spot; readonly skin: number; /** `bare` as in a shave, before anything was cut. */ readonly bare?: number }
  | { readonly kind: "stroke"; readonly time: number; readonly stroke: number; readonly phase: "start" | "end"; readonly at: Spot }
  /** Several times in a second while a finger is down, for a sound that follows the blade. */
  | { readonly kind: "blade"; readonly time: number; readonly at: Spot; readonly speed: number }
  /** A slice came off, and the honey is still in. */
  | {
      readonly kind: "shave";
      readonly time: number;
      readonly id: JellyId;
      readonly stroke: number;
      /** Where the skin behind this cut is thinnest, as one sees it. */
      readonly at: Spot;
      /** The way of the blade through the jelly, as one sees it. */
      readonly from: Spot;
      readonly to: Spot;
      /** Of the blade, in metres in a second. */
      readonly speed: number;
      /** Shares of the whole jelly: the slice, and what still hangs there. */
      readonly slice: number;
      readonly left: number;
      /** What is left between this cut and the honey, and what was there on that side before it. */
      readonly skin: number;
      readonly before: number;
      /** The thinnest of all sides. */
      readonly thinnest: number;
      /** 0 to 1: how much of the honey is under a skin that is thinner than `PEELED`. */
      readonly bare: number;
      readonly liquid: LiquidId;
      readonly flavour: string;
      /** 0 to 1: how much the jelly still moved when it was cut. */
      readonly wobble: number;
    }
  /** The blade went into the honey. */
  | {
      readonly kind: "burst";
      readonly time: number;
      readonly id: JellyId;
      readonly at: Spot;
      readonly from: Spot;
      readonly to: Spot;
      readonly speed: number;
      /** How far the blade went in, and so by how much it was too deep, and how much jelly there was on that side before. */
      readonly deep: number;
      readonly before?: number;
      readonly thinnest: number;
      readonly liquid: LiquidId;
      readonly flavour: string;
    }
  /** The blade went past, or took less than counts. `why` if it was in the jelly: too slow, or it did not go through. */
  | { readonly kind: "past"; readonly time: number; readonly stroke: number; readonly at: Spot; readonly why?: "slow" | "short" }
  /** Liquid runs out, and something hits the edge of the picture or the ground. */
  | { readonly kind: "gush"; readonly time: number; readonly at: Spot; readonly liquid: LiquidId; readonly strength: number }
  | { readonly kind: "splash"; readonly time: number; readonly at: Spot; readonly liquid: LiquidId | null; readonly strength: number }
  /** What was kept has left the picture. */
  | { readonly kind: "gone"; readonly time: number; readonly id: JellyId }
  /** From the rules. Set `daily` on ready for the run of the day. */
  | { readonly kind: "run"; readonly phase: "ready" | "start" | "over"; readonly score: number; readonly best: number; readonly kept: number; readonly daily?: boolean }
  /**
   * A new jelly has a goal, a line around the honey that one sees: a cut that leaves no more than `need` counts, and after
   * one of those the jelly can be kept.
   */
  | { readonly kind: "goal"; readonly id: JellyId; readonly number: number; readonly need: number; /** What multiplies its first cut, if that is more than 1. */ readonly times?: number }
  /**
   * The pot of this jelly after a cut. `times` multiplies the next one, and `can` says whether it can be kept now. Every cut
   * that counts brings the line of the goal nearer to the honey: `need` is where it is from now on. A cut outside of it has no
   * gain, and `times` begins at 1 again. `ring` is how close the jelly is to being peeled, from 0 to 1.
   */
  | { readonly kind: "pot"; readonly pot: number; readonly gain: number; readonly times: number; readonly can: boolean; readonly skin: number; readonly at: Spot; readonly word: string | null; readonly need?: number; readonly ring?: number }
  /** `shapeRecord` names the mould only when this keep sets a new record for that shape, and `news` says which: it was kept at all, or peeled, or never as thin or worth as much. */
  | { readonly kind: "kept"; readonly gain: number; readonly score: number; readonly thinnest: number; readonly peeled: boolean; readonly at: Spot; readonly shapeRecord?: MouldId; readonly news?: "first" | "peeled" | "skin" | "pot" }
  /** `pot` is what was lost, `deep` by how much, in millimetres. Who has never kept a jelly loses nothing but that, and no "run over" follows. */
  | { readonly kind: "lost"; readonly pot: number; readonly deep: number; readonly score: number; readonly at: Spot }
  | { readonly kind: "record"; readonly what: "score" | "skin" | "pot"; readonly value: number; readonly before: number }
  /** 0 to 1: how much is at stake right now. Music, light and heartbeat follow it. */
  | { readonly kind: "dare"; readonly level: number }
  /** 0 to 1: how hard the game is by now. */
  | { readonly kind: "heat"; readonly level: number };

/** Skin thinner than this counts as peeled, in millimetres. */
export const PEELED = 3;

/** The jelly on its thread, the blade and the liquid. */
export interface Bench {
  /** Half the width and height of the picture. It changes with the window. */
  readonly half: Spot;
  readonly time: number;
  do(command: Command): void;
  stroke(phase: "start" | "move" | "end", at: Spot): void;
  /** Whether a tap here is on the jelly. */
  touches(at: Spot): boolean;
  /** `dt` is real time. Returns what happened. */
  step(dt: number): readonly GameEvent[];
}

/** Pure: no clock, no page, and only random numbers from its own seed. */
export interface Rules {
  start(seed: number, half: Spot): void;
  /** The player wants to keep it. Nothing happens if that is not allowed yet. */
  keep(): void;
  /** Gets everything that happened. Returns what is to be done, and what everybody should know. */
  step(dt: number, events: readonly GameEvent[]): { readonly commands: readonly Command[]; readonly events: readonly GameEvent[] };
}

/** Sound, picture effects and text on the screen. */
export interface Listener {
  hear(events: readonly GameEvent[], dt: number): void;
}
