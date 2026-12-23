// What shines on the jelly: the lamp behind it, and the little that comes from the room.
uniform samplerCube uRoom;
uniform vec3 uToLamp;
uniform float uLamp; // how bright the lamp is, 1 as usual
uniform vec3 uGlowAt[LAMPS]; // small lights: the tip of the blade, the last cut, honey that runs out
uniform vec3 uGlow[LAMPS];

uniform vec3 uFlood; // light that floods the room from a burst

vec3 roomAt(vec3 dir, float lod) { return textureLod(uRoom, dir, lod).rgb * uLamp + uFlood * (0.06 + 0.34 * smoothstep(0.3, -0.9, dir.z)); }

vec3 glowsAt(vec3 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) {
    vec3 to = uGlowAt[i] - p;
    sum += uGlow[i] / (dot(to, to) + 0.22);
  }
  return sum;
}
