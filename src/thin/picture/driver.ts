import { createStage } from "../../render";
import { openBench } from "../bench";
import { EYE } from "../bench/feel";
import type { GameEvent } from "../contract";
import { createPicture } from ".";
import { farthest, Still } from "./still";

/**
 * The picture alone, for scripts: nothing moves until somebody calls. With `?bench` it is that of the real bench, and `frame`
 * goes on by a step and also tells the picture what the rules would say. Without, a jelly hangs still. `plain` has the simple
 * jelly, which slow machines begin with. See docs/picture.md.
 */
const canvas = document.querySelector<HTMLCanvasElement>("#scene")!, asked = new URLSearchParams(location.search), isPlain = asked.has("plain");
if (asked.has("bench")) {
  const page = openBench(canvas, undefined, isPlain), picture = createPicture(page.stage, page.bench);
  page.onStroke = picture.stroke;
  const frame = (dt: number, told: readonly GameEvent[] = []): readonly GameEvent[] => {
    const events = page.step(dt);
    picture.hear([...events, ...told], dt);
    page.draw(dt);
    return events;
  };
  Object.assign(window, { page, bench: page.bench, stage: page.stage, picture, frame, ready: page.ready });
} else {
  const stage = createStage(canvas, EYE, isPlain), fit = () => stage.resize(innerWidth, innerHeight, devicePixelRatio);
  addEventListener("resize", fit);
  fit();
  Object.assign(window, { stage, still: new Still(stage), farthest, picture: createPicture(stage, { time: 0, aim: null }), ready: stage.start() });
}
