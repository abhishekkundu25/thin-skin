// The room around the jelly, which is only ever mirrored and bent: a lamp behind and above, a window at night over the left
// shoulder, and the bench below, warm where the lamp falls on it.
in vec2 vUv;
out vec4 outColor;
uniform int uFace;

float pane(vec2 p, vec2 at, vec2 size, float round2, float soft) {
  vec2 q = abs(p - at) - size + round2;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round2;
  return 1.0 - smoothstep(-soft, soft, d);
}

float glow(vec3 d, vec3 at, float narrow) { return exp(narrow * (dot(d, normalize(at)) - 1.0)); }

void main() {
  vec3 d = normalize(faceDirection(vUv, uFace));
  vec3 color = mix(vec3(0.030, 0.017, 0.010), vec3(0.016, 0.014, 0.018), smoothstep(-0.3, 0.6, d.y));
  // The lamp, and what it throws on the wall behind.
  color += vec3(0.078, 0.036, 0.0135) * glow(d, vec3(-0.12, 0.26, -1.0), 2.6);
  color += vec3(0.44, 0.25, 0.110) * glow(d, vec3(-0.16, 0.42, -1.0), 16.0);
  color += vec3(2.4, 1.8, 1.15) * glow(d, vec3(-0.20, 0.55, -1.0), 60.0);
  // The bench.
  color += vec3(0.085, 0.040, 0.016) * glow(d, vec3(0.0, -1.0, -0.55), 5.0);
  // A cool edge from the side, so that jelly stands off the dark.
  color += vec3(0.115, 0.180, 0.215) * glow(d, vec3(1.0, 0.16, -0.38), 15.0);
  color += vec3(0.080, 0.115, 0.135) * glow(d, vec3(-1.0, 0.10, -0.42), 15.0);
  // The window makes the wet highlight.
  if (d.y > 0.05) {
    vec2 p = d.xz / d.y;
    float frame = 1.0 - 0.85 * max(pane(p, vec2(-0.60, 0.66), vec2(0.022, 0.4), 0.01, 0.01), pane(p, vec2(-0.60, 0.66), vec2(0.5, 0.018), 0.01, 0.01));
    color += vec3(8.6, 10.4, 12.5) * pane(p, vec2(-0.60, 0.66), vec2(0.36, 0.30), 0.05, 0.03) * frame;
    color += vec3(4.4, 3.0, 1.7) * pane(p, vec2(0.86, 0.80), vec2(0.09, 0.34), 0.08, 0.04);
  }
  outColor = vec4(color, 1.0);
}
