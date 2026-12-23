import { openBench } from "./page";

/** The bench alone, for scripts: nothing moves until somebody calls `page.step` and `page.draw`. See docs/bench.md. */
const page = openBench(document.querySelector<HTMLCanvasElement>("#scene")!);
Object.assign(window, { page, bench: page.bench, stage: page.stage });
