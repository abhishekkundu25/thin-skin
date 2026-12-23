// The line that a cut has to get inside of, fine and cool, so that nobody takes it for honey or for an edge. It is there where
// the jelly is that hangs there, and beside that only for who has to learn that it is a ring around the honey.
in vec2 vAt;
in vec2 vSeen;
out vec4 outColor;
uniform sampler2D uFrontRest; // which jelly is seen first
uniform int uFaceCore; // the number of the one that hangs there
uniform float uPoint;
uniform float uGoal;
uniform float uMet; // it has just been met
uniform float uWhole; // how much of it there is where there is nothing
const float NOTHING = 100.0; // what the picture of the nearest jelly is cleared with, see stage.ts
void main() {
  float packed = texelFetch(uFrontRest, ivec2(vSeen * vec2(textureSize(uFrontRest, 0))), 0).w;
  float there = packed == NOTHING ? uWhole : CORE(codeOf(packed)) == uFaceCore ? 1.0 : 0.0;
  if (there == 0.0) discard;
  float d = abs(vAt.x), core = 1.0 - smoothstep(0.25, 1.0, d);
  float dash = smoothstep(0.16, 0.24, abs(fract(vAt.y / (13.0 * uPoint)) - 0.5));
  vec3 color = mix(vec3(0.74, 0.92, 1.0), vec3(1.0, 0.84, 0.45), uMet);
  float line = core * dash * uGoal * there;
  outColor = vec4(color * line * (0.75 + 0.8 * uMet), 0.55 * line);
}
