// The straight cut that is about to be made, as a band along it that goes a little beyond both ends.
precision highp float;
precision highp int;
uniform vec4 uAim; // from where to where
uniform vec2 uHalf;
uniform float uPoint;
out vec2 vAt; // metres from where it comes into the jelly, and pixels from the line
flat out float vLong;
const float BEYOND = 3.0, REACH = 9.0;
void main() {
  vec2 way = uAim.zw - uAim.xy;
  float wide = max(length(way), 1e-4);
  vec2 along = way / wide, corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1);
  vAt = vec2(mix(-BEYOND, wide + BEYOND, corner.x), (corner.y * 2.0 - 1.0) * REACH);
  vLong = wide;
  gl_Position = vec4((uAim.xy + along * vAt.x + vec2(-along.y, along.x) * vAt.y * uPoint) / uHalf, 0.0, 1.0);
}
