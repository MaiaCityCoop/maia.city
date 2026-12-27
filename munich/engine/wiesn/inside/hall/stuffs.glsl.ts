// What the stuffs of clay.ts look like, point by point. `uv` is the shape's own in metres, `p` the
// place in the hall. Each sets the colour, how smooth it is, how much it mirrors and what it glows.
import { STUFF } from './clay';

const n = (name: keyof typeof STUFF) => `stuff == ${STUFF[name]}`;

export const TOOLS = /* glsl */ `
uniform sampler2D tSigns;
uniform vec3 uClothA, uClothB, uPaintOwn;
uniform int uPattern;
uniform float uHallMerry;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x),
		mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float cloud2(vec2 p) {
	return noise2(p) * 0.5 + noise2(p * 2.03 + 7.1) * 0.27 + noise2(p * 4.1 + 3.7) * 0.15 + noise2(p * 8.3) * 0.08;
}
float lineAt(float d, float wide, float soft) { return 1.0 - smoothstep(wide, wide + soft, abs(d)); }
/** Rings that wet glasses leave: in every third of a metre there may be one, half of it wiped. */
float ringsOf(vec2 at) {
	float all = 0.0;
	for (int k = 0; k < 3; k++) {
		vec2 q = at * 3.4 + float(k) * vec2(0.37, 0.61);
		vec2 cell = floor(q);
		float luck = hash2(cell + float(k) * 7.0);
		if (luck > 0.62) continue;
		vec2 middle = vec2(hash2(cell + 3.1), hash2(cell + 9.7)) * 0.66 + 0.17;
		vec2 off = (q - cell - middle) / 3.4;
		float far = length(off), r = 0.05 + 0.004 * hash2(cell + 5.3);
		float thin = max(fwidth(far), 0.0016);
		float ring = 1.0 - smoothstep(0.0, thin + 0.003, abs(far - r) - 0.0008);
		// Dried up long ago: here a piece of it, there one, and most of it wiped away.
		all = max(all, ring * smoothstep(0.45, 0.8, noise2(off * 42.0 + cell)) * (0.3 + luck));
	}
	return all;
}
/** White and blue lozenges leaning as they do on the flag; 1 is white. */
float lozenge(vec2 at, vec2 size) {
	vec2 q = at / size;
	q.y += q.x * 0.24;
	vec2 across = vec2(q.x + q.y, q.x - q.y);
	vec2 soft = max(fwidth(across), vec2(0.002));
	vec2 wave = clamp((abs(fract(across * 0.5) - 0.5) - 0.25) / soft * 2.0, -1.0, 1.0);
	return 0.5 + 0.5 * wave.x * wave.y;
}
/** Painted clouds, none like another: balls of cloud piled up from the back to the front, each lit
 * from above with a dull belly, their outline curled by a brush. x is how much, y how light. */
vec2 heaped(vec2 at, float px) {
	const vec2 EACH = vec2(6.8, 4.3);
	vec2 cell = floor(at / EACH), out_ = vec2(0.0);
	vec2 curl = vec2(noise2(at * 1.15), noise2(at * 1.15 + 9.0)) - 0.5;
	vec2 small = vec2(noise2(at * 3.9 + 3.0), noise2(at * 3.9 + 17.0)) - 0.5;
	vec2 brush = at + 0.62 * curl + 0.24 * small + 0.07 * (noise2(at * 11.0) - 0.5);
	for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
		vec2 c = cell + vec2(i, j);
		if (hash2(c + 1.7) < 0.14) continue;
		vec2 m = (c + 0.5 + 0.5 * (vec2(hash2(c), hash2(c + 5.0)) - 0.5)) * EACH;
		float big = 0.62 + 0.62 * hash2(c + 9.0);
		vec2 q = (brush - m) / big;
		if (abs(q.x) > 2.7 || abs(q.y) > 1.7) continue;
		float lean = hash2(c + 2.3) - 0.5;
		q.x *= sign(lean) * (0.85 + 0.4 * abs(lean));
		q.y -= 0.24 * lean * q.x;
		for (int k = 0; k < 9; k++) {
			float h1 = hash2(c + float(k) * 3.1), h2 = hash2(c * 1.37 + float(k) * 5.7);
			// Those behind stand high, those before them low.
			float t = mod(float(k) * 4.0, 9.0) / 4.0 - 1.0 + 0.16 * (h1 - 0.5);
			float r = (0.3 + 0.32 * h2) * (1.0 - 0.42 * t * t) + 0.08;
			float back_ = 1.0 - float(k) / 8.0;
			vec2 b = q - vec2(t * 1.6, (1.0 - t * t) * (0.62 * back_ + 0.22 * (h1 - 0.5)) - 0.18);
			float d = length(b * vec2(0.92, 1.06));
			float in_ = smoothstep(r, r - 0.05 - 2.0 * px, d);
			float ball = b.y / r + 0.55 * small.x + 0.3 * curl.y;
			float lit = smoothstep(-0.95, 0.55, ball);
			// A line of shade where the next one lies behind it.
			lit -= 0.24 * smoothstep(0.7 * r, r, d) * smoothstep(0.3, -0.6, ball);
			out_ = mix(out_, vec2(1.0, clamp(lit + 0.14 * back_, 0.0, 1.0)), in_);
		}
	}
	return out_;
}
float starAt(vec2 at) {
	vec2 cell = floor(at / 1.7);
	vec2 q = (fract(at / 1.7) - 0.5 - 0.5 * (vec2(hash2(cell), hash2(cell + 4.0)) - 0.5)) * 1.7;
	float a = atan(q.x, q.y), size = 0.09 + 0.12 * hash2(cell + 8.0);
	float r = size * (0.55 + 0.45 * cos(a * 5.0));
	return smoothstep(0.02, -0.02, length(q) - r) * step(0.25, hash2(cell + 2.0));
}
/** What is printed on the ceiling's cloth: colour, and in w how much light it lets through. */
vec4 printed(vec2 at, float px) {
	vec3 a = uClothA, b = uClothB;
	if (uPattern == 1) return vec4(mix(b, a, lozenge(at.yx, vec2(0.62, 1.05))), 0.8);
	if (uPattern == 2) {
		vec2 c = heaped(at, px);
		vec3 sky = a * vec3(0.62, 0.72, 0.8) * (0.86 + 0.26 * cloud2(at * 0.3));
		vec3 heap = mix(vec3(0.4, 0.37, 0.38), vec3(0.98, 0.93, 0.86), c.y);
		return vec4(mix(sky, b * heap * (0.9 + 0.2 * noise2(at * 6.0)), 0.96 * c.x), 0.72);
	}
	if (uPattern == 3) {
		vec3 sky = mix(b, a, cloud2(at * 0.24)) * 1.2;
		return vec4(mix(sky, vec3(0.95, 0.68, 0.2), starAt(at)), 0.5);
	}
	// A length of cloth: along both edges a twig with leaves, and at every step a pretzel on a bow.
	vec2 q = vec2((fract(at.x / 1.5) - 0.5) * 1.5, abs(fract(at.y / 2.4) - 0.5) * 2.4 - 0.72);
	float bend = 0.05 * sin(at.x * 8.38);
	float cell = floor(at.x / 0.15), side = mod(cell, 2.0) * 2.0 - 1.0;
	vec2 leaf = vec2((fract(at.x / 0.15) - 0.5) * 0.15, q.y - bend - side * 0.1);
	leaf = mat2(0.62, 0.78 * side, -0.78 * side, 0.62) * leaf;
	float r = length(leaf / vec2(0.1, 0.046)) + 0.08 * sin(leaf.x * 160.0);
	float green = max(smoothstep(1.04 + px * 12.0, 0.94, r), lineAt(q.y - bend, 0.009, 0.006 + px));
	vec3 hue = mix(a, b * (0.8 + 0.4 * hash2(vec2(cell, floor(at.y / 2.4)))), 0.8 * green);
	hue = mix(hue, a, 0.4 * lineAt(leaf.y, 0.003, 0.004 + px) * step(r, 0.9));
	hue = mix(hue, b, 0.7 * (lineAt(q.y - 0.31, 0.012, 0.008 + px) + lineAt(q.y + 0.31, 0.012, 0.008 + px)));
	float clear_ = smoothstep(0.3, 0.27, length(q * vec2(1.0, 1.15)));
	hue = mix(hue, a, clear_);
	float knot = lineAt(length(vec2(abs(q.x) - 0.1, q.y - 0.05)) - 0.11, 0.026, 0.02 + px);
	knot = max(knot, lineAt(abs(q.x) * 0.9 + q.y + 0.06, 0.018, 0.02 + px) * step(length(q + vec2(0.0, 0.03)), 0.16));
	hue = mix(hue, vec3(0.55, 0.2, 0.05), knot * 0.9);
	vec2 tie = vec2(abs(q.x), q.y + 0.17);
	float bow = smoothstep(0.012 + px, 0.0, abs(tie.y) - tie.x * 0.55) * step(tie.x, 0.17);
	return vec4(mix(hue, uPaintOwn, bow * 0.8), 0.78);
}
`;

/** A chain of cases; it reads and writes hue, rough, shiny, glow, bump and shade. */
export const STUFFS = /* glsl */ `
	if (${n('paint')}) {
		hue *= 0.9 + 0.14 * noise2(uv * 3.0 + p.zx * 0.4);
		// Shoes, trays and mops: the lowest hand's breadth of everything is scuffed.
		hue *= 1.0 - 0.35 * smoothstep(0.35, 0.0, p.y) * noise2(uv * vec2(9.0, 3.0));
		rough = 0.42; shiny = 0.8;
	} else if (${n('timber')}) {
		float close = 1.0 - smoothstep(0.006, 0.05, px);
		float grain = noise2(vec2(uv.x * 70.0, uv.y * 1.6 + p.x)) * 0.6 + noise2(vec2(uv.x * 190.0, uv.y * 4.0)) * 0.4;
		hue *= 0.78 + 0.26 * noise2(uv * vec2(4.0, 0.5) + p.zx * 0.2) + 0.34 * close * (grain - 0.5);
		float crack = smoothstep(0.985, 1.0, 1.0 - abs(noise2(vec2(uv.x * 9.0, uv.y * 0.35)) - 0.5)) * close;
		hue *= 1.0 - 0.6 * crack;
		rough = 0.6; shiny = 0.5;
	} else if (${n('boards')}) {
		float board = uv.x / 0.15;
		float own = hash2(vec2(floor(board), floor(p.y * 0.25) + floor(p.z * 0.1)));
		float gap = lineAt(abs(fract(board) - 0.5) - 0.5, 0.035, max(wide.x * 8.0, 0.02));
		float close = 1.0 - smoothstep(0.006, 0.04, px);
		hue *= (0.84 + 0.26 * own) * (1.0 - 0.62 * gap * (1.0 - smoothstep(0.05, 0.16, px)));
		hue *= 0.88 + 0.28 * close * (noise2(vec2(uv.x * 80.0, uv.y * 1.8 + own * 9.0)) - 0.2);
		hue *= 1.0 - 0.3 * smoothstep(0.5, 0.0, p.y);
		rough = 0.5; shiny = 0.6;
	} else if (${n('floor')}) {
		float row = p.z / 0.195;
		float joint = p.x / 3.9 + 0.37 * floor(row);
		float own = hash2(vec2(floor(row), floor(joint)));
		float near_ = 1.0 - smoothstep(0.02, 0.12, px);
		// Three millimetres of dirt between two boards; far off they melt into the wood.
		float thin = 0.0015 / max(px, 0.0015);
		float gap = max(lineAt(abs(fract(row) - 0.5) - 0.5, 0.0077, 0.006 + px * 5.0),
			lineAt(abs(fract(joint) - 0.5) - 0.5, 0.0004, 0.0004 + px * 0.26)) * (0.35 + 0.65 * thin);
		float grain = noise2(vec2(p.x * 3.0, p.z * 85.0)) * 0.55 + noise2(vec2(p.x * 9.0, p.z * 210.0)) * 0.45;
		hue = mix(vec3(0.235, 0.2, 0.15), vec3(0.32, 0.275, 0.205), own);
		hue *= 0.86 + 0.32 * near_ * (grain - 0.4) + 0.2 * (cloud2(p.xz * 0.7) - 0.5);
		vec4 map = hallMap(p);
		float used = cloud2(p.xz * 1.9 + 3.0);
		// Trodden pale and grey where all of them walk, dark with beer where they stand and wait.
		hue = mix(hue, vec3(0.27, 0.235, 0.19) * (0.85 + 0.3 * used), 0.45 * map.g * used);
		float wet = smoothstep(0.6, 0.72, cloud2(p.xz * 0.9 + 11.0) + 0.24 * map.b + 0.08 * map.g * uHallMerry - 0.08);
		float damp = smoothstep(0.42, 0.62, cloud2(p.xz * 0.55 + 11.0) + 0.24 * map.b + 0.06 * uHallMerry);
		hue *= 1.0 - 0.42 * damp;
		float dust = smoothstep(0.5, 0.75, cloud2(p.xz * 0.9 - 4.0) + 0.16 * map.b) * (1.0 - 0.7 * wet);
		float flake = smoothstep(0.55, 0.8, noise2(p.xz * 160.0) * 0.6 + noise2(p.xz * 60.0) * 0.5);
		hue = mix(hue, vec3(0.52, 0.4, 0.23), dust * mix(0.34, flake * 0.8, near_));
		hue *= 1.0 - 0.5 * gap * (1.0 - 0.5 * dust) * (1.0 - smoothstep(0.04, 0.14, px));
		vec2 nail = vec2((abs(fract(joint) - 0.5) - 0.485) * 3.9, (abs(fract(row) - 0.5) - 0.28) * 0.195);
		hue *= 1.0 - 0.6 * near_ * smoothstep(0.006, 0.003, length(nail));
		rough = mix(0.75, 0.3, wet); shiny = mix(0.25, 0.42, wet);
		shade *= 1.0 - 0.72 * map.r * smoothstep(0.7, 0.0, p.y - 0.06);
	} else if (${n('table')} || ${n('bench')}) {
		bool top = ${n('table')};
		float luck = fract(dot(floor(tintSeed * 8191.0), 0.6180339));
		float lying = smoothstep(0.7, 0.95, n.y);
		float board = uv.x / (top ? 0.165 : 0.125);
		float own = hash2(vec2(floor(board), floor(luck * 977.0)));
		float close = 1.0 - smoothstep(0.002, 0.012, px);
		float grain = noise2(vec2(uv.x * 130.0, uv.y * 2.4 + luck * 31.0)) * 0.62 + noise2(vec2(uv.x * 340.0, uv.y * 6.0)) * 0.38;
		hue *= mix(vec3(0.92, 0.9, 0.88), vec3(1.07, 1.05, 1.02), own);
		hue *= 1.0 - 0.45 * lineAt(abs(fract(board) - 0.5) - 0.5, 0.012, 0.012 + wide.x * 7.0) * (1.0 - smoothstep(0.03, 0.09, px));
		hue *= 1.0 + 0.3 * close * (grain - 0.5);
		float used = noise2(p.xz * 0.9 + 11.0) * 0.45 + noise2(p.xz * 4.1) * 0.35 + noise2(p.xz * 13.0) * 0.2;
		// The lacquer is worn through: on benches where people sit, on tables along the edges.
		float mid = top ? smoothstep(0.24, 0.33, abs(uv.x - 0.33)) : 1.0 - smoothstep(0.03, 0.12, abs(uv.x - 0.125));
		float bare = lying * smoothstep(0.5, 0.68, mix(0.5, grain, close) * 0.4 + used * 0.55 + 0.14 * mid + (luck - 0.5) * 0.16);
		if (top) hue *= vec3(1.0, 0.86, 0.62);
		else {
			// Forty thousand breeches a day: the middle of a bench is rubbed to the bare yellow wood, its
			// edges are chipped.
			float sat = 1.0 - smoothstep(0.035, 0.105, abs(uv.x - 0.125) + 0.05 * (used - 0.5));
			float chips = smoothstep(0.6, 0.7, noise2(p.xz * 37.0 + luck * 9.0)) * smoothstep(0.1, 0.122, abs(uv.x - 0.125));
			hue *= vec3(0.98, 0.82, 0.55);
			bare = lying * clamp(bare * 0.6 + 0.8 * sat * smoothstep(0.28, 0.62, used + 0.25 * (grain - 0.5) + 0.12) + 0.7 * chips, 0.0, 1.0);
		}
		hue = mix(hue, top ? vec3(0.42, 0.24, 0.1) : vec3(0.5, 0.38, 0.2), bare * (top ? 0.45 : 0.85));
		// Scratches, in all directions, thin and pale.
		vec2 s1 = mat2(0.8, 0.6, -0.6, 0.8) * p.xz, s2 = mat2(0.3, -0.95, 0.95, 0.3) * p.xz;
		float scratch = step(0.76, noise2(s1 * vec2(2.0, 0.6))) * lineAt(fract(s1.x * 21.0) - 0.5, 0.02, 0.03 + px * 21.0)
			+ step(0.78, noise2(s2 * vec2(2.4, 0.5) + 5.0)) * lineAt(fract(s2.x * 17.0) - 0.5, 0.02, 0.03 + px * 17.0);
		// Short ones: a scratch never runs across a whole table.
		scratch *= smoothstep(0.55, 0.75, noise2(p.xz * 13.0 + luck * 7.0));
		hue = mix(hue, vec3(0.5, 0.33, 0.18), 0.3 * lying * min(scratch, 1.0) * (1.0 - smoothstep(0.0015, 0.004, px)));
		rough = mix(0.46, 0.75, bare); shiny = top ? 0.8 : 0.5;
		if (top) {
			float ring = lying * ringsOf(p.xz);
			float spilt = lying * smoothstep(0.62, 0.68, cloud2(p.xz * 2.7 + luck * 40.0) + 0.08 * uHallMerry);
			hue *= 1.0 - 0.17 * ring - 0.22 * spilt;
			rough = mix(rough, 0.16, max(ring * 0.3, spilt));
		}
		shade *= mix(0.5, 1.0, smoothstep(-0.4, 0.5, n.y));
		if (p.y < 0.7 || (p.y > 3.0 && p.y < 3.7)) shade *= 1.0 - 0.45 * hallMap(p).r * (1.0 - lying);
	} else if (${n('ceiling')} || ${n('canvas')}) {
		bool plain = ${n('canvas')};
		vec4 cloth = plain ? vec4(hue, 1.0) : printed(uv, px);
		float bay = uBand.w;
		float seam = lineAt(abs(fract(uv.y / 2.5) - 0.5) - 0.5, 0.006, max(wide.y * 0.7, 0.006)) * smoothstep(0.4, 0.08, wide.y);
		// Folds hang from where the cloth is nailed to the ribs.
		float at = abs(fract(uv.y / bay + 0.5) - 0.5) * 2.0;
		float folds = noise2(vec2(uv.x * 2.3, floor(uv.y / bay + 0.5))) - 0.5;
		folds *= smoothstep(0.55, 0.0, at) * (1.0 - smoothstep(0.1, 0.5, px));
		float thin = cloth.a * (0.9 + 0.13 * cloud2(uv * 0.35 + 5.0)) * (1.0 + 0.4 * folds) * (1.0 - 0.18 * seam);
		// Behind a hung sky the frame of the tent shows as a faint shadow.
		if (!plain && uPattern >= 2) {
			float rib = lineAt(at * bay * 0.5, 0.18, 0.35);
			float purlin = lineAt(fract(uv.x / 2.2) - 0.5, 0.03, 0.05);
			thin *= 1.0 - 0.3 * rib - 0.1 * purlin;
			// Where it is nailed up it lies double and in folds; in the middle of a bay it hangs thin.
			thin *= mix(0.62, 1.06, smoothstep(0.0, 0.62, at)) * (1.0 + 0.5 * folds);
		}
		vec3 through = cloth.rgb * thin * uHallDay * 0.8 * (0.86 + 0.14 * n.y * n.y);
		float lamp = hallMap(vec3(p.x, 1.0, p.z)).a;
		through += cloth.rgb * uWarm * uHallLamps * (0.11 + 0.3 * lamp * lamp) * (1.0 + 0.5 * folds);
		glow = through; hue = vec3(0.0); rough = 1.0; shiny = 0.0;
	} else if (${n('lozenge')} || ${n('linen')} || ${n('flag')}) {
		if (${n('lozenge')}) hue = mix(hue, vec3(0.8, 0.8, 0.78), lozenge(uv, vec2(0.16, 0.27)));
		if (${n('flag')}) hue = mix(hue, vec3(0.82, 0.81, 0.78), step(0.0, sin(uv.y * 6.28 / 0.9)));
		float weave = 1.0 - smoothstep(0.0008, 0.003, px);
		hue *= 0.92 + 0.1 * noise2(uv * 5.0) + 0.1 * weave * (sin(uv.x * 3000.0) * sin(uv.y * 3000.0));
		glow = hue * uCloth * uHallDay * 0.1;
		rough = 0.9; shiny = 0.15;
	} else if (${n('fir')} || ${n('hops')} || ${n('leaf')}) {
		bool cones = ${n('hops')};
		bool leaf = ${n('leaf')};
		if (leaf) {
			// One leaf or one cone on its card: three lobes, or an egg of scales.
			vec2 q = uv * 2.0 - 1.0;
			bool cone = hue.r > 0.2;
			float a = atan(q.x, q.y);
			float r = cone ? 0.62 - 0.2 * q.y * q.y : 0.55 + 0.3 * abs(cos(a * 1.5)) + 0.06 * sin(a * 17.0);
			if (length(cone ? q * vec2(1.25, 0.72) : q) > r) discard;
			if (cone) hue *= 0.7 + 0.5 * abs(sin(q.y * 9.0 + abs(q.x) * 5.0));
			else hue *= 0.75 + 0.4 * abs(q.x) + 0.3 * lineAt(q.x, 0.02, 0.05) - 0.25 * lineAt(abs(q.x) - abs(q.y) * 0.8, 0.02, 0.04);
			hue *= 0.7 + 0.6 * hash2(floor(p.xz * 23.0) + floor(p.y * 23.0));
			glow = hue * uCloth * uHallDay * 0.3;
		} else {
			vec3 bush = p * (cones ? 17.0 : 26.0);
			float lump = noise2(bush.xy + bush.z * 1.7) * 0.5 + noise2(bush.zy * 2.1 + bush.x) * 0.5;
			float fine_ = 1.0 - smoothstep(0.012, 0.07, px);
			float tip = noise2(bush.zx * 2.3 + bush.y * 1.9);
			hue = mix(hue, cones ? vec3(0.3, 0.34, 0.1) : hue * 1.7, 0.7 * smoothstep(0.5, 0.75, tip) * fine_);
			hue *= mix(0.85, 0.25 + 1.5 * lump * lump * 1.4, fine_ * 0.85 + 0.15);
			// The rim of a garland is ragged: little hollows are cut out of its skin.
			if (abs(dot(n, v)) < 0.42 && lump < 0.5 - 0.35 * abs(dot(n, v)) && px < 0.05) discard;
			glow = hue * uCloth * uHallDay * 0.12;
		}
		rough = 0.8; shiny = 0.25;
	} else if (${n('lamp')}) {
		// Milky glass: brightest where one looks straight at it.
		float face = abs(dot(n, v));
		glow = hue * uWarm * uHallLamps * (1.1 + 2.4 * face * face);
		hue *= 0.5; rough = 0.2; shiny = 0.6;
	} else if (${n('bulbs')}) {
		float flick = 0.94 + 0.06 * sin(uHallTime * 31.0 + tintSeed * 90.0 + p.x * 3.0);
		glow = hue * uWarm * (0.4 + 7.5 * uHallLamps) * grown * flick;
		hue *= 0.3; rough = 0.15; shiny = 0.5;
	} else if (${n('fire')}) {
		vec2 q = vec2(uv.x * 5.0, uv.y * 2.4 - uHallTime * 1.9);
		float f = cloud2(q + 0.5 * noise2(q * 1.7 + 4.0)) - 0.55 * uv.y;
		glow = mix(vec3(0.5, 0.05, 0.004), vec3(3.4, 1.35, 0.3), smoothstep(0.12, 0.5, f)) * smoothstep(-0.05, 0.3, f) * 1.5
			+ vec3(0.55, 0.12, 0.02);
		hue = vec3(0.02); shiny = 0.0;
	} else if (${n('steel')}) {
		hue *= 0.9 + 0.1 * noise2(vec2(uv.x * 90.0, uv.y * 3.0));
		rough = 0.24; shiny = 4.0; metal = 1.0;
	} else if (${n('brass')}) {
		hue *= 0.85 + 0.25 * noise2(uv * 9.0);
		rough = 0.18; shiny = 4.0; metal = 1.0;
	} else if (${n('mug')} || ${n('mugs')}) {
		// Beer behind thick glass with dimples: it gathers the light from behind and above.
		float foam = step(0.6, hue.b);
		float round_ = abs(dot(n, v));
		vec2 dimple = abs(fract(vec2(uv.x / 0.041, uv.y / 0.045)) - 0.5);
		float lens = smoothstep(0.5, 0.15, length(dimple)) * (1.0 - smoothstep(0.004, 0.02, px));
		vec3 behind = hallMirror(p, normalize(-v + 0.55 * n + vec3(0.0, 0.3, 0.0)), 0.35);
		glow = foam > 0.5 ? hue * 0.1 : vec3(0.92, 0.44, 0.05) * (0.12 + behind) * (0.45 + 0.7 * round_) * (0.8 + 0.5 * lens);
		hue *= foam > 0.5 ? 1.0 : 0.35;
		bump = (n - v * 0.3) * (lens - 0.5) * 0.25;
		rough = foam > 0.5 ? 0.8 : 0.05; shiny = foam > 0.5 ? 0.1 : 1.8;
	} else if (${n('sign')}) {
		vec4 word = texture2D(tSigns, uv);
		if (word.a < 0.5) discard;
		hue = word.rgb * word.rgb;
		glow = hue * paint.r * uWarm * uHallLamps * 0.6 + hue * paint.g * 1.4;
		rough = 0.4; shiny = 0.6;
	} else if (${n('pane')}) {
		vec2 q = abs(fract(uv / vec2(0.65, 0.75)) - 0.5);
		float bars = max(lineAt(q.x - 0.5, 0.04, wide.x * 2.0), lineAt(q.y - 0.5, 0.035, wide.y * 2.0));
		glow = vec3(0.86, 0.95, 1.06) * uHallDay * 1.9 * (1.0 - bars) * (0.75 + 0.35 * noise2(uv * 1.3 + p.z));
		hue = mix(vec3(0.015, 0.018, 0.025), vec3(0.45, 0.42, 0.36), bars);
		rough = mix(0.05, 0.6, bars); shiny = mix(1.5, 0.5, bars);
	} else if (${n('roast')} || ${n('meat')}) {
		float crisp = noise2(uv * 40.0) * 0.6 + noise2(uv * 95.0) * 0.4;
		hue = mix(vec3(0.42, 0.17, 0.035), vec3(0.16, 0.05, 0.012), smoothstep(0.35, 0.8, crisp));
		glow = vec3(0.9, 0.3, 0.05) * hue * 1.6 * max(-n.z, 0.0);
		rough = 0.18; shiny = 1.6;
	} else if (${n('ribbon')}) {
		hue *= 0.8 + 0.3 * abs(n.z);
		glow = hue * uCloth * uHallDay * 0.12;
		rough = 0.3; shiny = 0.8;
	} else if (${n('ornament')}) {
		vec2 cell = floor(uv / 1.2);
		vec2 q = fract(uv / 1.2) * 2.0 - 1.0;
		float r = length(q), a = atan(q.y, q.x);
		vec3 trim = dot(hue, vec3(1.0)) > 0.9 ? vec3(0.42, 0.05, 0.035) : vec3(0.75, 0.58, 0.26);
		float leaves = lineAt(r - 0.56 - 0.06 * sin(a * 18.0), 0.055, 0.03) * step(0.0, sin(a * 9.0) + 0.75);
		vec3 own = mix(hue, vec3(0.05, 0.16, 0.06), leaves);
		float petals = 0.2 + 0.07 * cos(a * 6.0);
		own = mix(own, trim, 1.0 - smoothstep(petals, petals + 0.03, r));
		vec2 k = abs(q);
		own = mix(own, trim, lineAt(length(k - vec2(0.88)) - 0.22, 0.035, 0.03));
		own = mix(own, trim * 0.8, lineAt(max(k.x, k.y) - 0.965, 0.016, 0.015));
		hue = mix(own, mix(hue, trim, 0.16), smoothstep(0.05, 0.25, px));
		rough = 0.45; shiny = 0.7;
	} else if (${n('skin')}) {
		hue *= 0.9 + 0.12 * noise2(uv * 6.0);
		rough = 0.5; shiny = 0.4;
	} else if (${n('paper')}) {
		// A menu: a heading, two columns of lines, prices at the right.
		float row = uv.y / 0.0105;
		float word = step(0.32, noise2(vec2(uv.x * 260.0, floor(row) * 7.0))) * step(0.35, fract(row)) * step(fract(row), 0.72);
		float in_ = step(0.02, uv.x) * step(uv.x, 0.19) * step(0.02, uv.y) * step(uv.y, 0.225);
		float ink = in_ * mix(word, 0.35, smoothstep(0.001, 0.004, px));
		hue = mix(hue, uPaintOwn * 0.5, ink * 0.75);
		hue = mix(hue, uPaintOwn, step(0.23, uv.y) * step(uv.y, 0.275) * step(0.04, uv.x) * step(uv.x, 0.17));
		rough = 0.7; shiny = 0.2;
	}
`;
