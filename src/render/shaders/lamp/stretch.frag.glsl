in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
void main() { outColor = vec4(textureLod(uSource, vUv, 0.0).rgb, 0.0); }
