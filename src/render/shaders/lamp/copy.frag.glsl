// The room where there is no jelly before it.
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
void main() { outColor = developed(textureLod(uScene, vUv, 0.0).rgb); }
