// Bright where the blade has been, and beyond that a dotted line that says where it will come out. It shows on both sides of a
// thumb, and on bright as on dark, because it has a dark hair on each side.
in vec2 vAt;
flat in float vLong;
out vec4 outColor;
uniform float uPoint;
uniform float uReached; // which part of the way the finger has made
uniform float uAimed;
void main() {
  float d = abs(vAt.y), along = vAt.x, tip = uReached * vLong;
  float core = 1.0 - smoothstep(0.35, 1.15, d), shade = exp(-pow((d - 1.9) * 0.9, 2.0));
  float out2 = max(-along, along - vLong), ends = 1.0 - smoothstep(0.3, 2.9, max(out2, 0.0));
  float dots = smoothstep(0.30, 0.42, abs(fract(along / (9.0 * uPoint)) - 0.5) + 0.16);
  float made = smoothstep(tip + 0.05, tip - 0.05, along) * step(0.0, along);
  float line = mix(0.70 * dots * (along < 0.0 || along > vLong ? 0.80 : 1.0), 1.0, made) * ends;
  float glow = exp(-0.10 * d * d) * made * ends;
  vec3 light = vec3(1.0, 0.93, 0.80) * core * line + vec3(1.0, 0.60, 0.22) * 0.26 * glow;
  outColor = vec4(light, max(0.85 * core * line, 0.42 * shade * line)) * uAimed * smoothstep(9.0, 6.0, d);
}
