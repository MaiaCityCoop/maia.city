// Four weaves and the folds that lie over them, each a square that repeats: threads as heights, so
// that light finds them. Drawn once like the skin.

/** Metres one square of threads and one square of folds are wide. */
export const THREADS = 0.048;
export const FOLDS = 0.62;
export const WEAVES = 5;

export const CLOTH_PAINT = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 result;
uniform float uLayer;
float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
/** Noise that is the same at both edges of a square of "n" cells. */
float noise(vec2 p, float n) {
	vec2 i = floor(p), u = fract(p);
	u = u * u * (3.0 - 2.0 * u);
	vec2 a = mod(i, n), b = mod(i + 1.0, n);
	return mix(mix(hash(a), hash(vec2(b.x, a.y)), u.x), mix(hash(vec2(a.x, b.y)), hash(b), u.x), u.y);
}
float cloudy(vec2 uv, float n) {
	return 0.55 * noise(uv * n, n) + 0.3 * noise(uv * n * 2.0 + 5.0, n * 2.0) + 0.15 * noise(uv * n * 4.0 + 9.0, n * 4.0);
}
/** x: height in millimetres, y: how light the thread is. */
vec2 jersey(vec2 uv) {
	const float N = 58.0;
	vec2 p = uv * vec2(N, N * 1.25);
	p.x += 0.13 * (noise(uv * 40.0, 40.0) - 0.5);
	float col = floor(p.x), x = fract(p.x) - 0.5;
	// A column of small V: two legs that lean against each other.
	float y = p.y + abs(x) * 1.25;
	float loop = 0.5 + 0.5 * cos(6.2832 * y);
	float leg = 1.0 - pow(abs(abs(x) - 0.24) / 0.25, 2.0);
	float fuzz = noise(uv * 256.0, 256.0);
	return vec2(0.16 * max(leg, 0.0) * (0.45 + 0.55 * loop) + 0.03 * fuzz,
		0.85 + 0.2 * hash(vec2(mod(col, N), mod(floor(y), N * 1.25))) - 0.12 * (1.0 - leg));
}
vec2 twill(vec2 uv, float n, float lean) {
	vec2 p = uv * n;
	p += 0.3 * (vec2(noise(uv * 32.0, 32.0), noise(uv * 32.0 + 3.0, 32.0)) - 0.5);
	float over = fract((floor(p.x) * lean + floor(p.y)) / 4.0);
	bool warp = over < 0.62;
	vec2 u = fract(p) - 0.5;
	float across = warp ? u.x : u.y;
	float bow = 1.0 - pow(abs(across) * 1.9, 2.0);
	float along = fract((p.y + floor(p.x) * lean) / 4.0);
	float rise = warp ? sin(3.1416 * clamp(along / 0.68, 0.0, 1.0)) : 0.25;
	float id = warp ? mod(floor(p.x), n) : mod(floor(p.y), n) + 300.0;
	return vec2(0.13 * max(bow, 0.0) * (0.35 + 0.65 * rise) + 0.02 * noise(uv * 256.0, 256.0),
		(warp ? 1.0 : 0.8) * (0.86 + 0.26 * hash(vec2(id, 4.0))));
}
vec2 wool(vec2 uv) {
	// Broad ribs that change their lean, felted until they almost vanish.
	float side = step(0.5, fract(uv.x * 6.0)) * 2.0 - 1.0;
	float rib = 0.5 + 0.5 * sin(6.2832 * (uv.y * 42.0 + side * uv.x * 42.0));
	float hair = 0.0, light = 0.0;
	for (float i = 0.0; i < 3.0; i++) {
		float n = 64.0 * (1.0 + i);
		vec2 p = uv + 0.02 * vec2(noise(uv * 16.0 + i, 16.0), noise(uv * 16.0 + 7.0 + i, 16.0));
		float s = abs(noise(vec2(p.x + p.y * (i - 1.0), p.y) * n, n) - 0.5) * 2.0;
		hair += pow(1.0 - s, 6.0) / 3.0;
		light += hash(floor(uv * n)) / 3.0;
	}
	return vec2(0.06 * rib + 0.17 * hair, 0.72 + 0.32 * hair + 0.22 * light + 0.1 * rib);
}
vec2 leather(vec2 uv) {
	const float N = 56.0;
	vec2 p = uv * N;
	vec2 i = floor(p), u = fract(p);
	float a = 9.0, b = 9.0;
	for (int y = -1; y <= 1; y++)
		for (int x = -1; x <= 1; x++) {
			vec2 o = vec2(x, y), c = mod(i + o, N);
			vec2 r = o + 0.15 + 0.7 * vec2(hash(c), hash(c + 31.7)) - u;
			float d = dot(r, r);
			if (d < a) { b = a; a = d; } else b = min(b, d);
		}
	float cell = smoothstep(0.0, 0.35, sqrt(b) - sqrt(a));
	return vec2(0.07 * cell + 0.05 * cloudy(uv, 8.0), 0.9 + 0.1 * cell);
}
/** Cloth that has been worn: long creases that run into each other. Heights over 620 mm. */
vec2 folds(vec2 uv) {
	vec2 w = vec2(cloudy(uv, 4.0), cloudy(uv + 0.37, 4.0)) - 0.5;
	vec2 p = uv + 0.09 * w;
	float a = 1.0 - abs(noise(p * vec2(5.0, 9.0), 45.0) * 2.0 - 1.0);
	float b = 1.0 - abs(noise(p * vec2(11.0, 13.0) + 3.0, 143.0) * 2.0 - 1.0);
	return vec2(5.0 * cloudy(uv, 5.0) + 3.4 * pow(a, 3.0) * cloudy(uv, 3.0) + 1.1 * pow(b, 4.0) * noise(uv * 6.0, 6.0), 1.0);
}
vec2 at(vec2 uv) {
	uv = fract(uv);
	if (uLayer < 0.5) return jersey(uv);
	if (uLayer < 1.5) return twill(uv, 96.0, 1.0);
	if (uLayer < 2.5) return wool(uv);
	if (uLayer < 3.5) return leather(uv);
	return folds(uv);
}
void main() {
	float e = 1.0 / 512.0;
	float wide = uLayer > 3.5 ? ${(FOLDS * 1000).toFixed(1)} : ${(THREADS * 1000).toFixed(1)};
	vec2 here = at(vUv);
	vec2 slope = vec2(at(vUv + vec2(e, 0.0)).x - at(vUv - vec2(e, 0.0)).x,
		at(vUv + vec2(0.0, e)).x - at(vUv - vec2(0.0, e)).x) / (2.0 * e * wide);
	vec3 n = normalize(vec3(-slope, 1.0));
	result = vec4(n.xy * 0.5 + 0.5, clamp(here.x / 0.25, 0.0, 1.0), clamp(here.y * 0.8, 0.0, 1.0));
}
`;
