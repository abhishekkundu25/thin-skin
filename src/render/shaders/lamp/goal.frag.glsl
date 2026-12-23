// The line that a cut has to get inside of. It is only there where the jelly is that hangs there, fine and cool, so that
// nobody takes it for honey or for an edge.
in vec2 vAt;
in vec2 vSeen;
out vec4 outColor;
uniform sampler2D uFrontRest; // which jelly is seen first
uniform int uFaceCore; // the number of the one that hangs there
uniform float uPoint;
uniform float uGoal;
uniform float uMet; // it has just been met
void main() {
  int code = codeOf(texelFetch(uFrontRest, ivec2(vSeen * vec2(textureSize(uFrontRest, 0))), 0).w);
  if (CORE(code) != uFaceCore) discard;
  float d = abs(vAt.x), core = 1.0 - smoothstep(0.25, 1.0, d);
  float dash = smoothstep(0.16, 0.24, abs(fract(vAt.y / (13.0 * uPoint)) - 0.5));
  vec3 color = mix(vec3(0.74, 0.92, 1.0), vec3(1.0, 0.84, 0.45), uMet);
  float line = core * dash * uGoal;
  outColor = vec4(color * line * (0.75 + 0.8 * uMet), 0.55 * line);
}
