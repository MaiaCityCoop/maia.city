// What the stuffs of clay.ts look like, point by point: painted boards, canvas with its seams,
// awnings, bulbs in rows, signs, garlands. `clay` is the shape's own uv in metres.
import { STUFF } from './clay';

const n = (name: keyof typeof STUFF) => `stuff == ${STUFF[name]}`;

export const HEAD = /* glsl */ `
varying vec2 vClay;
varying vec4 vPaint;
uniform sampler2D uSigns;
uniform float uParty;
uniform vec3 uInner[2];
float clayGlow;
vec3 clayLight;
float clayMetal;
float clayRough;
float lineOf(float d, float wide, float soft) { return 1.0 - smoothstep(wide, wide + soft, abs(d)); }
vec3 bulbHue(float luck, vec3 paint) {
	return max(paint.r, max(paint.g, paint.b)) > 0.02 ? paint
		: luck < 0.25 ? vec3(1.0, 0.12, 0.05) : luck < 0.5 ? vec3(1.0, 0.6, 0.12)
		: luck < 0.75 ? vec3(0.1, 0.55, 1.0) : vec3(0.15, 0.9, 0.25);
}
/** Goods on a shelf or hung up: a cell each, the kind in the paint's green. */
vec3 goodsOf(vec2 at, vec3 paint, float px) {
	float kind = floor(paint.g * 3.99);
	vec2 size = kind < 0.5 ? vec2(0.2, 0.24) : kind < 1.5 ? vec2(0.11, 0.3) : kind < 2.5 ? vec2(0.3, 0.32) : vec2(0.16, 0.2);
	vec2 cell = floor(at / size);
	vec2 p = (fract(at / size) - 0.5) * 2.0;
	float luck = cityHash(cell + 3.0), other = cityHash(cell + 17.0);
	vec3 hue;
	float in_;
	if (kind < 0.5) {
		// Gingerbread hearts: dark dough, a rim of icing, a scribble of sugar in the middle.
		vec2 q = vec2(abs(p.x) * 0.98, p.y * 0.95 + 0.1 - 0.34 * sqrt(abs(p.x)));
		float d = length(q) - 0.66;
		in_ = 1.0 - smoothstep(-0.02, 0.05, d);
		vec3 icing = luck < 0.35 ? vec3(0.78, 0.76, 0.72) : luck < 0.6 ? vec3(0.62, 0.05, 0.09) : luck < 0.8 ? vec3(0.7, 0.32, 0.42) : vec3(0.1, 0.3, 0.55);
		hue = mix(vec3(0.16, 0.07, 0.03), icing, lineOf(d + 0.13, 0.05, 0.05));
		hue = mix(hue, icing, lineOf(q.y + 0.12 + 0.1 * sin(p.x * 17.0 + luck * 9.0), 0.04, 0.05) * step(abs(p.x), 0.42));
	} else if (kind < 1.5) {
		in_ = step(abs(p.x), 0.55 - 0.32 * smoothstep(0.25, 0.6, p.y)) * step(-0.95, p.y) * step(p.y, 0.86);
		hue = luck < 0.4 ? vec3(0.03, 0.08, 0.03) : luck < 0.7 ? vec3(0.3, 0.12, 0.02) : vec3(0.35, 0.33, 0.28);
		hue = mix(hue, vec3(0.6, 0.56, 0.45), step(abs(p.y + 0.25), 0.25));
	} else if (kind < 2.5) {
		// Soft animals.
		float d = min(length(p - vec2(0.0, -0.25)) - 0.52, length(p - vec2(0.0, 0.36)) - 0.4);
		d = min(d, length(vec2(abs(p.x) - 0.3, p.y - 0.68)) - 0.17);
		in_ = 1.0 - smoothstep(0.0, 0.06, d);
		hue = luck < 0.3 ? vec3(0.32, 0.16, 0.07) : luck < 0.5 ? vec3(0.6, 0.5, 0.38) : luck < 0.65 ? vec3(0.65, 0.2, 0.3) : luck < 0.8 ? vec3(0.08, 0.25, 0.5) : vec3(0.7, 0.55, 0.08);
		hue *= 0.7 + 0.5 * smoothstep(0.7, -0.4, d);
	} else {
		// Paper cones of roasted almonds and heaps of nuts.
		in_ = step(abs(p.x), 0.25 + 0.55 * smoothstep(-0.9, 0.5, p.y)) * step(p.y, 0.8);
		hue = p.y > 0.3 ? vec3(0.23, 0.09, 0.03) * (0.6 + 0.8 * cityNoise(at * 60.0)) : luck < 0.5 ? vec3(0.55, 0.06, 0.05) : vec3(0.75, 0.72, 0.62);
	}
	vec3 behind = vec3(paint.r) * 0.35;
	vec3 seen = mix(behind, hue * (0.75 + 0.5 * other), in_);
	vec3 even = vec3(0.24, 0.13, 0.08);
	return mix(seen, even, smoothstep(0.08, 0.3, px));
}
/** A stream over boards: across from the middle and along, in metres; colour, and how much is foam.
 * What drifts does so in two layers that take turns, so no number ever grows with the clock. */
vec4 streamOf(vec2 at, float white, float pace, float px) {
	float wall = 0.92 - abs(at.x), foam = 0.0, light = 0.0;
	for (int k = 0; k < 2; k++) {
		float turn = fract(uTime / 2.4 + 0.5 * float(k));
		vec2 q = vec2(at.x, at.y - pace * 2.4 * turn + 17.0 * float(k));
		float much = 1.0 - abs(2.0 * turn - 1.0);
		float thick = cityNoise(q * vec2(3.1, 1.3)) * 0.45 + cityNoise(q * vec2(9.0, 4.5) + 3.0) * 0.35 + cityNoise(q * vec2(27.0, 17.0)) * 0.2;
		foam += much * thick;
		light += much * (cityNoise(q * vec2(6.0, 2.2) + 9.0) - 0.5);
	}
	// It is torn white along the boards that hold it, and all over where it falls.
	float edge = 0.36 + 0.4 * smoothstep(0.0, 0.3, wall) - 0.75 * white;
	// Foam is bubbles: thin where it begins, a net with holes further in, thick only in its middle.
	float thick_ = clamp((foam - edge) / 0.3, 0.0, 1.0);
	vec2 drift = vec2(at.x, at.y - pace * uTime);
	float net = abs(cityNoise(drift * vec2(15.0, 10.0)) - 0.5) * 2.0;
	float fizz = cityNoise(drift * vec2(48.0, 36.0));
	float froth = smoothstep(0.0, 0.5, thick_ - 0.42 * net * (1.0 - thick_)) * (0.45 + 0.35 * thick_ + 0.2 * fizz);
	froth = mix(froth, clamp(0.95 * (0.62 - edge), 0.03, 0.85), smoothstep(0.08, 0.4, px));
	float board = lineOf(abs(fract(at.x / 0.23) - 0.5) - 0.5, 0.03, 0.05);
	vec3 bed = vec3(0.115, 0.1, 0.05) * (1.0 - 0.5 * board) * (0.8 + 0.4 * cityNoise(vec2(at.x * 21.0, at.y * 1.6)));
	vec3 deep = vec3(0.05, 0.115, 0.075) * (1.0 + 0.9 * light);
	vec3 hue = mix(bed, deep, 0.66);
	return vec4(mix(hue, vec3(0.6, 0.66, 0.63) * (0.82 + 0.2 * fizz), froth), froth);
}
/** Painted ornament: a wreath of leaves round a flower in every panel, scrolls between them. */
vec3 ornamentOf(vec2 at, vec3 ground, vec3 trim, float px) {
	vec2 cell = floor(at / 1.3);
	vec2 p = fract(at / 1.3) * 2.0 - 1.0;
	float r = length(p), a = atan(p.y, p.x);
	float petals = 0.2 + 0.07 * cos(a * 6.0);
	vec3 hue = ground;
	float leaves = lineOf(r - 0.56 - 0.06 * sin(a * 18.0), 0.055, 0.03) * step(0.0, sin(a * 9.0) + 0.75);
	hue = mix(hue, vec3(0.05, 0.16, 0.06), leaves);
	hue = mix(hue, trim, 1.0 - smoothstep(petals, petals + 0.03, r));
	hue = mix(hue, vec3(0.75, 0.5, 0.08), 1.0 - smoothstep(0.08, 0.1, r));
	vec2 q = abs(p);
	float scroll = lineOf(length(q - vec2(0.88)) - 0.22, 0.035, 0.03);
	hue = mix(hue, trim, scroll);
	hue = mix(hue, trim * 0.8, lineOf(max(q.x, q.y) - 0.965, 0.016, 0.015));
	return mix(hue, mix(ground, trim, 0.16), smoothstep(0.05, 0.25, px));
}
`;

/** Runs after the instance's own colour is in diffuseColor. */
export const COLOUR = /* glsl */ `
	int stuff = int(vPaint.a * 255.0 + 0.5);
	bool dyed = stuff >= 64;
	if (dyed) stuff -= 64;
	vec3 dye = dyed ? diffuseColor.rgb : vec3(1.0);
	vec3 paint = vPaint.rgb * vPaint.rgb;
	vec2 clay = vClay;
	vec2 clayWide = fwidth(clay);
	float px = max(clayWide.x, clayWide.y);
	float broad = cityNoise(vCity.xz * 0.7 + vCity.y * 0.9);
	float grit = cityNoise(clay * 7.0 + vCity.xz * 0.3);
	clayGlow = 0.0;
	clayLight = vec3(0.0);
	clayMetal = 0.0;
	clayRough = 0.62;
	vec3 hue = paint * dye;
	float lit = uFairOn;
	if (${n('paint')}) {
		hue *= 0.88 + 0.16 * broad + 0.08 * grit;
	} else if (${n('planks')}) {
		float board = clay.x / 0.145;
		float own = cityHash(vec2(floor(board), floor(vCity.y * 0.2)));
		float gap = lineOf(abs(fract(board) - 0.5) - 0.5, 0.03, max(clayWide.x * 9.0, 0.02));
		hue *= (0.86 + 0.24 * own) * (1.0 - 0.6 * gap * (1.0 - smoothstep(0.05, 0.14, px)));
		hue *= 0.86 + 0.26 * cityNoise(vec2(clay.x * 50.0, clay.y * 1.7)) * (1.0 - smoothstep(0.01, 0.05, px)) + 0.05 * broad;
	} else if (${n('canvas')}) {
		float seam = lineOf(abs(fract(clay.x / 2.5) - 0.5) - 0.5, 0.008, max(clayWide.x * 0.8, 0.006)) * smoothstep(0.35, 0.06, clayWide.x);
		hue *= 0.95 + 0.05 * broad;
		// No two sheets between the ribs have hung in the sun for the same number of years.
		hue *= 0.9 + 0.12 * cityHash(vec2(floor(clay.x / 5.0), floor(clay.y / 40.0)));
		// Rain has washed grey down from the ridge; a wall is dirty at its foot instead.
		float lying = smoothstep(0.35, 0.8, abs(normalize(vUpward).y));
		float runs = cityNoise(vec2(clay.x * 2.1, clay.y * 0.11)) * 0.6 + cityNoise(vec2(clay.x * 6.3, clay.y * 0.3)) * 0.4;
		hue *= 1.0 - vec3(0.24, 0.22, 0.19) * lying * smoothstep(0.4, 0.75, runs) * (1.0 - smoothstep(0.7, 2.4, px));
		hue *= 1.0 - 0.12 * seam;
		clayRough = 0.72;
		// By night the hall inside shines through, brighter low down where the lamps hang.
		clayLight = hue * vec3(1.0, 0.66, 0.34) * lit * (0.42 + 0.5 * cityNoise(clay * 0.22 + 3.0)) * (1.0 - 0.25 * seam);
	} else if (${n('stripes')}) {
		float wave = abs(fract(clay.x / 0.62) - 0.5) - 0.25;
		float white = smoothstep(-1.0, 1.0, wave * 0.62 / max(clayWide.x, 0.001) * 2.0);
		hue = mix(hue, vec3(0.78, 0.75, 0.68), white) * (0.86 + 0.2 * broad);
		clayRough = 0.8;
		clayLight = hue * vec3(1.0, 0.72, 0.42) * lit * 0.32;
	} else if (${n('window')}) {
		vec2 q = abs(fract(clay / vec2(0.6, 0.7)) - 0.5);
		float bars = max(lineOf(q.x - 0.5, 0.035, clayWide.x * 2.0), lineOf(q.y - 0.5, 0.03, clayWide.y * 2.0));
		hue = mix(vec3(0.03, 0.032, 0.035), vec3(0.6, 0.57, 0.5), bars);
		clayRough = mix(0.08, 0.6, bars);
		clayLight = paint * vec3(1.0, 0.62, 0.3) * (1.0 - bars) * (0.08 + 2.6 * lit) * (0.6 + 0.6 * broad);
	} else if (${n('sign')}) {
		vec4 word = texture2D(uSigns, clay);
		vec3 gold = word.g > 0.5 * word.r ? vec3(0.8, 0.52, 0.12) : vec3(0.82, 0.78, 0.66);
		hue = mix(hue * (0.9 + 0.15 * broad), gold, word.r);
		clayRough = 0.45;
		clayLight = hue * vec3(1.0, 0.82, 0.6) * lit * 0.85;
	} else if (${n('green')}) {
		float leaf = cityNoise(clay * 23.0 + vCity.y * 5.0), deep = cityNoise(clay * 61.0 + 5.0);
		hue *= 0.8 + 1.6 * mix(0.5, leaf * 0.6 + deep * 0.6, 1.0 - smoothstep(0.02, 0.1, px));
		clayRough = 0.75;
	} else if (${n('flowers')}) {
		// Blossoms are balls in space, cut by whatever shape the bush has, so nothing is drawn long.
		vec3 bush = vCity * 25.0;
		vec3 cell = floor(bush);
		float luck = cityHash(cell.xz + cell.y * 7.3 + 11.0);
		vec3 off = fract(bush) - 0.5;
		float bloom = step(0.27, luck) * (1.0 - smoothstep(0.34, 0.44, length(off)));
		float frill = 0.72 + 0.5 * cityNoise(vec2(atan(off.x, off.z) * 2.6 + luck * 9.0, off.y * 9.0));
		vec3 blade = floor(bush * 1.7 + 0.35 * sin(bush.yzx * 3.1));
		vec3 leaf = vec3(0.055, 0.135, 0.035) * (0.3 + 1.3 * cityHash(blade.xz + blade.y * 5.7));
		hue = mix(mix(leaf, hue * (0.55 + 0.6 * luck) * frill, bloom), mix(leaf, hue, 0.42), smoothstep(0.03, 0.09, px));
		clayRough = 0.75;
	} else if (${n('metal')}) {
		hue *= 0.88 + 0.16 * grit;
		clayRough = 0.38;
		clayMetal = 0.25;
	} else if (${n('bulbs')}) {
		// A strip with a lamp every 22 centimetres; they run after each other when it is dark.
		float at = clay.x / 0.22;
		float luck = cityHash(vec2(floor(at), 5.0));
		vec2 off = vec2(fract(at) - 0.5, clay.y / 0.22 - 0.5);
		float soft = max(clayWide.x / 0.22, 0.05);
		float disc = 1.0 - smoothstep(0.3 - soft * 0.5, 0.3 + soft, length(off));
		vec3 lamp = bulbHue(luck, paint);
		float run = 0.45 + 0.55 * smoothstep(-0.2, 0.5, sin(uTime * 5.0 - floor(at) * 1.05));
		float far = smoothstep(0.5, 2.0, soft);
		disc = mix(disc, 0.3, far);
		hue = mix(vec3(0.09, 0.07, 0.06), mix(vec3(0.75), lamp, 0.45), disc);
		clayRough = 0.3;
		clayLight = lamp * disc * mix(run, 0.72, far) * (0.25 * uParty + 7.0 * lit);
	} else if (${n('lozenge')}) {
		vec2 q = vec2(clay.x / 0.3, clay.y / 0.5);
		vec2 across = vec2(q.x + q.y, q.x - q.y);
		vec2 soft = max(fwidth(across), vec2(0.002));
		vec2 wave = clamp((abs(fract(across * 0.5) - 0.5) - 0.25) / soft * 2.0, -1.0, 1.0);
		hue = mix(vec3(0.03, 0.22, 0.58), vec3(0.8, 0.81, 0.82), 0.5 + 0.5 * wave.x * wave.y);
		clayRough = 0.8;
	} else if (${n('ornament')}) {
		vec3 trim = paint.r + paint.g + paint.b > 0.9 ? vec3(0.42, 0.05, 0.035) : vec3(0.75, 0.6, 0.3);
		hue = ornamentOf(clay, hue, trim, px) * (0.88 + 0.16 * broad);
		clayRough = 0.55;
	} else if (${n('wood')}) {
		float close = 1.0 - smoothstep(0.004, 0.03, px);
		hue *= 0.78 + 0.3 * broad + 0.3 * close * (cityNoise(vec2(clay.x * 90.0, clay.y * 3.0)) - 0.5);
		clayRough = 0.7;
	} else if (${n('goods')}) {
		hue = goodsOf(clay, paint, px);
		clayLight = hue * vec3(1.0, 0.85, 0.65) * (0.22 * uParty + 1.5 * lit);
	} else if (${n('stone')}) {
		float runs = cityNoise(vec2(dot(vCity.xz, vec2(1.0)) * 2.2, vCity.y * 0.3));
		float course = lineOf(abs(fract(vCity.y / 0.62) - 0.5) - 0.5, 0.012, max(clayWide.y * 1.2, 0.01));
		hue *= 0.8 + 0.2 * broad + 0.12 * grit - 0.2 * smoothstep(0.5, 0.85, runs) * step(abs(normalize(vUpward).y), 0.6);
		hue *= 1.0 - 0.18 * course * step(abs(normalize(vUpward).y), 0.5);
		clayRough = 0.85;
	} else if (${n('water')}) {
		vec4 runs = streamOf(clay, paint.r, 0.6 + 6.0 * paint.g, px);
		hue = runs.rgb;
		clayRough = mix(0.07, 0.75, runs.a);
	} else if (${n('spray')}) {
		// Torn into drops towards its upper edge; clay.y goes from the foot, 0, to there, 1.
		float torn = cityNoise(clay * vec2(9.0, 7.0) - vec2(0.0, fract(uTime * 0.5) * 14.0)) * 0.6 + cityNoise(clay * vec2(31.0, 23.0)) * 0.4;
		if (torn < 0.22 + 0.5 * clay.y) discard;
		hue = vec3(0.74, 0.8, 0.8);
		clayRough = 0.9;
	} else if (${n('glow')}) {
		clayLight = hue * (0.35 * uParty + 3.2 * lit);
	} else if (${n('bronze')}) {
		// Dark brown metal, pale green where rain runs, bare where it is rubbed.
		float runs = cityNoise(vec2(dot(vCity.xz, vec2(1.3, 0.9)) * 2.6, vCity.y * 0.35));
		float up = smoothstep(-0.2, 0.9, normalize(vUpward).y);
		hue = mix(vec3(0.085, 0.07, 0.05), vec3(0.17, 0.26, 0.21), clamp(0.2 + 0.6 * runs * up + 0.35 * up * grit, 0.0, 0.85));
		clayRough = 0.46;
		clayMetal = 0.35;
	} else if (${n('indoors')}) {
		for (int k = 0; k < 2; k++) if (uInner[k].z > 0.5 && distance(vCity.xz, uInner[k].xy) < 13.0) discard;
		// The hall seen through an open door: rows of lamps that shrink into the depth, a haze of warm
		// light between them, and below it the many colours of people on benches.
		float lamps = 0.0;
		for (int k = 0; k < 4; k++) {
			float apart = 1.15 - 0.22 * float(k), high = 3.75 - 0.42 * float(k);
			vec2 off = vec2((fract(clay.x / apart + 0.37 * float(k)) - 0.5) * apart, clay.y - high);
			lamps += (1.0 - 0.18 * float(k)) * smoothstep(0.1 - 0.015 * float(k) + px, 0.03, length(off));
		}
		vec2 seat = vec2(clay.x * 5.0, clay.y * 6.5);
		float luck = cityHash(floor(seat));
		vec3 guests = luck < 0.3 ? vec3(0.5, 0.1, 0.07) : luck < 0.55 ? vec3(0.6, 0.55, 0.45) : luck < 0.75 ? vec3(0.1, 0.17, 0.3) : vec3(0.35, 0.22, 0.12);
		guests *= 1.0 - smoothstep(0.25, 0.5, length(fract(seat) - 0.5));
		float below = smoothstep(1.75, 1.45, clay.y + 0.25 * cityNoise(vec2(clay.x * 3.0, 2.0)));
		hue = mix(vec3(0.16, 0.1, 0.05), guests, below) * 0.5;
		float day = 0.16 * uParty + 1.5 * lit;
		clayLight = vec3(1.0, 0.62, 0.28) * (0.22 + 3.0 * lamps) * day + hue * vec3(1.0, 0.75, 0.5) * day * 1.6;
	} else {
		hue *= 0.7 + 0.6 * grit;
		clayRough = 0.9;
	}
	// Dirt creeps up from the ground on whatever stands on it.
	diffuseColor.rgb = hue;
`;

export const ROUGH = 'roughnessFactor = clayRough;';
export const GLOW = 'totalEmissiveRadiance += clayLight;';
