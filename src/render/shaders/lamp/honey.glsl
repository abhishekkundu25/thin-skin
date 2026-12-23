// Where a line of sight goes through the honey, and what is left of it in a pocket that was cut open.
//
// Direct3D copies a function to each place that calls it, and compiling every copy takes long. Whatever is needed for several
// points is therefore called in a loop, from one place.
mat4 airOf;
mat3 toRest;
float scale; // metres in the world in a unit at rest
bool isOpen; // whether honey can run out, so that a grid says where it still is
float fullness;

void openCore(int core) {
  openForm(core);
  airOf = AIR(core);
  toRest = TO_REST(core);
  scale = MILLIMETRES(core) / MM;
  isOpen = airOf[0].w >= 0.0;
  fullness = FULLNESS(core);
}

// Where the places in a box of the world around the honey of the jelly that hangs there are at rest. It is bent inside as well
// when it wobbles, which its two faces do not tell. See thin/bench/interior.ts. A GPU goes from one point of a texture to the
// next in 256 steps, which would show in the edge of the honey. So it only holds by how much they differ from a straight map.
uniform highp sampler3D uInterior;
uniform vec3 uInteriorFrom;
uniform vec3 uInteriorSize;
uniform mat3 uInteriorTurn;
uniform vec3 uInteriorRest; // the place at rest of the middle of the box
uniform int uInteriorCore; // which jelly that is, or -1

// The line of sight at hand. In any other jelly its places at rest go straight from the near face to the far one.
vec3 sightFrom, sightWay, restFrom, restWay;
bool isMapped;

// The place at rest of the one on the line of sight that is `t` metres behind the near face.
vec3 restAt(float t) {
  if (!isMapped) return restFrom + restWay * t;
  vec3 world = sightFrom + sightWay * t, near = clamp(world, uInteriorFrom, uInteriorFrom + uInteriorSize);
  vec3 bent = textureLod(uInterior, ((near - uInteriorFrom) / uInteriorSize * float(INTERIOR - 1) + 0.5) / float(INTERIOR), 0.0).xyz;
  return uInteriorRest + uInteriorTurn * (world - uInteriorFrom - 0.5 * uInteriorSize) + bent;
}

// Prepares it for the line from a near face, given with its place at rest, to a far one.
void lookAlong(int core, vec3 from, vec3 way, float len, vec3 a, vec3 b) {
  sightFrom = from;
  sightWay = way;
  isMapped = core == uInteriorCore;
  restFrom = a;
  restWay = (b - a) / max(len, 1e-4);
  // At a rim the far face can be missing, or be that of something else.
  if (abs(length(restWay) * scale - 1.0) > 0.5) restWay = toRest * way;
}

// How much of each corner of a grid in an open pocket is honey, four corners in a word. See liquid/inside.ts.
layout(std140) uniform Shares {
  uvec4 uShares[1024];
};
// From the share of honey to the distance from its surface, for the kernel in liquid/inside.ts.
const float KERNEL_DEPTH = 0.138;

float cornerAt(int i) { return float((uShares[i >> 4][(i >> 2) & 3] >> uint((i & 3) << 3)) & 255u); }

// Above 0 in air, below in honey, for an open pocket.
float airAt(vec3 rest) {
#ifdef PLAIN
  // It is taken as full or as empty.
  return fullness > 0.5 ? -1.0 : 1.0;
#else
  ivec3 size = ivec3(airOf[2].w, airOf[3].xy);
  vec3 p = clamp(rest * airOf[1].w + airOf[2].xyz, vec3(0.0), vec3(size) - 1.001), f = fract(p);
  ivec3 at = ivec3(p);
  int first = int(airOf[0].w) + at.x + size.x * (at.y + size.y * at.z);
  float share = 0.0;
  for (int i = 0; i < 8; i++) {
    ivec3 corner = ivec3(i & 1, (i >> 1) & 1, i >> 2);
    vec3 part = mix(1.0 - f, f, vec3(corner));
    share += part.x * part.y * part.z * cornerAt(first + corner.x + size.x * (corner.y + size.y * corner.z));
  }
  return KERNEL_DEPTH * (0.5 - share / 255.0);
#endif
}

// What is left in an open pocket on the line of sight, between two distances: how thick it is all together, and where it
// begins, or -1.
vec2 leftIn(float enter, float leave) {
  float stride = (leave - enter) / float(LOOKS), thick = 0.0, first = -1.0, before = 1.0;
  for (int i = 0; i < LOOKS; i++) {
    float t = enter + (float(i) + 0.5) * stride, d = airAt(restAt(t));
    if (first < 0.0 && d < 0.0) first = i == 0 ? enter : t - stride * clamp(-d / (before - d), 0.0, 1.0);
    thick += clamp(0.5 - d / 0.05, 0.0, 1.0) * stride;
    before = d;
  }
  return vec2(thick, first);
}

// Out of the honey that is left in an open pocket, at rest and not of length 1.
vec3 surfaceAt(vec3 rest) {
  vec3 g = vec3(1e-6);
  for (int i = 0; i < 4; i++) {
    vec3 e = 0.06 * vec3(i == 0 || i == 3 ? 1.0 : -1.0, i == 2 || i == 3 ? 1.0 : -1.0, i == 1 || i == 3 ? 1.0 : -1.0);
    g += e * airAt(rest + e);
  }
  return g;
}

// Out of the honey, at rest and not of length 1. One of the blobs, or two where they melt together.
vec3 wallAt(vec3 rest) {
  float d = NOWHERE;
  vec3 out3 = vec3(0.0, 1.0, 0.0);
  for (int i = 0; i < BLOBS; i++) {
    vec3 radii = blobRadii[i];
    if (radii.x <= 0.0) break;
    vec4 at = blobAt[i];
    vec3 p = rest - at.xyz, back = vec3(1.0, 1.0, 0.0);
    float far = max(length(p.xz), 1e-4);
    vec2 round2 = p.xz / far;
    if (at.w > 0.0) p = vec3(far - at.w, p.y, 0.0);
    vec3 q = p / (radii * radii);
    float k = length(p / radii) + 1e-3, one = k * (k - 1.0) / (length(q) + 1e-3);
    vec3 n = q / (length(q) + 1e-4);
    if (at.w > 0.0) n = vec3(n.x * round2.x, n.y, n.x * round2.y);
    float h = 0.5 * max(MELT - abs(d - one), 0.0) / MELT;
    out3 = one < d ? mix(n, out3, h) : mix(out3, n, h);
    d = min(d, one) - h * h * MELT;
  }
  return out3;
}

// Where the line of sight goes through the honey, in metres in the world.
struct Honey {
  bool met;
  float enter;
  float leave;
  float beside; // how far it goes past the honey, below 0 through it
  vec3 near; // the place at rest where it is nearest to the honey, or deepest in it
};

// The faces that cuts have left on one jelly at rest: it lies where dot(xyz, p) < w.
uniform vec4 uFaces[FACES];
uniform int uFaceCount;
uniform int uFaceCore;

// How much jelly there is between the honey and the nearest cut, in millimetres, where a line of sight comes nearest to the
// honey. Seen from the side a cut shows no face, only this gap.
float gapAt(int core, Honey honey) {
  if (core != uFaceCore) return THICK;
  float out3 = NOWHERE;
  for (int i = 0; i < uFaceCount; i++) out3 = min(out3, uFaces[i].w - dot(uFaces[i].xyz, honey.near));
  return (max(out3, 0.0) * scale + max(honey.beside, 0.0)) * MM;
}

// `reach` is how far there is jelly. A line that only just touches the honey must be told from one that only just does not,
// since that is the edge by which the hand aims.
Honey meet(float reach) {
  Honey honey = Honey(false, reach, reach, NOWHERE, restAt(0.0));
  if (reach < 1e-3) return honey;
  // A little more than the ball around the honey, for the light around it, and because jelly may be bent.
  vec3 off = honey.near - blobBall.xyz, way = toRest * sightWay;
  float wide = blobBall.w + 0.28, square = dot(way, way), along = dot(off, way), inside = along * along - square * (dot(off, off) - wide * wide);
  if (inside <= 0.0) return honey;
  float t = max((-along - sqrt(inside)) / square, 0.0), end = min((sqrt(inside) - along) / square, reach), before = NOWHERE, last = t, least = 0.014 * scale, touch = 0.001 * scale;
  // The last three points, by which it is known where between them the line comes nearest.
  vec3 at3 = vec3(t), d3 = vec3(NOWHERE);
  bool isLast = false;
  for (int i = 0; i < MARCH; i++) {
    vec3 rest = restAt(t);
    float d = coreAt(rest) * scale;
    bool isIn = honey.met;
    if (isIn && d < honey.beside) {
      honey.beside = d;
      honey.near = rest;
    }
    if (isLast) break;
    if (isIn ? d > -touch : d < touch) {
      // Between this point and the one before.
      float at = before == NOWHERE ? t : mix(last, t, clamp(before / (before - d), 0.0, 1.0));
      if (isIn) honey.leave = at;
      else {
        honey.met = true;
        honey.enter = at;
        honey.beside = 0.0;
        end = reach;
      }
      isLast = isIn;
    }
    before = d;
    last = t;
    at3 = vec3(at3.yz, t);
    d3 = vec3(d3.yz, d);
    if (!honey.met && d < honey.beside) {
      honey.beside = d;
      honey.near = rest;
    }
    if (!honey.met && d3.x < NOWHERE && d3.y <= d3.x && d3.y <= d3.z && d3.y <= honey.beside) {
      // The lowest point of a curve through all three.
      float u = at3.x - at3.y, v = at3.z - at3.y, p = (d3.x - d3.y) / u, q = (d3.z - d3.y) / v, bend = (q - p) / (v - u);
      if (bend > 0.0) {
        float turn = clamp(-0.5 * (p - bend * u) / bend, u, v);
        honey.near = rest + way * (at3.y + turn - t);
        honey.beside = max(d3.y + turn * (p - bend * u + bend * turn), 0.0);
      }
    }
    if (isLast || (t >= end && honey.met)) {
      // Once more in the middle of its way through, where it is deepest if the honey is round there.
      if (!isLast) honey.leave = end;
      isLast = true;
      t = 0.5 * (honey.enter + honey.leave);
    } else if (t >= end) break;
    else t = min(t + max(0.92 * abs(d), least), end);
  }
  return honey;
}
