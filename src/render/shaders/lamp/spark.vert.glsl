precision highp float;
precision highp int;
in vec4 aWay; // where from, and which way
in vec4 aTime; // when, how long, how large, what
in vec4 aColor; // and how it falls
uniform vec2 uHalf;
uniform float uTime;
uniform float uBenchTime;
out vec2 vAt;
flat out vec3 vColor;
flat out vec2 vTime; // how far through its life, and for a line how long it is, in widths
flat out int vKind;
void main() {
  vKind = int(aTime.w + 0.5);
  float gone = (vKind == 0 ? uBenchTime : uTime) - aTime.x, t = gone / aTime.y;
  if (!(t >= 0.0 && t < 1.0)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2.0 - 1.0, at = aWay.xy, along = vec2(1.0, 0.0), size = vec2(aTime.z);
  vTime = vec2(t, 1.0);
  if (vKind == 0) {
    vec2 speed = aWay.zw * exp(-1.1 * gone) - vec2(0.0, aColor.w * gone);
    at += aWay.zw * (1.0 - exp(-1.1 * gone)) / 1.1 - vec2(0.0, 0.5 * aColor.w * gone * gone);
    float fast = length(speed);
    along = fast > 1e-3 ? speed / fast : along;
    size *= vec2(1.0 + min(0.05 * fast, 0.9), 1.0) * smoothstep(1.0, 0.75, t);
  } else if (vKind == 1 || vKind == 5) {
    float way = length(aWay.zw);
    along = aWay.zw / max(way, 1e-3);
    at += 0.5 * aWay.zw;
    size = vec2(0.5 * way + aTime.z, aTime.z);
    vTime.y = size.x / size.y;
  } else if (vKind == 4) size *= 0.35 + 0.65 * smoothstep(0.0, 0.25, t);
  else if (vKind == 2) size *= 1.0 - pow(1.0 - t, 3.0);
  else if (vKind == 6) size *= 0.75 + 0.25 * (1.0 - pow(1.0 - t, 3.0));
  else {
    float slow = (1.0 - exp(-4.0 * gone)) / 4.0;
    at += aWay.zw * slow - vec2(0.0, 0.5 * aColor.w * gone * gone);
    vec2 speed = aWay.zw * exp(-4.0 * gone) - vec2(0.0, aColor.w * gone);
    along = speed / max(length(speed), 1e-3);
    size = vec2(aTime.z + 0.022 * length(speed), aTime.z);
  }
  vAt = corner;
  vColor = aColor.rgb;
  gl_Position = vec4((at + along * corner.x * size.x + vec2(-along.y, along.x) * corner.y * size.y) / uHalf, 0.0, 1.0);
}
