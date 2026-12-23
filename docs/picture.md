# The picture

`createStage(canvas, eye, isPlain?)` of `src/render` draws jelly and honey in front of a lamp at night. It has the same four functions for a bench as `createSky` of Jelly Slice (`addBody`, `updateBody`, `removeBody`, `setLiquids`) and is `start`ed, `resize`d and `render`ed alike, so one takes the place of the other in a line.

## What one sees is what counts
The hand cuts along lines of sight, in the plane through the eye and its line. So everything that has a place in the jelly is drawn just there, as if jelly did not bend light: the honey, the far faces, the edges between them. Only what has no place that matters is bent. The lamp and the room are looked up in the directions in which light would leave the jelly, which looks like glass all the same.

Whether a line of sight meets the honey is worked out from the formula of the pocket (`geometry/core.ts`) for every pixel. No mesh stands for the honey.

## Look at it
`node scripts/picture.mjs play.mjs` opens `picture.html` in a headless browser and gives a script a jelly that hangs still in any pose, with any cuts, without physics (`src/thin/picture/still.ts`).
