// The way of the finger: a hair of light with a warm breath around it, gone almost at once.
in vec3 vAt;
out vec4 outColor;
uniform float uTrail;
void main() {
  float d = abs(vAt.x), fresh = 1.0 - vAt.z, wide = 0.35 + 0.75 * vAt.y;
  float core = 1.0 - smoothstep(wide - 0.5, wide + 0.5, d), near = exp(-0.16 * d * d) * vAt.y;
  vec3 light = core * mix(vec3(1.0, 0.72, 0.36), vec3(1.0, 0.96, 0.88), fresh) + near * vec3(1.0, 0.55, 0.18) * 0.22;
  outColor = vec4(light, 0.6 * core) * fresh * fresh * uTrail * smoothstep(9.0, 6.0, d);
}
