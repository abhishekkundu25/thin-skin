precision highp float;
precision highp int;
in vec3 position;
in vec3 normal;
in vec3 rest;
in float code;
out vec3 vNormal;
out vec3 vRest;
out float vZ;
flat out float vCode;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uFocusZ;
const float BACK = 5.0;
void main() {
  vNormal = normal;
  vRest = rest;
  vCode = code;
  vec4 view = viewMatrix * vec4(position, 1.0);
  vZ = -view.z - uFocusZ;
  gl_Position = projectionMatrix * view;
  // Slices go behind the jelly that holds the honey, wherever they tumble, so that they never hide it.
  if (code < 1024.5 && KIND(codeOf(code)) != 3) {
    vZ += BACK;
    gl_Position.z = (projectionMatrix * vec4(view.xy, view.z - BACK, 1.0)).z * gl_Position.w / (gl_Position.w + BACK);
  }
}
