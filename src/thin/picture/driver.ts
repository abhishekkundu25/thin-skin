import { EYE } from "../../arena/feel";
import { createStage } from "../../render";
import { farthest, Still } from "./still";

/** The picture alone with a jelly that hangs still, for scripts: nothing is drawn until somebody calls `draw`. See docs/picture.md. */
const stage = createStage(document.querySelector<HTMLCanvasElement>("#scene")!, EYE);
const fit = () => stage.resize(innerWidth, innerHeight, devicePixelRatio);
addEventListener("resize", fit);
fit();
const still = new Still(stage);
Object.assign(window, { stage, still, farthest, ready: stage.start() });
