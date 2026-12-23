precision highp float;
in vec4 aPlace; // where, and which way is across
in vec2 aAcross; // the side, and how far around in metres
uniform vec2 uHalf;
uniform float uPoint;
out vec2 vAt; // pixels from the line, and metres around
out vec2 vSeen;
const float REACH = 3.0;
void main() {
  vAt = vec2(aAcross.x * REACH, aAcross.y);
  vec2 at = (aPlace.xy + aPlace.zw * aAcross.x * REACH * uPoint) / uHalf;
  vSeen = 0.5 + 0.5 * at;
  gl_Position = vec4(at, 0.0, 1.0);
}
