// All that is small and out of focus: dust in the light of the lamp, jewels on the bench, and a few lights far away. Each knows
// its place and its way from its number alone.
precision highp float;
precision highp int;
out vec2 vAt;
flat out vec3 vLight;
flat out float vRound; // 1 for a disc, 0 for a grain
uniform vec2 uHalf;
uniform vec2 uDrift;
uniform float uClock;
uniform float uDust; // seconds as the bench has them, so that dust hangs still when time does
uniform float uLamp;
uniform float uDare;
uniform vec3 uFlood;
float hash(float n) { return fract(sin(n * 91.345 + 3.7) * 47453.5453); }

// Colours of stones, most of them warm.
vec3 stone(float n) {
  if (n < 0.76) return mix(vec3(1.0, 0.38, 0.07), vec3(1.0, 0.72, 0.38), n / 0.76);
  if (n < 0.88) return vec3(0.12, 0.52, 0.36);
  if (n < 0.96) return vec3(0.85, 0.14, 0.14);
  return vec3(0.30, 0.42, 0.80);
}

void main() {
  // Places as in wall.frag.glsl.
  vec2 room = uHalf / UNIT;
  float id = float(gl_InstanceID), wide = room.x, high = room.y, crowd = min(1.0, 0.25 + 0.5 * wide), rare = pow(hash(id + 0.83), 2.2);
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2.0 - 1.0, at;
  float size;
  if (gl_InstanceID < JEWELS) {
    // They lie on the bench, nearer ones larger and lower, and only a few catch much light. A narrow picture has fewer.
    float deep = hash(id + 0.31), near = deep * deep;
    at = vec2((hash(id + 0.11) * 2.0 - 1.0) * (1.04 * wide + 0.1), mix(BENCH - 0.012, -1.0, near) * high);
    at -= uDrift * vec2(mix(0.010, 0.055, near), 0.006);
    size = mix(0.010, 0.050, near) * mix(0.75, 1.3, hash(id + 0.77));
    float lit = 0.25 + 0.9 * exp(-1.6 * (at.x - LAMP_AT.x) * (at.x - LAMP_AT.x)), twinkle = 0.72 + 0.28 * sin(uClock * mix(0.4, 1.3, hash(id + 0.2)) + 40.0 * deep + 9.0 * uDrift.x);
    vLight = stone(hash(id + 0.9)) * lit * twinkle * mix(0.40, 0.030, sqrt(near)) * mix(0.10, 1.0, rare) * (0.25 + 0.75 * uLamp) * step(id, crowd * float(JEWELS));
    vRound = 1.0;
  } else if (gl_InstanceID < JEWELS + LIGHTS) {
    float deep = hash(id + 0.31), side = hash(id + 0.13) < 0.5 ? -1.0 : 1.0;
    // None in the middle, where the jelly is.
    at = vec2(side * mix(0.62, 1.10, hash(id + 0.71)) * max(wide, 0.8), mix(-0.45, 0.95, hash(id + 0.51)) * high) - uDrift * mix(0.008, 0.03, deep);
    size = mix(0.030, 0.105, deep);
    vLight = stone(0.70 * hash(id + 0.9)) * mix(0.040, 0.011, deep) * (0.85 + 0.15 * sin(uClock * 0.5 + 30.0 * deep)) * (0.45 + 0.55 * uLamp);
    vRound = 1.0;
  } else {
    float deep = hash(id + 0.5), slow = mix(0.25, 1.0, hash(id + 0.6));
    vec2 all = vec2(max(wide, 0.8), high) * 1.08;
    at = vec2(hash(id), hash(id + 0.7)) * 2.0 * all;
    at += slow * vec2(0.022 * sin(0.21 * uDust + 6.3 * deep) + 0.007 * uDust, 0.020 * uDust * (0.4 + deep) + 0.018 * sin(0.33 * uDust + 9.0 * deep));
    at = mod(at - uDrift * mix(0.01, 0.10, deep), 2.0 * all) - all;
    // What is out of focus is larger and fainter.
    float blur = abs(deep - 0.45) * 2.0;
    size = mix(0.0042, 0.022, blur * blur * blur);
    vec2 lamp = at - LAMP_AT;
    vLight = vec3(1.0, 0.60, 0.26) * (0.05 + 0.75 * exp(-3.4 * dot(lamp, lamp))) * uLamp + 0.10 * uFlood;
    vLight *= 7.0e-5 / (size * size + 7.0e-5) * (0.75 + 0.25 * sin(1.7 * uDust * slow + 40.0 * deep));
    vRound = 0.0;
  }
  at *= 1.0 + 0.07 * uDare;
  vAt = corner;
  gl_Position = vec4((at + corner * size) / room, 0.0, 1.0);
}
