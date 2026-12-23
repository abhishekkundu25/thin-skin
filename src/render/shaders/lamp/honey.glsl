// Where a line of sight goes through the honey, and what is left of it in a pocket that was cut open.
//
// Direct3D copies a function to each place that calls it, and compiling every copy takes long. Whatever is needed for several
// points is therefore called in a loop, from one place.
mat4 airOf;
mat3 toRest;
bool isOpen; // whether honey can run out, so that a grid says where it still is

void openCore(int core) {
  openForm(core);
  airOf = AIR(core);
  toRest = TO_REST(core);
  isOpen = airOf[0].w >= 0.0;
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

struct Honey {
  bool met;
  float enter; // along the line of sight, in the world
  float leave;
  float beside; // how far the line of sight goes past the honey, below 0 through it
};

// `a` and `b` are the ends of the line at rest, `len` its length in the world. A line that only just touches must be told from
// one that only just does not, since that is the outline by which the hand aims.
Honey meet(vec3 a, vec3 b, float len) {
  Honey honey = Honey(false, len, len, NOWHERE);
  float reach = length(b - a);
  if (reach < 1e-3) return honey;
  vec3 dir = (b - a) / reach, off = a - blobBall.xyz;
  // A little more than the ball around the honey, for the light around it.
  float wide = blobBall.w + 0.25, along = dot(off, dir), inside = along * along - dot(off, off) + wide * wide, world = len / reach;
  if (inside <= 0.0) return honey;
  float t = max(-along - sqrt(inside), 0.0), end = min(sqrt(inside) - along, reach), before = NOWHERE, last = t;
  bool isLast = false;
  for (int i = 0; i < MARCH; i++) {
    float d = coreAt(a + dir * t);
    if (isLast) {
      // In the middle of its way, where it is deepest.
      honey.beside = d * world;
      break;
    }
    bool isIn = honey.met;
    if (isIn ? d > -0.001 : d < 0.001) {
      // Between this point and the one before.
      float at = before == NOWHERE ? t : mix(last, t, clamp(before / (before - d + (isIn ? -1e-5 : 1e-5)), 0.0, 1.0));
      if (!isIn) {
        honey.met = true;
        honey.enter = at;
        end = reach;
      } else honey.leave = at;
      isLast = isIn;
    } else if (!isIn) honey.beside = min(honey.beside, d * world);
    before = d;
    last = t;
    if (isLast || (t >= end && honey.met)) {
      if (!isLast) honey.leave = end;
      isLast = true;
      t = 0.5 * (honey.enter + honey.leave);
    } else if (t >= end) break;
    else t = min(t + max(0.92 * abs(d), 0.014), end);
  }
  honey.enter = honey.met ? honey.enter * world : len;
  honey.leave = honey.met ? min(honey.leave * world, len) : len;
  return honey;
}
