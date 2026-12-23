in vec2 vAt;
flat in vec3 vLight;
flat in float vRound;
out vec4 outColor;
void main() {
  float d = length(vAt), disc = (1.0 - smoothstep(0.88, 1.0, d)) * (0.62 + 0.38 * smoothstep(0.55, 0.92, d));
  outColor = vec4(vLight * mix(1.0 - smoothstep(0.30, 1.0, d), disc, vRound), 0.0);
}
