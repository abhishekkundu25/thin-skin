in vec2 vAt;
flat in vec3 vLight;
out vec4 outColor;
void main() { outColor = vec4(vLight * (1.0 - smoothstep(0.35, 1.0, length(vAt))), 0.0); }
