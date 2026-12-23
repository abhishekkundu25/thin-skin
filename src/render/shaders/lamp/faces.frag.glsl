// One peeled face of the jelly. How much skin lies between it and the honey is found here and not later, because the places
// that later passes get are only as fine as half a float.
in vec3 vNormal;
in vec3 vRest;
in float vZ;
flat in float vCode;
layout(location = 0) out vec4 outFace; // the normal in two numbers, the skin in millimetres, the depth
layout(location = 1) out vec4 outRest; // the place at rest and the code
uniform sampler2D uPrevious;
uniform sampler2D uPreviousRest;
uniform vec2 uPreviousScale; // from pixels here to those there

const int DROP = 3;

void main() {
#ifdef BEHIND
  bool isDrop = KIND(codeOf(vCode)) == DROP;
  ivec2 there = ivec2(gl_FragCoord.xy * uPreviousScale);
  float previous = texelFetch(uPrevious, there, 0).w;
#ifdef FRONT
  // The layer before has twice the resolution, so on a slope its depth is off by part of a pixel, and a face could follow
  // itself. Jelly right behind the liquid that lies on it is another face.
  float off = 0.75 * fwidth(vZ);
  if (previous < -50.0 || vZ < previous + 0.0015) discard;
  if (vZ < previous + 0.0015 + off && (KIND(codeOf(texelFetch(uPreviousRest, there, 0).w)) == DROP) == isDrop) discard;
#else
  if (previous < 50.0 && vZ < previous + 0.0005) discard;
  // Honey that runs inside of jelly does not end the jelly, nor the other way round.
  if ((KIND(codeOf(texelFetch(uPreviousRest, there, 0).w)) == DROP) != isDrop) discard;
#endif
#endif
  int core = CORE(codeOf(vCode));
  float skin = THICK;
  if (core >= 0) {
    openForm(core);
    skin = clamp(coreAt(vRest) * MILLIMETRES(core), 0.0, THICK);
  }
  outFace = vec4(packed(normalize(vNormal)), skin, vZ);
  outRest = vec4(vRest, vCode);
}
