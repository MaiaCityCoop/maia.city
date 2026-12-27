// What a hand's skin looks like from a finger's breadth away, in millimetres: folds over the
// knuckles, creases where the fingers bend, the lines of the palm, sinews, veins and pores. It is
// drawn once into a picture; from then on it costs what every other picture costs.
import { HAND, jointsOf } from '../hand/measure';

const f = (v: number) => (Number.isInteger(v) ? `${v}.0` : `${Number(v.toFixed(4))}`);
const v2 = (x: number, y: number) => `vec2(${f(x)}, ${f(y)})`;
const list = (type: string, name: string, of: string[]) =>
	`const ${type} ${name}[${of.length}] = ${type}[](${of.join(', ')});`;

const JOINTS = HAND.map((h) => v2(jointsOf(h)[1]!, jointsOf(h)[2] ?? 99));

/** Lines through places of the palm or the back, x away from the thumb and y to the fingertips. */
type Line = readonly (readonly [number, number])[];
const PALM_LINES: Line[] = [
	// Under the fingers, across the middle, and around the ball of the thumb.
	[
		[44, 63],
		[31, 69],
		[14, 77],
		[1, 87],
		[-5, 95]
	],
	[
		[-37, 72],
		[-20, 69],
		[-2, 62],
		[14, 52],
		[27, 42]
	],
	[
		[-37, 74],
		[-24, 66],
		[-12, 53],
		[-5, 38],
		[-4, 21],
		[-8, 6]
	]
];
const VEINS: Line[] = [
	[
		[25, -40],
		[21, -5],
		[24, 25],
		[17, 50],
		[8, 66],
		[8, 84]
	],
	[
		[24, 25],
		[29, 48],
		[27, 70]
	],
	[
		[17, 50],
		[29, 48]
	],
	[
		[-16, -40],
		[-13, 0],
		[-9, 28],
		[-14, 52],
		[-13, 80]
	],
	[
		[-9, 28],
		[5, 44],
		[17, 50]
	]
];

/** The nearest distance to any of some lines, with the share of the way along that one. */
function near(name: string, lines: Line[]): string {
	const parts = lines.flatMap((line) =>
		line.slice(1).map(([x, y], i) => {
			const [a, b] = line[i]!;
			return `d = min(d, toLine(p, ${v2(a, b)}, ${v2(x, y)}));`;
		})
	);
	return `float ${name}(vec2 p) { float d = 99.0; ${parts.join('\n')} return d; }`;
}

const SINEWS = HAND.slice(1).map(
	(h, i) => `d = min(d, toLine(p, ${v2(-5 + i * 4.5, 0)}, ${v2(h.base[0], h.base[1] + 2)}));`
);

const NOISE = /* glsl */ `
float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
	vec2 i = floor(p), u = fract(p);
	u = u * u * (3.0 - 2.0 * u);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
		mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float cloudy(vec2 p) { return 0.6 * noise(p) + 0.28 * noise(p * 2.1 + 7.3) + 0.12 * noise(p * 4.3 + 1.9); }
/** The furrows between the small fields every skin is divided into: 1 in a furrow. */
float furrows(vec2 p) {
	vec2 i = floor(p), u = fract(p);
	float a = 9.0, b = 9.0;
	for (int y = -1; y <= 1; y++)
		for (int x = -1; x <= 1; x++) {
			vec2 o = vec2(x, y);
			vec2 r = o + 0.12 + 0.76 * vec2(hash(i + o), hash(i + o + 31.7)) - u;
			float d = dot(r, r);
			if (d < a) { b = a; a = d; } else b = min(b, d);
		}
	return 1.0 - smoothstep(0.0, 0.32, sqrt(b) - sqrt(a));
}
float toLine(vec2 p, vec2 a, vec2 b) {
	vec2 e = b - a;
	return length(p - a - e * clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0));
}
/** One fold: a groove with a soft roll beside it. */
float fold(float d, float wide) { d /= wide; return exp(-d * d) - 0.22 * exp(-d * d * 0.12); }
`;

const PLACES = /* glsl */ `
${list('vec2', 'JOINTS', JOINTS)}
${list(
	'float',
	'THICK',
	HAND.map((h) => f(h.thick))
)}
${near('palmLines', PALM_LINES)}
${near('veins', VEINS)}
float sinews(vec2 p) { float d = 99.0; ${SINEWS.join('\n')} return d; }
/** The folds over a joint seen from the back: arcs around its middle. */
float knuckle(vec2 at, float many, float seed) {
	float sum = 0.0;
	float wob = 1.1 * (noise(at * vec2(0.42, 0.25) + seed) - 0.5);
	for (float i = -many; i <= many; i++) {
		float mid = i * 1.75 + 0.5 * (hash(vec2(i, seed)) - 0.5);
		float bow = mid + sign(i + 0.01) * at.x * at.x * 0.03;
		float d = at.y - bow - wob;
		float strong = (1.0 - 0.1 * abs(i)) * (0.55 + 0.75 * hash(vec2(i + 9.0, seed)));
		float ends = exp(-pow(at.x / (6.6 - 0.5 * abs(i)), 4.0));
		sum += strong * ends * fold(d, 0.34);
	}
	return sum;
}
`;

/** Heights in millimetres over the shape; the deepest folds are half a millimetre. */
const HEIGHT = /* glsl */ `
struct Skin { float high; float crease; float vein; float back; };
Skin fingerSkin(vec4 s, float back) {
	int i = int(s.w + 0.5);
	float k = THICK[i];
	vec2 joint = JOINTS[i];
	float girth = length(s.xz) + 0.001;
	// Around the finger by the length of its skin, with the seam in the middle of the pad.
	float arc = atan(s.x, s.z) * 9.0 * k;
	vec2 at = vec2(arc, s.y);
	float seed = s.w * 13.7;
	float over = knuckle(vec2(arc / k, (s.y - joint.x) / k), i == 0 ? 2.0 : 3.0, seed);
	if (i > 0) over += 0.6 * knuckle(vec2(arc / k * 1.2, (s.y - joint.y) / k * 1.15), 1.0, seed + 5.0);
	float wob = 0.9 * (noise(vec2(s.x * 0.3, seed)) - 0.5) + 0.35 * (noise(vec2(s.x * 1.3, seed)) - 0.5);
	float y = s.y + wob + 0.012 * s.x * s.x;
	// Where a finger bends towards the palm lie two or three folds that part and meet again.
	float part = 1.1 * (noise(vec2(s.x * 0.24 + 4.0, seed)) - 0.35);
	float weak = 0.45 + 0.75 * noise(vec2(s.x * 0.5, seed + s.y * 0.6));
	float pads = fold(y - joint.x + 1.1 + part, 0.6) + (0.8 * fold(y - joint.x - 0.8 - part, 0.5) + 0.35 * fold(y - joint.x - 2.7, 0.4)) * weak;
	float root = i == 0 ? 0.0 : 20.5;
	pads += (0.85 * fold(y - root - part, 0.6) + 0.5 * fold(y - root + 2.2 + part, 0.5)) * weak;
	if (i > 0) pads += 0.9 * fold(y - joint.y + 0.4 * part, 0.5) + 0.35 * fold(y - joint.y - 1.8 - part, 0.4) * weak;
	pads *= smoothstep(-0.2, -0.75, s.z / girth) * 0.55 + 0.45;
	float fine = furrows(at * vec2(0.95, 1.25)) + 0.7 * furrows(at * vec2(2.1, 1.7) + 3.1);
	float lines = furrows(vec2(s.x * 0.5, s.y * 0.9) + seed);
	Skin o;
	o.back = back;
	o.crease = mix(min(pads, 1.3), min(over, 1.2) * 0.8, back);
	o.high = mix(-0.4 * pads - 0.05 * lines, -0.24 * over - 0.05 * fine, back);
	o.vein = 0.0;
	return o;
}
Skin palmSkin(vec3 p, float back) {
	vec2 at = p.xy;
	vec2 wob = vec2(noise(at * 0.16), noise(at * 0.16 + 9.7)) - 0.5;
	wob = wob * 3.4 + (vec2(noise(at * 0.9), noise(at * 0.9 + 4.1)) - 0.5) * 0.9;
	float main = fold(palmLines(at + wob), 0.55);
	float small = furrows((at + wob * 1.5) * vec2(0.11, 0.17)) * smoothstep(0.4, 0.75, noise(at * 0.13 + 3.0));
	float tiny = furrows((at + wob) * vec2(0.36, 0.5) + 8.0);
	float wrist = fold(at.y + 1.5 + wob.x * 0.5, 0.5) + 0.7 * fold(at.y + 6.0 + wob.x * 0.6, 0.45);
	float web = 0.0;
	Skin o;
	float vein = exp(-pow(veins(at + wob * 0.9) / 1.7, 2.0));
	float sinew = exp(-pow(sinews(at) / 2.3, 2.0)) * smoothstep(4.0, 26.0, at.y) * smoothstep(98.0, 78.0, at.y);
	// Over the first joints the skin is loose and lies in small waves.
	float loose = 0.0;
	${HAND.slice(1)
		.map(
			(h, i) =>
				`loose += exp(-dot(at - ${v2(h.base[0], h.base[1])}, at - ${v2(h.base[0], h.base[1])}) / 62.0);
		web += 0.5 * knuckle((at - ${v2(h.base[0], h.base[1])}) * 0.8, 2.0, ${f(i * 3.1 + 40)}) * 0.6;`
		)
		.join('\n')}
	float fine = furrows(at * vec2(0.85, 0.75) + wob * 0.4) + 0.7 * furrows(at * vec2(1.9, 1.6) + 5.0);
	o.back = back;
	o.crease = mix(min(0.9 * main * (0.65 + 0.5 * noise(at * 0.2)) + 0.1 * small + 0.6 * wrist * step(at.y, 6.0), 1.2), 0.45 * web, back);
	o.high = mix(-0.55 * main - 0.16 * small - 0.05 * tiny - 0.35 * wrist,
		0.5 * vein * uAge.x + 0.75 * sinew * uAge.x + 0.25 * loose - 0.13 * web - 0.055 * fine, back);
	o.vein = vein * back;
	return o;
}
/** Beside and behind a nail the skin stands up a little. */
float nailFold(vec4 s, out float under) {
	int i = int(s.w + 0.5);
	vec3 n = NAIL[i];
	float x = abs(s.x) / n.z;
	float along = (s.y - n.x) / (n.y - n.x);
	float side = (abs(s.x) - n.z);
	float back = n.x - s.y;
	float out1 = length(max(vec2(side, back), 0.0));
	float in1 = min(max(side, back), 0.0);
	float d = out1 + in1;
	float here = step(0.0, s.z) * smoothstep(1.02, 0.9, along);
	under = here * smoothstep(0.6, -0.4, d);
	return here * (0.55 * exp(-pow((d - 1.0) / 0.9, 2.0)) - 0.5 * smoothstep(0.5, -0.2, d));
}
`;

const MAIN = /* glsl */ `
/** A place of the hand in millimetres, and whether it is palm (0) or back (1). */
in vec4 vHand;
in vec4 vSpot;
layout(location = 0) out vec4 relief;
layout(location = 1) out vec4 tone;
/** Near its root a finger is still palm: 1 where both skins meet, 0 farther out. */
float rootOf(vec4 s) {
	if (s.w < -0.5) return 1.0;
	return s.w < 0.5 ? smoothstep(19.0, 8.0, s.y) : smoothstep(33.0, 25.5, s.y);
}
Skin skinAt(vec3 p, vec4 s, float back) {
	if (s.w > 9.5) {
		Skin o;
		// Fine ridges run along a nail; the rest of it is smooth.
		o.high = 0.018 * noise(vec2(s.x * 2.6 + s.w * 7.0, 0.5)) + 0.05 * noise(vec2(s.x * 0.5, s.y * 1.5));
		o.crease = 0.0; o.vein = 0.0; o.back = 1.0;
		return o;
	}
	if (s.w < -0.5) return palmSkin(p, back);
	Skin o = fingerSkin(s, back);
	float under;
	o.high += nailFold(s, under);
	float root = rootOf(s);
	if (root > 0.0) {
		Skin q = palmSkin(p, back);
		o.high = mix(o.high, q.high, root);
		o.crease = mix(o.crease, q.crease, root);
		o.vein = mix(o.vein, q.vein, root);
	}
	return o;
}
/** Blood, brown and roughness of the hand itself. */
vec3 palmTones(vec2 d, float back, float blotch) {
	float hot = 0.0;
	${HAND.slice(1)
		.map(
			(h) =>
				`hot += exp(-dot(d - ${v2(h.base[0], h.base[1])}, d - ${v2(h.base[0], h.base[1])}) / 60.0);`
		)
		.join('\n')}
	// The heels of the hand and the pads under the fingers carry more blood.
	float heels = exp(-dot(d - vec2(29, 34), d - vec2(29, 34)) / 420.0) + exp(-dot(d - vec2(5, 92), d - vec2(5, 92)) / 700.0);
	float red = mix(0.55 + 0.55 * blotch, 0.4 + 0.3 * blotch, back) + mix(0.16 * heels, 0.2 * min(hot, 1.0), back);
	// The palm's pale skin ends at the wrist; the inside of an arm is only a little paler.
	float pale = mix(0.45, 0.21, smoothstep(-13.0, 3.0, d.y));
	return vec3(red, mix(pale, 0.52, back), mix(0.5, 0.47, back));
}
vec3 fingerTones(vec4 s, float back, float blotch) {
	int i = int(s.w + 0.5);
	vec2 joint = JOINTS[i];
	float last = smoothstep(-2.0, 11.0, s.y - (i == 0 ? joint.x : joint.y));
	float mid = exp(-pow((s.y - joint.x) / 6.5, 2.0)) + (i > 0 ? 0.7 * exp(-pow((s.y - joint.y) / 4.5, 2.0)) : 0.0);
	float red = mix(0.52, 0.42, back) + 0.4 * blotch + 0.34 * last + 0.2 * mid * back;
	float under;
	nailFold(s, under);
	return vec3(red + 0.12 * under, mix(0.21, 0.51 + 0.14 * mid, back), mix(0.48, 0.5 - 0.06 * last, back));
}
void main() {
	vec3 dx = dFdx(vHand.xyz), dy = dFdy(vHand.xyz);
	vec4 sx = vec4(dFdx(vSpot.xyz), 0.0), sy = vec4(dFdy(vSpot.xyz), 0.0);
	Skin here = skinAt(vHand.xyz, vSpot, vHand.w);
	float a = skinAt(vHand.xyz + dx, vSpot + sx, vHand.w).high - here.high;
	float b = skinAt(vHand.xyz + dy, vSpot + sy, vHand.w).high - here.high;
	vec2 slope = clamp(vec2(a / max(length(dx), 1e-4), b / max(length(dy), 1e-4)) * uAge.y, -1.6, 1.6);
	vec3 normal = normalize(vec3(-slope, 1.0));
	relief = vec4(normal.xy * 0.5 + 0.5, 1.0 - 0.34 * clamp(here.crease, 0.0, 1.0), here.back);
	float red = 0.5, brown = 0.5, special = here.vein, rough = 0.5;
	vec2 at = vHand.xy + vHand.z * 0.7;
	float blotch = cloudy(at * 0.16) - 0.5;
	if (vSpot.w > 9.5) {
		// u runs from the fold to the free edge: a pale moon first, a white rim last.
		float u = vSpot.y;
		float x = vSpot.x / NAIL[int(vSpot.w - 9.5)].z;
		float moon = smoothstep(0.03, -0.03, u - 0.17 + 0.16 * x * x) * (vSpot.w < 10.5 ? 1.0 : vSpot.w > 13.5 ? 0.0 : 0.55);
		float rim = smoothstep(-0.014, 0.024, u - 0.925 + 0.05 * x * x);
		special = max(rim, 0.5 * moon);
		red = 0.62 + 0.1 * blotch + 0.12 * smoothstep(0.6, 0.86, u) * (1.0 - rim);
		rough = 0.27;
	} else {
		vec3 tones = palmTones(vHand.xy, here.back, blotch);
		float root = rootOf(vSpot);
		if (root < 1.0) tones = mix(fingerTones(vSpot, here.back, blotch), tones, root);
		red = tones.x;
		brown = tones.y;
		rough = tones.z;
	}
	// What lies deep keeps more blood and more colour.
	red += 0.2 * here.crease;
	brown += 0.16 * here.crease * here.back;
	// A few fine freckles on the back.
	float speck = hash(floor(at * 0.8)) > 0.93 ? smoothstep(0.42, 0.12, length(fract(at * 0.8) - 0.5)) : 0.0;
	brown += 0.12 * speck * here.back * uAge.z;
	rough += 0.1 * (noise(at * 2.2) - 0.5);
	tone = vec4(clamp(vec3(red, brown, special), 0.0, 1.0), rough);
}
`;

/** `nails`: where each nail begins and ends along its finger, and half its width. */
export const skinPaint = (nails: readonly { from: number; to: number; half: number }[]): string => `
precision highp float;
${NOISE}
${list(
	'vec3',
	'NAIL',
	nails.map((n) => `vec3(${f(n.from)}, ${f(n.to)}, ${f(n.half)})`)
)}
/** How far veins and sinews stand out, how deep all folds are, and how many freckles there are. */
uniform vec4 uAge;
${PLACES}
${HEIGHT}
${MAIN}
`;
