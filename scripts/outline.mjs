// Usage: node scripts/picture.mjs scripts/outline.mjs
// Measures how far the edge of the honey as one sees it is from where a straight cut begins to touch it, in millimetres of the
// game, for every mould with a pocket, over a whole turn, whole, cut, and cut and bent as a wobble does.
//
// It works on finished pixels. Each pose is drawn with honey and without, and what differs is the honey and its light. In each
// direction the place where a cut first touches is known from the wall of the honey, taken through the lattice to where the
// jelly is. On the way in from outside, the edge is where the light and colour of the honey change most within a tenth of a
// millimetre. `contrast` is by how much, of 255, in the colour that does so most.
const MOULDS = ["cube", "dome", "egg", "pudding", "heart", "star", "wheel", "wedge", "ring", "bear", "bunny", "duck", "octopus"];

export default async ({ page }) => {
  const rows = {}, every = [];
  for (const mould of MOULDS)
    for (const [name, cuts, bend] of [["whole", 0, 0], ["cut", 6, 0], ["bent", 6, 0.08]]) {
      const found = await page.evaluate(measure, { mould, cuts, bend, turns: 16, directions: 48 }), off = found.map(({ off }) => Math.abs(off)).sort((a, b) => a - b), contrast = found.map(({ contrast }) => contrast).sort((a, b) => a - b);
      if (name === "cut" || name === "whole") every.push(...off);
      rows[`${mould}, ${name}`] = { mean: +(off.reduce((sum, a) => sum + a, 0) / off.length).toFixed(3), "95%": +off[Math.floor(0.95 * off.length)].toFixed(3), most: +off.at(-1).toFixed(3), "contrast, 5%": Math.round(contrast[Math.floor(0.05 * contrast.length)]), least: Math.round(contrast[0]) };
    }
  console.table(rows);
  every.sort((a, b) => a - b);
  const within = (most) => `${((100 * every.filter((a) => a <= most).length) / every.length).toFixed(1)}% within ${most} mm`;
  console.log(`all still ones: ${within(0.1)}, ${within(0.2)}, middle ${every[every.length >> 1].toFixed(3)} mm, mean ${(every.reduce((sum, a) => sum + a, 0) / every.length).toFixed(3)}, 95% ${every[Math.floor(0.95 * every.length)].toFixed(3)}, 99% ${every[Math.floor(0.99 * every.length)].toFixed(3)}, most ${every.at(-1).toFixed(3)}, of ${every.length} places`);
};

/** Runs in the page. */
function measure({ mould, cuts, bend, turns, directions }) {
  const { stage, still } = window, MM = 10, source = document.querySelector("#scene"), found = [];
  const scale = source.width / (2 * stage.half.x), reach = 3.4, side = Math.round(2 * reach * scale), left = Math.round(source.width / 2 - side / 2), top = Math.round(source.height / 2 - side / 2);
  const board = new OffscreenCanvas(side, side).getContext("2d", { willReadFrequently: true });
  const drawn = (liquid) => {
    still.fill(liquid);
    for (let i = 0; i < 2; i++) stage.render(1 / 60);
    board.drawImage(source, -left, -top);
    return board.getImageData(0, 0, side, side).data;
  };
  still.hang(mould);
  for (let i = 0; i < cuts; i++) {
    still.turn(1.1 * i, 0.4 * Math.sin(1.7 * i));
    still.shave(2.4 * i, [0.3, 1.2, 0.6][i % 3]);
  }
  for (let turn = 0; turn < turns; turn++) {
    still.turn((turn * 2 * Math.PI) / turns, 0.3, 0.1, bend);
    const without = drawn(null), honey = drawn("honey"), places = still.outline;
    /** What the honey adds to each colour at a place, or takes away. */
    const at = (x, y) => {
      const u = side / 2 + x * scale - 0.5, v = side / 2 - y * scale - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, sum = [0, 0, 0];
      for (const [n, much] of [[i + side * j, (1 - a) * (1 - b)], [i + 1 + side * j, a * (1 - b)], [i + side * (j + 1), (1 - a) * b], [i + 1 + side * (j + 1), a * b]])
        for (let c = 0; c < 3; c++) sum[c] += much * (honey[4 * n + c] - without[4 * n + c]);
      return sum;
    };
    for (let k = 0; k < directions; k++) {
      const x = Math.cos((k * 2 * Math.PI) / directions), y = Math.sin((k * 2 * Math.PI) / directions);
      let first = 0, far = -Infinity;
      for (let i = 0; i < places.length; i += 2) if (x * places[i] + y * places[i + 1] > far) (far = x * places[i] + y * places[i + 1]), (first = i);
      // Millimetres from outside to inside.
      const STEP = 0.01, NEAR = 5, way = Array.from({ length: 201 }, (_, i) => 1 - i * STEP), light = way.map((far) => at(places[first] + (far / MM) * x, places[first + 1] + (far / MM) * y));
      const steep = light.map((_, i) => (i < NEAR || i >= way.length - NEAR ? 0 : Math.max(...[0, 1, 2].map((c) => Math.abs(light[i + NEAR][c] - light[i - NEAR][c])))));
      const peak = Math.max(...steep);
      // The middle of where it is steepest.
      let sum = 0, mean = 0;
      steep.forEach((one, i) => one > 0.9 * peak && ((sum += one), (mean += one * way[i])));
      const off = mean / sum;
      found.push({ off, contrast: peak, turn, k });
    }
  }
  return found;
}
