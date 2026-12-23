// The room behind the jelly, far out of focus: a lamp, small lights with depth, and the bench below.
in vec2 vUv;
out vec4 outColor;
uniform vec2 uHalf;
uniform vec2 uDrift;
uniform float uClock;
uniform float uLamp;
uniform vec3 uSpill; // light that the honey throws on the bench
uniform sampler2D uAura; // the last picture, far out of focus

float hash(float n) { return fract(sin(n * 91.345 + 3.7) * 47453.5453); }

void main() {
  // In halves of the height of the picture.
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uHalf.x / uHalf.y, 1.0);
  float wide = min(uHalf.x / uHalf.y, 1.7);
  vec2 lampAt = vec2(-0.10, 0.20) - 0.02 * uDrift, q = p - lampAt;
  vec3 color = mix(vec3(0.0085, 0.0052, 0.0040), vec3(0.0042, 0.0042, 0.0052), smoothstep(-0.6, 0.9, p.y));
  float r2 = dot(q, q);
  color += uLamp * (vec3(0.105, 0.046, 0.015) * exp(-1.7 * r2) + vec3(0.18, 0.098, 0.040) * exp(-5.5 * r2));

  // Small lights, each a soft disc with a slightly brighter rim. None in the middle, where the jelly is.
  for (int i = 0; i < 16; i++) {
    float n = float(i), deep = hash(n + 0.31), size = mix(0.035, 0.15, deep * deep);
    vec2 at = vec2((hash(n + 0.11) * 2.0 - 1.0) * 1.15 * wide, mix(-0.62, 0.86, hash(n + 0.71))) - uDrift * mix(0.02, 0.10, deep);
    float d = length(p - at) / size, disc = 1.0 - smoothstep(0.86, 1.04, d);
    vec3 tint = hash(n + 0.9) < 0.68 ? mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.66, 0.30), hash(n + 0.5)) : vec3(0.12, 0.55, 0.42);
    float clearOf = smoothstep(0.42, 0.95, length(at * vec2(1.0, 0.9))), twinkle = 0.8 + 0.2 * sin(uClock * mix(0.3, 0.9, hash(n + 0.2)) + 6.3 * deep);
    color += tint * disc * (0.6 + 0.4 * smoothstep(0.55, 0.95, d)) * clearOf * twinkle * mix(0.075, 0.018, deep) * uLamp;
  }

  // The bench: dark wood, its far edge soft, with the light of the lamp and of the honey on it.
  float edge = -0.70 + 0.015 * uDrift.y, below = smoothstep(0.035, -0.035, p.y - edge), depth = max(edge - p.y, 0.0);
  float grain2 = 0.85 + 0.15 * sin(p.x * 9.0 / (0.35 + depth) + 3.0 * sin(p.x * 2.0));
  vec3 wood = vec3(0.016, 0.0085, 0.0050) * grain2;
  vec3 seen = textureLod(uAura, vec2(vUv.x, clamp(0.5 * (2.0 * edge - p.y) + 0.5, 0.0, 1.0)), 0.0).rgb;
  float pool = exp(-1.6 * (p.x - lampAt.x) * (p.x - lampAt.x)) * exp(-3.0 * depth);
  wood += uLamp * vec3(0.16, 0.078, 0.028) * pool * grain2 + 0.35 * seen * exp(-2.0 * depth);
  wood += uSpill * exp(-3.4 * p.x * p.x) * exp(-pow((depth - 0.12) * 7.0, 2.0)) * grain2;
  color = mix(color, wood, below);
  color += uLamp * vec3(0.10, 0.048, 0.016) * exp(-abs(p.y - edge) * 26.0) * exp(-1.2 * (p.x - lampAt.x) * (p.x - lampAt.x));

  vec2 v = vUv - 0.5;
  outColor = vec4(color * (1.0 - 0.72 * smoothstep(0.10, 0.60, dot(v, v))), 0.0);
}
