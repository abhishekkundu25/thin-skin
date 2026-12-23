precision highp float;
in vec4 aPlace; // where, and which way is across
in vec2 aAcross; // how wide on which side, and how old
uniform vec2 uHalf;
uniform float uPoint; // metres in a pixel of the page
out vec3 vAt; // pixels from the middle, how wide it is, how old
const float REACH = 9.0;
void main() {
  float side = sign(aAcross.x);
  vAt = vec3(side * REACH, abs(aAcross.x), aAcross.y);
  gl_Position = vec4((aPlace.xy + aPlace.zw * side * REACH * uPoint) / uHalf, 0.0, 1.0);
}
