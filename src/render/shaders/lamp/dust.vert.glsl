// Dust in the light of the lamp. Every grain knows its way from its number alone.
precision highp float;
precision highp int;
out vec2 vAt;
flat out vec3 vLight;
uniform vec2 uHalf;
uniform vec2 uDrift;
uniform float uDust; // seconds as the bench has them, so that dust hangs still when time does
uniform float uLamp;
float hash(float n) { return fract(sin(n * 91.345 + 3.7) * 47453.5453); }
void main() {
  float id = float(gl_InstanceID), deep = hash(id + 0.5), slow = mix(0.25, 1.0, hash(id + 0.6));
  vec2 room = vec2(max(uHalf.x, 0.8 * uHalf.y), uHalf.y) * 1.1;
  vec2 at = vec2(hash(id), hash(id + 0.7)) * 2.0 * room;
  at += slow * vec2(0.10 * sin(0.21 * uDust + 6.3 * deep) + 0.03 * uDust, 0.09 * uDust * (0.4 + deep) + 0.08 * sin(0.33 * uDust + 9.0 * deep));
  at = mod(at - uDrift * mix(0.05, 0.5, deep), 2.0 * room) - room;
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2.0 - 1.0;
  // What is out of focus is larger and fainter.
  float blur = abs(deep - 0.45) * 2.0, size = mix(0.022, 0.15, blur * blur * blur);
  vec2 lamp = at / uHalf.y - vec2(-0.10, 0.20);
  float lit = 0.10 + exp(-3.2 * dot(lamp, lamp));
  vLight = vec3(1.0, 0.62, 0.28) * lit * uLamp * 0.0016 / (size * size + 0.0016) * (0.75 + 0.25 * sin(1.7 * uDust * slow + 40.0 * deep));
  vAt = corner;
  gl_Position = vec4((at + corner * size) / uHalf, 0.0, 1.0);
}
