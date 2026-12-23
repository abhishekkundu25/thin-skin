// The pocket of honey as a formula in the space of the jelly at rest, see geometry/core.ts.
const float MELT = 0.1, NOWHERE = 1e3;
// How many millimetres of the game a unit at rest is in this jelly.
#define MILLIMETRES(core) AIR(core)[3].z

// Read once, because a place in a block that is only known when the shader runs makes everything that uses it slow to compile.
vec4 blobAt[BLOBS];
vec3 blobRadii[BLOBS];
vec4 blobBall;

void openForm(int core) {
  int form = FORM(core);
  mat4 places = uForms[2 * form], sizes = uForms[2 * form + 1];
  for (int i = 0; i < BLOBS; i++) {
    blobAt[i] = places[i];
    blobRadii[i] = sizes[i].xyz;
  }
  blobBall = places[3];
}

// About the distance to the honey, below 0 in it, and exactly 0 at its wall.
float coreAt(vec3 rest) {
  float d = NOWHERE;
  for (int i = 0; i < BLOBS; i++) {
    vec3 radii = blobRadii[i];
    if (radii.x <= 0.0) break;
    vec4 at = blobAt[i];
    vec3 p = rest - at.xyz;
    if (at.w > 0.0) p = vec3(length(p.xz) - at.w, p.y, 0.0);
    p /= radii;
    vec3 q = p / radii;
    float k = sqrt(dot(p, p) + 1e-6), one = k * (k - 1.0) / sqrt(dot(q, q) + 1e-6);
    float h = max(MELT - abs(d - one), 0.0) / MELT;
    d = min(d, one) - h * h * MELT * 0.25;
  }
  return d;
}
