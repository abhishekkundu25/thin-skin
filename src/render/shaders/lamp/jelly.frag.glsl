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
uniform float uClock;
uniform bool uFine; // whether there is time for what is small
uniform vec3 uAbsorb[MEDIA]; // what a metre takes from light, and what it throws back
uniform vec3 uScatter[MEDIA];

// How light is mirrored, and how much less it is bent, so that jelly stays clear.
const float IOR = 1.36, BEND = 1.18, HONEY_BEND = 1.16;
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

// What is seen of the room in a direction, from a place on the far side of the jelly.
vec3 behindIt(vec3 at, vec3 dir, float blur) {
  vec4 scene = textureLod(uScene, clamp(project(at + dir * 2.2), 0.002, 0.998), 0.0);
  return mix(0.55 * scene.rgb + 0.75 * roomAt(dir, blur), scene.rgb, scene.a);
}

// The light that comes through so many millimetres of skin: next to nothing at first, and hotter with every halving.
vec3 shineOf(float skin) {
  float halvings = log2(3.0 / max(skin, 0.06));
  vec3 color = mix(vec3(1.0, 0.24, 0.02), vec3(1.0, 0.56, 0.12), smoothstep(-1.5, 1.5, halvings));
  color = mix(color, vec3(1.0, 0.80, 0.42), smoothstep(1.2, 4.4, halvings));
  return color * 0.17 * exp2(0.92 * halvings) * smoothstep(14.0, 5.0, skin);
}

// Loose honey: glossy, clear and full of light.
vec3 dropSeen(vec3 point, vec3 view, vec3 normal, vec3 back, float thick, int medium) {
  vec3 dye = uAbsorb[medium], cloud = uScatter[medium], all = dye + cloud;
  float way = 0.8 * thick + 0.25 * (1.0 - exp(-14.0 * thick));
  vec3 inward = refract(view, normal, 1.0 / 1.4), leaving = refract(inward, -back, 1.4);
  if (leaving == vec3(0.0)) leaving = inward;
  vec3 light = 0.5 * roomAt(-normal, 4.0) + 0.25 * roomAt(uToLamp, 4.0) + glowsAt(point);
  vec3 body = behindIt(point, leaving, 1.5) * exp(-dye * way) + cloud / all * (1.0 - exp(-all * way)) * light;
  float shine = fresnel(max(-dot(view, normal), 0.0), 1.45);
  return mix(body, min(roomAt(reflect(view, normal), 1.0), vec3(12.0)), shine);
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
    vec3 beyond = mix(behindIt(far, leaving, 1.0), roomAt(reflect(inward, farNormal), 2.0), inner);
    vec3 haze = 0.5 * roomAt(normalize(view + 0.4 * normal), 5.0) + 0.3 * roomAt(vec3(0.0, 1.0, 0.0), 5.0) + glowsAt(point + 0.4 * chord * view);
    vec3 through = exp(-(dye + cloud) * chord);
    light = beyond * through + haze * (1.0 - exp(-cloud * chord));

    if (core >= 0) {
      openCore(core);
      Honey honey = meet(frontRest.xyz, backRest.xyz, chord);
      vec3 honeyDye = uAbsorb[LIQUID(core)], honeyCloud = uScatter[LIQUID(core)], amber = honeyCloud / max(honeyCloud.r, 1e-3);
      float line = honey.beside / pixel, cover = 1.0 - smoothstep(-0.7, 0.7, line);
      // The light of the honey in the jelly around it.
      float around = max(honey.beside, 0.0);
      light += amber * 0.10 * uLamp * exp(-9.0 * around) * (1.0 - cover);
      light += shineOf(back.z) * uLamp * 0.8 * (honey.met ? exp(-honeyDye * (honey.leave - honey.enter)) : vec3(1.0));
      if (honey.met) {
        vec3 dir = (backRest.xyz - frontRest.xyz) / max(chord, 1e-3), ends[2];
        for (int i = 0; i < 2; i++) ends[i] = normalize(wallAt(frontRest.xyz + dir * (i == 0 ? honey.enter : honey.leave)) * toRest);
        vec3 wall = ends[0], away = ends[1];
        float thick = honey.leave - honey.enter, across = max(-dot(view, wall), 0.0);
        vec3 bent = refract(view, wall, 1.0 / HONEY_BEND), out3 = refract(bent, -away, HONEY_BEND);
        if (out3 == vec3(0.0)) out3 = reflect(bent, away);
        // Light that has come through all of it, and light that it holds.
        vec3 total = honeyDye + honeyCloud, lampward = roomAt(out3, 2.0) + 0.5 * roomAt(bent, 4.0);
        vec3 held = honeyCloud / total * (1.0 - exp(-total * thick)) * (1.2 * roomAt(normalize(bent - 0.8 * wall), 4.5) + 0.35 * roomAt(uToLamp, 4.0));
        vec3 body = lampward * exp(-honeyDye * thick) + held;
        float gloss = fresnel(across, 1.12) * 0.9;
        body = mix(body, roomAt(reflect(view, wall), 1.5), gloss);
        // The jelly in front of it takes some of its light.
        vec3 veil = exp(-(dye + cloud) * honey.enter);
        light = mix(light, body * veil + haze * (1.0 - exp(-cloud * honey.enter)), cover);
      }
      // A thin bright line where the honey ends, as in glass.
      light += amber * uLamp * 0.55 * exp(-line * line * 0.35);
      light += shineOf(front.z) * uLamp;
    }

    vec3 mirrored = min(roomAt(reflect(view, normal), kind == 1 ? 0.0 : 0.8), vec3(14.0));
    // A flat face would show the window as a white sheet over the honey, so there it only gets a sheen.
    if (kind == 1) mirrored *= min(1.0, 0.14 / (shine * luminance(mirrored) + 1e-3));
    light = light * (1.0 - shine) + mirrored * shine;
    float edge = smoothstep(0.015, 0.25, turned);
    light += edge * (0.35 * roomAt(reflect(view, bevel), 3.0) + 0.10 * roomAt(uToLamp, 4.0));
    light += rim * 0.10 * roomAt(uToLamp, 4.0);
  }
  light = max(light, 0.0);
#ifdef BEHIND
  outColor = vec4(min(light, vec3(12.0)), 1.0);
#else
  outColor = developed(light);
#endif
}
