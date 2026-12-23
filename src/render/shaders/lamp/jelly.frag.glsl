// Shades one layer of jelly over everything behind it.
//
// The hand cuts along lines of sight and aims by tenths of a millimetre. So whatever has a place in the jelly, which is the
// honey and the faces on the far side, is drawn just there, as if jelly did not bend light. Only what has no place that
// matters is bent: the lamp and the room are looked up in the directions in which light would leave. That looks like glass
// all the same.
//
// Direct3D takes long to compile all of it. The first pictures may be drawn with PLAIN, which leaves out what is small.
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uFront;
uniform sampler2D uFrontRest;
uniform sampler2D uBack;
uniform sampler2D uBackRest;
uniform sampler2D uScene; // the room and the jelly behind this one, whose alpha tells where that is
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uForward;
uniform vec3 uRayX;
uniform vec3 uRayY;
uniform float uFocusZ;
uniform bool uFine; // whether there is time for what is small
uniform float uShine; // how much brighter than usual honey shows through thin skin
uniform float uGrip; // so many millimetres of skin behind a cut show like one
uniform float uMolten; // how much light is still in honey that runs out
uniform vec4 uFresh; // the face of the last cut at rest, where dot(xyz, p) = w
uniform vec4 uFreshMiddle; // and how far it reaches from there
uniform vec3 uFreshWay; // the way of the blade over it
uniform vec4 uRun; // how far a light has run over it from -1 to 1, how strong that is, and the same for a glint around its rim
uniform float uHair; // how many pixels wide half of the finest line is
uniform bool uAlone; // whether nobody has drawn what is behind the first layer
uniform vec3 uAbsorb[MEDIA]; // what a metre takes from light, and what it throws back
uniform vec3 uScatter[MEDIA];

// How light is mirrored, and how much less it is bent, so that jelly stays clear.
const float IOR = 1.36, BEND = 1.18;
// Share of the cells in the honey that hold a tiny bubble of air.
const float BUBBLES = 0.22;
const int DROP = 3;
const float NOTHING = 50.0;

float fresnel(float cosI, float eta) {
  float g = eta * eta - 1.0 + cosI * cosI;
  if (g <= 0.0) return 1.0;
  g = sqrt(g);
  float a = (g - cosI) / (g + cosI), b = (cosI * (g + cosI) - 1.0) / (cosI * (g - cosI) + 1.0);
  return 0.5 * a * a * (1.0 + b * b);
}

vec2 project(vec3 p) {
  vec4 clip = uViewProjection * vec4(p, 1.0);
  return clip.xy / clip.w * 0.5 + 0.5;
}

// Too much light behind the honey would wash out its edge.
vec3 tamed(vec3 light) { return light / (1.0 + 1.5 * luminance(light)); }

// What is seen of the room in a direction, from a place on the far side of the jelly. Jelly that is there is not bent.
vec3 behindIt(vec3 at, vec3 dir, float blur) {
  vec4 here = textureLod(uScene, vUv, 0.0), bent = textureLod(uScene, clamp(project(at + dir * 2.2), 0.002, 0.998), 0.0);
  vec3 lights = roomAt(dir, blur), room = tamed(mix(0.72 * bent.rgb + 0.42 * lights, lights, bent.a));
  return mix(room, here.rgb, here.a);
}

// The light that comes through so many millimetres of skin: next to nothing at first, and hotter with every halving. `grip`
// makes it hotter, but not wider.
vec3 shineOf(float skin, float grip) {
  float halvings = log2(3.0 / max(skin / grip, 0.05));
  vec3 color = mix(vec3(1.0, 0.20, 0.015), vec3(1.0, 0.46, 0.07), smoothstep(-1.0, 2.0, halvings));
  color = mix(color, vec3(1.0, 0.86, 0.55), smoothstep(2.0, 5.4, halvings));
  return color * 0.115 * exp2(0.80 * halvings) * smoothstep(9.0, 3.5, skin);
}

#ifndef PLAIN
// Light on the face that was just cut, on the jelly as well as on the slice, since both are the same place at rest.
vec3 onFresh(vec3 rest, float edge) {
  if (uRun.y + uRun.w <= 0.0 || abs(dot(uFresh.xyz, rest) - uFresh.w) > 0.03) return vec3(0.0);
  vec3 p = (rest - uFreshMiddle.xyz) / uFreshMiddle.w;
  float along = dot(p, uFreshWay), behind = uRun.x - along, turn = atan(dot(p, cross(uFresh.xyz, uFreshWay)), along) - uRun.z;
  float band = (behind > 0.0 ? exp(-4.0 * behind) : exp(-90.0 * behind * behind)) * uRun.y;
  turn = 6.2831853 * (fract(turn / 6.2831853 + 0.5) - 0.5);
  float glint = (turn < 0.0 ? exp(2.2 * turn) : exp(-60.0 * turn * turn)) * uRun.w * edge;
  return vec3(1.0, 0.80, 0.46) * (band * (0.22 + 1.6 * edge) + 3.2 * glint);
}

// The first bubble on a line through the honey, between two places at rest: how bright, how much it covers, how far along.
// They stay in their places, so one sees by them how it turns.
vec4 bubbleIn(vec3 from, vec3 to, float pixel) {
  const float CELL = 0.17;
  vec3 a = from / CELL, d = to / CELL - a;
  float len = length(d);
  if (len < 1e-3) return vec4(0.0);
  d /= len;
  vec3 cell = floor(a), stepDir = sign(d), inv = 1.0 / max(abs(d), 1e-4), side = (stepDir * (cell - a) + stepDir * 0.5 + 0.5) * inv;
  for (int i = 0; i < 18; i++) {
    if (hash13(cell * 1.7 + 11.0) < BUBBLES) {
      vec3 h = hash33(cell + 71.0), middle = cell + 0.15 + 0.7 * hash33(cell + 13.0);
      float size = mix(0.022, 0.085, h.x * h.x * h.x), along = dot(middle - a, d);
      vec3 closest = a + d * along - middle;
      float r = length(closest) / size, soft = clamp(pixel / (CELL * size), 0.05, 1.0);
      if (along > size && along < len - size && r < 1.0 + soft) {
        float cover = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r), rim = smoothstep(0.5, 0.95, r);
        vec3 n = normalize(closest / size - d * sqrt(max(1.0 - r * r, 0.0)));
        return vec4(0.05 + 0.25 * rim + 1.3 * smoothstep(0.55, 0.95, -n.y), cover * mix(0.35, 0.85, rim), along * CELL, 1.0);
      }
    }
    vec3 mask = step(side.xyz, min(side.yzx, side.zxy));
    if (dot(mask, side) > len) break;
    side += mask * inv;
    cell += mask * stepDir;
  }
  return vec4(0.0);
}
#endif

// How honey looks from so much of it: pale gold in a thread, and deeper with every bit more.
vec3 goldOf(vec3 dye, float thick) { return exp(-dye * (1.85 + 1.0 * thick)); }

// Loose honey: glossy, clear and full of light.
vec3 dropSeen(vec3 point, vec3 view, vec3 normal, vec3 back, float thick, int medium) {
  vec3 dye = uAbsorb[medium], inward = refract(view, normal, 1.0 / 1.4), leaving = refract(inward, -back, 1.4);
  if (leaving == vec3(0.0)) leaving = inward;
  float across = max(-dot(view, normal), 0.0), body2 = 1.0 - exp(-7.0 * thick);
  // The lamp stands behind it, so its upper edges are the brightest. While it is fresh it has light of its own.
  float rim = 1.0 - across, up = 0.5 + 0.5 * dot(normal, uToLamp);
  float lit = uLamp * (0.14 + 0.60 * smoothstep(-0.2, 1.0, dot(normal, uToLamp))) + uMolten * (0.20 + 0.34 * up * up + 0.62 * rim * rim);
  vec3 body = behindIt(point, leaving, 1.5) * exp(-dye * (thick + 0.12)) * (1.0 - 0.6 * body2) + goldOf(dye, thick) * (lit + 0.5 * luminance(glowsAt(point))) * body2;
  return body + min(roomAt(reflect(view, normal), 0.6), vec3(12.0)) * (0.045 + fresnel(across, 1.45));
}

// Everything about the honey in a jelly on the line of sight at hand, over what is behind it. `reach` is how far there is jelly,
// `skins` how much of it lies before the honey at the near face and at the far one, `grips` how much hotter that
// shows, and `far` where the far one is.
vec3 honeySeen(vec3 light, vec3 view, float reach, int core, vec2 skins, vec2 grips, float far, vec3 haze, vec3 dye, vec3 cloud, float pixel) {
  Honey honey = meet(reach);
  vec3 honeyDye = uAbsorb[LIQUID(core)], honeyCloud = uScatter[LIQUID(core)], amber = goldOf(honeyDye, 0.0);
  float line = honey.beside / pixel, cover = 1.0 - smoothstep(-0.7, 0.7, line), thick = honey.leave - honey.enter, hollow = isOpen ? 1.0 : 0.0;
  vec3 ends[2];
  for (int i = 0; i < 2; i++) ends[i] = normalize(wallAt(restAt(i == 0 ? honey.enter : honey.leave)) * toRest);
  vec3 wall = ends[0], away = ends[1];
  if (honey.met && isOpen) {
    vec2 left = leftIn(honey.enter, honey.leave);
    // Only the wall of the pocket is there, where it has run out.
    light = mix(light, roomAt(reflect(view, wall), 1.0), 0.5 * cover * fresnel(max(-dot(view, wall), 0.0), 0.80));
    cover *= smoothstep(0.0, 0.10, left.x);
    thick = left.x;
    if (left.y > honey.enter + 0.02) wall = normalize(surfaceAt(restAt(left.y)) * toRest);
    honey.enter = max(left.y, honey.enter);
    if (dot(wall, view) > -0.05) wall = normalize(wall - (dot(wall, view) + 0.05) * view);
  }
  if (cover > 0.0) {
    // It is a lens: the farther out light meets it, the more it is bent to the middle, so the lamp stands on its head below.
    vec3 aside = wall + away, bent = normalize(view - aside * (0.10 + 0.15 * dot(aside, aside)));
    float across = max(-dot(view, wall), 0.0);
    // Light that has come through all of it, and a little that it holds, most on the side away from the lamp.
    vec3 total = honeyDye + honeyCloud, lampward = tamed(1.5 * roomAt(bent, 1.0)) + 0.25 * roomAt(bent, 4.5);
    float gathers = smoothstep(0.10, 1.0, -dot(away, uToLamp)) + 0.8 * smoothstep(0.2, 1.0, -dot(wall, uToLamp));
    vec3 held = honeyCloud / total * (1.0 - exp(-total * thick)) * (0.06 + 0.34 * gathers) * roomAt(uToLamp, 3.0);
    // Deep, so that there is room for the light of thin skin above it.
    vec3 body = 0.70 * (lampward * exp(-honeyDye * thick) + held) + 0.22 * uMolten * goldOf(honeyDye, 0.6 * thick);
#ifndef PLAIN
    if (uFine) {
      vec4 bubble = bubbleIn(restAt(honey.enter), restAt(honey.leave), pixel / scale);
      body = mix(body, body * 1.6 + bubble.x * amber * uLamp * exp(-0.5 * honeyDye * bubble.z * scale), bubble.y * (1.0 - hollow));
    }
#endif
    body = mix(body, roomAt(reflect(view, wall), 1.0), 0.8 * fresnel(across, isOpen ? 1.4 : 1.14));
    // At its edge light goes astray, which is dark, and tells the edge from anything bright behind it.
    body *= 1.0 - 0.55 * exp(-pow(honey.beside / 0.045, 2.0));
    // The jelly in front of it takes some of its light, but less than it would, so that honey is honey in any flavour.
    light = mix(light, body * exp(-(0.4 * dye + cloud) * honey.enter) + haze * (1.0 - exp(-cloud * honey.enter)), cover);
  }
  // What is near the honey on the far side lies in its light, but not next to its edge, which has to stand out.
  light += amber * uLamp * 0.26 * exp(-skins.y / 5.0) * smoothstep(0.02, 0.45, honey.beside) * (1.0 - hollow);
  // The edge by which the hand aims shows on whatever is behind it: a bright hair just inside of it and a dark one outside.
  float hair = line / uHair, sure = 1.0 - 0.75 * hollow;
  light *= 1.0 - 0.58 * sure * exp(-pow(hair - 0.75, 2.0) * 2.6);
  light += amber * uLamp * 0.60 * sure * exp(-pow(hair + 0.75, 2.0) * 2.6);
  // Honey burns behind skin that is nearly gone. From the side one sees that in its edge, and the gap stays dark, or it would
  // look like none.
  vec3 burning = shineOf(skins.x, grips.x) + 0.8 * shineOf(skins.y, grips.y) * exp(-honeyDye * thick * step(honey.leave, far)) + mix(0.30, 2.4, cover) * shineOf(gapAt(core, honey), uGrip);
  // A wound is molten for a moment.
  vec3 wound = goldOf(honeyDye, 0.1) * 1.15 * smoothstep(0.65, 1.0, uMolten) * exp(-1.6 * skins.x);
  return light + mix(burning * uShine, wound, hollow);
}

void main() {
  ivec2 texel = ivec2(gl_FragCoord.xy);
  vec4 front = texelFetch(uFront, texel, 0);
  if (front.w > NOTHING) {
#ifdef BEHIND
    discard;
#else
    outColor = developed(textureLod(uScene, vUv, 0.0).rgb);
    return;
#endif
  }
  vec4 frontRest = texelFetch(uFrontRest, texel, 0), back = texelFetch(uBack, texel, 0), backRest = texelFetch(uBackRest, texel, 0);
  int code = codeOf(frontRest.w), kind = KIND(code), medium = MEDIUM(code), core = CORE(code);
  vec3 ray = uForward + uRayX * (vUv.x * 2.0 - 1.0) + uRayY * (vUv.y * 2.0 - 1.0);
  float stretch = length(ray), eyeDistance = stretch * (front.w + uFocusZ), chord = max(back.w - front.w, 0.0) * stretch;
  float pixel = 2.0 * length(uRayY) * eyeDistance / float(textureSize(uFront, 0).y);
  vec3 view = ray / stretch, point = uEye + view * eyeDistance, far = point + view * chord;
  vec3 normal = unpacked(front.xy), farNormal = back.w < -NOTHING ? view : unpacked(back.xy);
  if (dot(normal, view) > -0.04) normal = normalize(normal - (dot(normal, view) + 0.04) * view);
  if (dot(farNormal, view) < 0.04) farNormal = normalize(farNormal + (0.04 - dot(farNormal, view)) * view);

  vec3 light;
  if (kind == DROP) light = dropSeen(point, view, normal, farNormal, chord, DROP_MEDIUM(code));
  else {
    // Where two faces meet, the edge is a little round and catches light.
    vec3 bevel = normal;
    float turned = 0.0, rim = 0.0;
#ifndef PLAIN
    for (int i = 0; i < 4; i++) {
      ivec2 off = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1);
      vec4 near = texelFetch(uFront, texel + off, 0);
      if (near.w > NOTHING) rim = 1.0;
      else {
        vec3 other = unpacked(near.xy);
        bevel += other;
        turned = max(turned, 1.0 - dot(other, normal));
      }
    }
    bevel = normalize(bevel);
#endif
    float facing = max(-dot(normal, view), 0.0), shine = fresnel(facing, IOR);
    vec3 inward = refract(view, normal, 1.0 / BEND), leaving = refract(inward, -farNormal, BEND);
    float inner = leaving == vec3(0.0) ? 1.0 : fresnel(max(dot(inward, farNormal), 0.0), 1.0 / BEND);
    if (leaving == vec3(0.0)) leaving = reflect(inward, farNormal);

    vec3 dye = uAbsorb[medium], cloud = uScatter[medium];
    vec3 beyond = mix(behindIt(far, leaving, 1.0), tamed(0.34 * roomAt(reflect(inward, farNormal), 2.5)), inner);
    // A part of the light comes straight through, or a face that turns the dark to the eye would look like black glass.
    vec4 here = textureLod(uScene, vUv, 0.0);
    beyond = mix(beyond, here.rgb, 0.36);
    vec3 haze = 0.5 * roomAt(normalize(view + 0.4 * normal), 5.0) + 0.3 * roomAt(vec3(0.0, 1.0, 0.0), 5.0) + glowsAt(point + 0.4 * chord * view);
    vec3 through = exp(-(dye + cloud) * chord);
    light = beyond * through + haze * (1.0 - exp(-cloud * chord));
    // The lamp is so warm that a cool flavour would hardly show in it, so it has a little light of its own.
    light += 0.055 * uLamp * (exp(-5.0 * dye) - min(min(exp(-5.0 * dye.r), exp(-5.0 * dye.g)), exp(-5.0 * dye.b))) * (1.0 - exp(-0.9 * chord));

    if (core >= 0) {
      openCore(core);
      // Behind a paw there can be the body, whose own faces nobody has looked for or found. The honey in it shows all the same.
      // What a cut has opened goes on in the formula where there is no jelly any more.
      bool goesOn = !isOpen;
#ifndef BEHIND
      goesOn = goesOn && (uAlone || here.a < 0.5);
#endif
      lookAlong(core, point, view, chord, frontRest.xyz, backRest.xyz);
      if (goesOn) restWay = toRest * view;
      light = honeySeen(light, view, goesOn ? chord + 3.0 : chord, core, vec2(front.z, back.w < -NOTHING ? THICK : back.z), vec2(kind == 0 ? 1.0 : uGrip, KIND(codeOf(backRest.w)) == 0 ? 1.0 : uGrip), chord, haze, dye, cloud, pixel);
      // Where the cut has opened the pocket there is no jelly to mirror anything.
      if (isOpen && front.z <= 0.0) shine = 0.0;
    }

    // The lamp in a face seen from the side would hide the honey, so only the window is mirrored in full.
    vec3 off = reflect(view, normal), mirrored = min(roomAt(off, kind == 1 ? 0.0 : 0.8), vec3(14.0)) * mix(0.22, 1.0, smoothstep(-0.55, 0.10, off.z));
    // A flat face would show the window as a white sheet over the honey, so there it only gets a sheen.
    if (kind == 1) mirrored *= min(1.0, 0.030 / (shine * luminance(mirrored) + 1e-3));
    light = light * (1.0 - shine) + mirrored * shine;
    float edge = smoothstep(0.015, 0.25, turned);
    light += edge * (0.35 * roomAt(reflect(view, bevel), 3.0) + 0.10 * roomAt(uToLamp, 4.0)) + rim * 0.10 * roomAt(uToLamp, 4.0) + 0.22 * max(edge, rim) * glowsAt(point);
#ifndef PLAIN
    light += onFresh(frontRest.xyz, max(edge, rim));
#endif
  }
  light = max(light, 0.0);
#ifdef BEHIND
  outColor = vec4(min(light, vec3(12.0)), 1.0);
#else
  outColor = developed(light);
#endif
}
