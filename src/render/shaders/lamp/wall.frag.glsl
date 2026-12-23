// The room behind the jelly at night, far out of focus: the glow of the lamp on a wall, and the polished bench below.
in vec2 vUv;
out vec4 outColor;
uniform vec2 uHalf;
uniform vec2 uDrift;
uniform float uLamp;
uniform float uClock;
uniform float uDare; // how much is at stake: the lamp draws in and gets redder
uniform float uBeat; // and a heart beats in it
uniform vec3 uSpill; // light that the honey throws on the bench
uniform vec3 uFlood; // light that floods the room, and from where in the picture
uniform vec2 uFloodAt;
uniform sampler2D uAura; // the last picture, far out of focus

void main() {
  // Jelly is as large on a phone as on a computer, so the light around it is measured in metres and not in pictures.
  vec2 p = (vUv * 2.0 - 1.0) * uHalf / UNIT * (1.0 - 0.05 * uDare), lamp = p - LAMP_AT + 0.012 * uDrift;
  float high = uHalf.y / UNIT, r2 = dot(lamp * vec2(0.92, 1.0), lamp * vec2(0.92, 1.0));
  vec3 color = mix(vec3(0.0042, 0.0030, 0.0030), vec3(0.0020, 0.0026, 0.0034), smoothstep(0.2, 0.95, vUv.y));
  float drawn = 1.0 + 1.1 * uDare;
  vec3 warm = mix(vec3(1.0), vec3(1.25, 0.78, 0.50), uDare);
  color += uLamp * warm * (vec3(0.034, 0.0130, 0.0046) * exp(-1.35 * drawn * r2) + vec3(0.098, 0.044, 0.0150) * exp(-4.2 * drawn * r2) + vec3(0.110, 0.066, 0.030) * exp(-13.0 * r2));
  color += uLamp * uBeat * vec3(0.135, 0.038, 0.007) * exp(-2.6 * r2);

  // Shafts of the light that floods the room stand in the dust.
  vec2 flood = p - uFloodAt / UNIT;
  float turn = atan(flood.y, flood.x), far = length(flood);
  float shafts = pow(0.5 + 0.5 * sin(9.0 * turn + 2.0 * sin(4.0 * turn + 1.0) + 0.25 * uClock), 2.0) * smoothstep(0.1, 0.9, far);
  color += uFlood * (0.72 * exp(-1.25 * far * far) + 0.05 + 0.30 * shafts * exp(-0.8 * far * far));

  // The bench lies in the dark but for what the lamp and the honey throw on it, and mirrors what hangs over it.
  float edge = BENCH * high + 0.012 * uDrift.y, depth = max(edge - p.y, 0.0) / high, below = smoothstep(0.030, -0.030, p.y - edge);
  float across = p.x - LAMP_AT.x, streaks = 0.972 + 0.028 * sin(38.0 * p.x / (0.5 + 2.0 * depth) + 2.0 * sin(5.0 * p.x));
  vec3 mirrored = textureLod(uAura, vec2(vUv.x, clamp(0.5 + 0.5 * (2.0 * edge - p.y) / high, 0.0, 1.0)), 0.0).rgb;
  vec3 wood = vec3(0.0042, 0.0024, 0.0016);
  wood += uLamp * warm * (1.0 + 0.8 * uBeat) * vec3(0.086, 0.040, 0.0135) * exp(-3.0 * across * across) * exp(-7.0 * depth) * streaks;
  wood += uLamp * vec3(0.014, 0.0064, 0.0024) * exp(-0.9 * across * across) * exp(-2.0 * depth) * streaks;
  wood += 0.30 * mirrored * exp(-3.2 * depth);
  float pool = length(vec2(p.x * 1.15, (depth - 0.15) * 3.6));
  wood += uSpill * (exp(-7.0 * pool * pool) + 0.55 * exp(-pow((pool - 0.34) * 9.0, 2.0)) * exp(-3.0 * p.x * p.x)) * streaks;
  wood += uFlood * 0.50 * exp(-1.4 * flood.x * flood.x) * exp(-1.8 * depth) * streaks;
  color = mix(color, wood, below);
  color += uLamp * vec3(0.060, 0.029, 0.0100) * exp(-abs(p.y - edge) * 34.0) * exp(-2.2 * across * across);

  vec2 v = vUv - 0.5;
  outColor = vec4(color * (1.0 - 0.70 * smoothstep(0.12, 0.62, dot(v, v))), 0.0);
}
