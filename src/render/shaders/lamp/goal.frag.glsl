// The line that a cut has to get inside of. It is only there where there is jelly to be cut, fine and cool, so that nobody
// takes it for honey or for an edge.
in vec2 vAt;
in vec2 vSeen;
out vec4 outColor;
uniform sampler2D uFront;
uniform float uPoint;
uniform float uGoal;
uniform float uMet; // it has just been met
void main() {
  if (texelFetch(uFront, ivec2(vSeen * vec2(textureSize(uFront, 0))), 0).w > 50.0) discard;
  float d = abs(vAt.x), core = 1.0 - smoothstep(0.25, 1.0, d);
  float dash = smoothstep(0.16, 0.24, abs(fract(vAt.y / (13.0 * uPoint)) - 0.5));
  vec3 color = mix(vec3(0.74, 0.92, 1.0), vec3(1.0, 0.84, 0.45), uMet);
  float line = core * dash * uGoal;
  outColor = vec4(color * line * (0.75 + 0.8 * uMet), 0.55 * line);
}
