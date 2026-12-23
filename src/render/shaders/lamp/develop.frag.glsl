// The last pass: smooths edges, enlarges a picture of less than full size, and lets bright things shine beyond themselves.
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform sampler2D uBloom;
uniform vec2 uHalf;
uniform float uDare; // the dark comes in from the sides

float lumaAt(vec2 uv) { return textureLod(uSource, uv, 0.0).a; }

vec3 smoothEdge(vec2 uv, vec2 t) {
  vec4 m = textureLod(uSource, uv, 0.0);
  float nw = lumaAt(uv + vec2(-0.5, 0.5) * t), ne = lumaAt(uv + 0.5 * t), sw = lumaAt(uv - 0.5 * t), se = lumaAt(uv + vec2(0.5, -0.5) * t);
  float low = min(m.a, min(min(nw, ne), min(sw, se))), high = max(m.a, max(max(nw, ne), max(sw, se)));
  if (high - low < max(0.02, high * 0.06)) return m.rgb;
  vec2 along = vec2(-(nw + ne - sw - se), nw + sw - ne - se);
  float least = 1.0 / (min(abs(along.x), abs(along.y)) + max((nw + ne + sw + se) * 0.03, 0.008));
  along = clamp(along * least, -6.0, 6.0) * t;
  vec3 a = 0.5 * (textureLod(uSource, uv - along / 6.0, 0.0).rgb + textureLod(uSource, uv + along / 6.0, 0.0).rgb);
  vec4 b1 = textureLod(uSource, uv - along * 0.5, 0.0), b2 = textureLod(uSource, uv + along * 0.5, 0.0);
  vec3 b = 0.5 * a + 0.25 * (b1.rgb + b2.rgb);
  float l = luminance(b);
  return l < low || l > high ? a : b;
}

void main() {
  vec3 c = smoothEdge(vUv, 1.0 / vec2(textureSize(uSource, 0)));
  vec3 shine = texture(uBloom, vUv).rgb;
  // Near enough to adding light.
  c = sqrt(c * c + shine * 0.16);
  vec2 q = (vUv * 2.0 - 1.0) * min(uHalf / min(uHalf.x, uHalf.y), vec2(1.5));
  float dark = uDare * smoothstep(0.45, 1.45, length(q));
  c *= mix(vec3(1.0), vec3(0.34, 0.18, 0.14), dark);
  outColor = vec4(c + grain(gl_FragCoord.xy), 1.0);
}
