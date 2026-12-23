in vec2 vAt;
flat in vec3 vColor;
flat in vec2 vTime;
flat in int vKind;
out vec4 outColor;
void main() {
  float d = length(vAt), t = vTime.x;
  vec4 c = vec4(0.0);
  if (vKind == 0) {
    // A drop with the lamp behind it: bright below, and a spark of the window above.
    float cover = 1.0 - smoothstep(0.84, 1.0, d);
    vec3 body = vColor * mix(vec3(1.0, 0.72, 0.45), vec3(1.12, 1.15, 1.2), smoothstep(0.6, -0.8, vAt.y)) * mix(1.0, 0.72, smoothstep(0.4, 0.95, d));
    c = vec4(body + 0.9 * (1.0 - smoothstep(0.10, 0.28, length(vAt - vec2(-0.32, 0.38)))), 1.0) * cover;
  } else if (vKind == 1) {
    // Closes from its ends to the middle.
    float open = 1.0 - smoothstep(0.0, 1.0, t), x = abs(vAt.x), lens = max(1.0 - x * x, 0.0) * open, y = abs(vAt.y);
    float core = smoothstep(0.13 * lens + 0.02, 0.04 * lens, y) * smoothstep(0.0, 0.2, lens), glow = exp(-y * 5.0 / max(lens, 0.05)) * lens * (1.0 - smoothstep(0.7, 1.0, y));
    c = vec4(mix(vColor, vec3(1.0, 0.98, 0.94), 0.8) * core + vColor * 0.7 * glow, 0.7 * core);
  } else if (vKind == 2) {
    float thick = mix(0.06, 0.007, t), ring = exp(-pow((d - 0.93 + thick) / thick, 2.0));
    c = vec4(vColor * ring * pow(1.0 - t, 1.6), 0.0);
  } else if (vKind == 3) {
    float light = exp(-9.0 * vAt.y * vAt.y) * (1.0 - vAt.x * vAt.x) * smoothstep(1.0, 0.4, abs(vAt.y));
    c = vec4(mix(vColor, vec3(1.0), 0.5 * light) * light * (1.0 - t * t), 0.0);
  } else if (vKind == 4) {
    vec2 q = abs(vAt);
    float open2 = (1.0 - t) * (1.0 - smoothstep(0.75, 1.0, d)), light = exp(-60.0 * q.x * q.y / (0.05 + d) - 3.2 * d) + 1.4 * exp(-60.0 * d * d);
    c = vec4(mix(vColor * 1.1, vec3(1.0, 0.98, 0.94), smoothstep(1.2, 2.2, light)) * min(light, 1.3) * open2, 0.0);
  } else if (vKind == 5) {
    // Its head goes from one end to the other, and the tail is as long as a third of the way.
    float head = mix(-1.0, 1.15, t * (2.0 - t)), behind = head - vAt.x, tail = behind > 0.0 ? exp(-3.6 * behind) : 0.0;
    float y = abs(vAt.y), core = tail * exp(-60.0 * y * y) + 1.2 * exp(-pow(behind * vTime.y, 2.0) * 0.7 - 5.0 * y * y);
    c = vec4(mix(vColor, vec3(1.0, 0.97, 0.90), min(core, 1.0) * 0.75) * core * smoothstep(1.0, 0.8, y) * smoothstep(1.0, 0.8, t), 0.0);
  } else {
    float soft = 1.0 - smoothstep(0.0, 1.0, d);
    c = vec4(vColor * soft * soft * smoothstep(0.0, 0.06, t) * pow(1.0 - t, 1.7), 0.0);
  }
  outColor = c;
}
