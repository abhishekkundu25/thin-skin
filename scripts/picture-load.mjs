// Usage: node scripts/picture.mjs scripts/picture-load.mjs --bench [--size 1280x800] [--ratio 2]
// Plays by itself, paced by the screen: a jelly comes, is shaved six times and kept, and every fourth one bursts. Tells what a
// frame costs the page in milliseconds, for the picture alone and with the bench, and what it costs the GPU.
export default async ({ page, width, height, ratio }) => {
  const { frames, name } = await page.evaluate(play, 14);
  const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))];
  const row = (list) => ({ mean: +(list.reduce((sum, a) => sum + a, 0) / list.length).toFixed(2), p95: +quantile(list, 0.95).toFixed(2), worst: +Math.max(...list).toFixed(2) });
  console.log(`${width}x${height} at ${ratio}, ${name}, ${frames.length} frames, ${frames.filter(({ gap }) => gap > 25).length} later than 8 ms`);
  console.table({ "picture": row(frames.map(({ picture }) => picture)), "picture and bench": row(frames.map(({ all }) => all)), "from one to the next": row(frames.slice(1).map(({ gap }) => gap)) });
  const costs = await page.evaluate(alone);
  console.table(costs);
};

/** Runs in the page. */
function play(seconds) {
  const { bench, page, picture, stage } = window, moulds = ["cube", "dome", "bear", "ring", "heart"], frames = [];
  let id = 0, cuts = 0, since = 0, line = null, last = 0, wait = 0.2;
  const reach = (angle) => {
    const { jelly } = bench, { honey, lodging, piece: { state: { position } } } = jelly, p = [0, 0, 0], x = Math.cos(angle), y = Math.sin(angle);
    let far = -9;
    for (let v = 0; v < honey.points.length; v += 9) (lodging.place(position, honey.points[v], honey.points[v + 1], honey.points[v + 2], p), (far = Math.max(far, ((x * p[0] + y * p[1]) * 18) / (18 - p[2]))));
    return far;
  };
  return new Promise((done) => {
    let began = 0;
    const tick = (now) => {
      began ||= now;
      const time = (now - began) / 1000, told = [], dt = Math.min(0.1, last ? (now - last) / 1000 : 1 / 60);
      since += dt;
      if (since > wait) {
        since = 0;
        if (!bench.jelly) {
          bench.do({ kind: "time", pace: 1, over: 0 });
          bench.do({ kind: "hang", order: { id: ++id, mould: moulds[id % moulds.length], flavour: "glass", liquid: "honey", size: 2.5, turn: 0.12, lean: 0.1, swing: 0.3, beat: 0.3 } });
          told.push({ kind: "goal", id, number: id, need: 3 });
          (cuts = 0), (wait = 0.6);
        } else if (cuts === 6) {
          told.push({ kind: "kept", gain: 900, score: 900, thinnest: 0.4, peeled: id % 3 === 0, at: { x: 0, y: 0 } });
          bench.do({ kind: "take" });
          wait = 0.12;
        } else {
          const angle = 2.4 * ++cuts, far = reach(angle) + (id % 4 === 3 && cuts === 6 ? -0.08 : 0.08), c = Math.cos(angle), s = Math.sin(angle);
          line = { t: 0, a: { x: far * c - 4.4 * s, y: far * s + 4.4 * c }, b: { x: far * c + 4.4 * s, y: far * s - 4.4 * c } };
          wait = 0.45;
        }
      }
      if (line) {
        const at = { x: line.a.x + (line.b.x - line.a.x) * line.t, y: line.a.y + (line.b.y - line.a.y) * line.t };
        page.stroke(line.t === 0 ? "start" : line.t >= 1 ? "end" : "move", at);
        line = line.t >= 1 ? null : { ...line, t: Math.min(1, line.t + 0.12) };
      }
      const start = performance.now(), events = page.step(dt), stepped = performance.now();
      for (const event of events) {
        if (event.kind === "shave") told.push({ kind: "pot", pot: 100, gain: 100, times: 2, can: true, skin: event.skin, at: event.at, word: null, need: 3 * 0.8 ** cuts }, { kind: "dare", level: cuts / 7 });
        if (event.kind === "burst") (wait = 1.4), bench.do({ kind: "time", pace: 0.22, over: 0.05 });
      }
      picture.hear([...events, ...told], dt);
      page.draw(dt);
      const end = performance.now();
      if (time > 2) frames.push({ picture: end - stepped, all: end - start, gap: now - last });
      last = now;
      if (time > seconds) {
        const gl = document.querySelector("canvas").getContext("webgl2"), info = gl.getExtension("WEBGL_debug_renderer_info");
        done({ frames, name: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "?" });
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** What one picture alone takes until the GPU is done with it, for each step of detail: the least of 25. Runs in the page. */
async function alone() {
  const { stage, bench, page, picture } = window, gl = document.querySelector("canvas").getContext("webgl2"), pixel = new Uint8Array(4), out = {};
  bench.do({ kind: "clear" });
  bench.do({ kind: "time", pace: 1, over: 0 });
  bench.do({ kind: "hang", order: { id: 900, mould: "cube", flavour: "glass", liquid: "honey", size: 2.5, turn: 0.1, lean: 0, swing: 0, beat: 0.3 } });
  for (let i = 0; i < 60; i++) picture.hear(page.step(1 / 60), 1 / 60);
  for (let quality = 0; quality < 5; quality++) {
    stage.setQuality(quality);
    let least = Infinity;
    for (let i = 0; i < 25; i++) {
      await new Promise((done) => setTimeout(done, 20));
      const start = performance.now();
      stage.render(1 / 60);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      least = Math.min(least, performance.now() - start);
    }
    out[`detail ${quality}`] = { "ms until it is drawn": +least.toFixed(2) };
  }
  stage.setQuality(null);
  return out;
}
