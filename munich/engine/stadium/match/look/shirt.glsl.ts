// The body in the shader: its bones come from a table written anew in every picture, one row a
// person. And what the shirts of this match show: stripes, numbers sewn on, sweat, grass stains.
import { BUILD } from '../../../people/build';
import { READ_LIBRARY } from '../../../people/library';
import { B } from '../../../people/motion/bones';
import { MARKS } from '../../../people/models/paint';
import { CHUNK_HEAD } from '../../../people/chunks';
import { BONE_COUNT } from '../body/rig';
import { KIT } from './kit';

/** Texels of a row: three a bone; place and heading; scale, seed, build, head; two of colours; kit. */
export const FIRST = BONE_COUNT * 3;
export const ROW = FIRST + 5;

export const HEAD = /* glsl */ `
${CHUNK_HEAD}
${READ_LIBRARY}
${BUILD}
uniform highp sampler2D uMatch;
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
varying vec4 vLock;
varying vec3 vLimb;
flat varying int vCode;
flat varying vec4 vKit;
vec4 cell(int id, int n) { return texelFetch(uMatch, ivec2(n, id), 0); }
mat4 boneNow(int id, int bone) {
	return transpose(mat4(cell(id, bone * 3), cell(id, bone * 3 + 1), cell(id, bone * 3 + 2),
		vec4(0.0, 0.0, 0.0, 1.0)));
}
vec3 dyeOf(int id, int paint) {
	if (paint == 8) return vec3(0.022);
	if (paint == 9) return vec3(0.42, 0.43, 0.45);
	if (paint == 10) return vec3(0.8);
	if (paint == 11) return vec3(0.05, 0.07, 0.1);
	if (paint == 12) paint = 2;
	if (paint == 13) return vec3(0.6, 0.57, 0.54);
	int c = int(cell(id, ${FIRST + 2} + paint / 4)[paint % 4]);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
vec3 facing(vec3 v, float heading) {
	float c = cos(heading), s = sin(heading);
	return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
`;

export const BODY = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	vec4 whereNow = cell(id, ${FIRST}), who = cell(id, ${FIRST + 1});
	int bones = int(b.y);
	int first = bones % 32, second = bones / 32;
	vec3 rest = a.xyz, way = unpackNormal(a.w);
	if (int(b.x) == 0 && first > 8 && first < 15) {
		// The leg in a stocking is drawn in, or a bent calf shows its skin through the wool.
		float in_ = 0.2 * smoothstep(0.435, 0.41, rest.y) * smoothstep(0.03, 0.06, rest.y);
		rest.xz = mix(rest.xz, vec2(sign(rest.x) * 0.09, 0.012), in_);
	}
	Build build = buildOf(who.z);
	if (first < 3 && first != 2) fitTrunk(build, rest, way);
	else if (first > 2 && first < 9) fitArm(build, rest);
	else if (first < 15 && first != 2) fitLeg(build, rest);
	vec4 kitNow = cell(id, ${FIRST + 4});
	if (first == 2 || second == 2) {
		// Whoever has run for an hour breathes through his mouth.
		float breath = clamp(kitNow.y * 0.1 + kitNow.z * 0.35, 0.0, 0.9) * (0.65 + 0.35 * sin(uTime * 5.0 + who.y * 60.0));
		ownFace(who.y, b.x, blinkOf(who.y, uTime), breath, rest, way);
		rest = mix(rest, NECK + (rest - NECK) * who.w, smoothstep(1.46, 1.53, rest.y));
	}
	mat4 m = boneNow(id, first);
	float bodyBend = 0.0;
	if (b.z > 0.004) {
		mat4 other = boneNow(id, second);
		bodyBend = (1.0 - dot(m[1].xyz, other[1].xyz)) * 4.0 * b.z * (1.0 - b.z);
		m = m * (1.0 - b.z) + other * b.z;
	}
	vec3 placed = (m * vec4(rest, 1.0)).xyz;
	vec3 turned = normalize(mat3(m) * way);
	// Loose cloth trails behind whoever runs and beats with the steps.
	int kind = int(b.x);
	float loose = kind == 2 ? smoothstep(1.3, 0.9, rest.y) : kind == 3 ? smoothstep(0.82, 0.54, rest.y) : 0.0;
	if (loose > 0.0 && first != ${B.head}) {
		float speed = kitNow.y;
		float beat = sin(uTime * 15.0 + rest.y * 13.0 + rest.x * 9.0 + who.y * 40.0);
		float back = smoothstep(-0.08, 0.1, rest.z);
		placed.z += loose * back * min(speed * 0.0042, 0.034) * (1.0 + 0.4 * beat);
		placed.x += loose * 0.0011 * speed * beat;
	}
	placeNow = whereNow.xyz + facing(placed * who.x, whereNow.w);
	normalNow = facing(turned, whereNow.w);
`;

export const PAINTED = /* glsl */ `
	vPaint = b.x;
	vTint = dyeOf(id, int(b.x));
	vRest = a.xyz;
	vShade = b.w;
	vSeed = who.y;
	vKit = kitNow;
	int code = int(fract(b.x) * ${MARKS}.0 + 0.5);
	vUnder = dyeOf(id, vPaint < 1.0 ? 1 : 0);
	// Gloves are a keeper's: painted below, not the city's winter ones.
	vCode = code;
	vLock = lockOf(vPaint, code);
	vLimb = vec3(first > 2 && first < 9 ? 1.0 : first > 8 && first < 15 ? 2.0 : 0.0, bodyBend, 1.0);
`;

/** Which bars of a seven-bar figure a digit has: top, upper right, lower right, foot, lower left,
 * upper left, middle. Sewn-on figures are blocks like these. */
const BARS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];

/** White's share of the home side's shirt. */
export const THIN = 0.16;

export const KIT_HEAD = /* glsl */ `
flat varying vec4 vKit;
float barOf(vec2 p, vec2 a, vec2 b) {
	vec2 d = b - a;
	float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
	return length(p - a - d * t);
}
/** Distance to a digit in a box of 1 by 1.7, in the units of the box. */
float digit(int n, vec2 p) {
	int bars[10] = int[10](${BARS.join(', ')});
	int set = bars[n];
	const float r = 0.82, h = 1.52, m = 0.85, l = 0.18, f = 0.18;
	float far = 9.0;
	if (n == 1) return min(barOf(p, vec2(0.56, f), vec2(0.56, h)), barOf(p, vec2(0.32, 1.3), vec2(0.56, h)));
	if (n == 7) return min(barOf(p, vec2(l, h), vec2(r, h)), barOf(p, vec2(r, h), vec2(0.42, f)));
	if ((set & 1) != 0) far = min(far, barOf(p, vec2(l + 0.08, h), vec2(r - 0.08, h)));
	if ((set & 2) != 0) far = min(far, barOf(p, vec2(r, h - 0.08), vec2(r, m + 0.05)));
	if ((set & 4) != 0) far = min(far, barOf(p, vec2(r, m - 0.05), vec2(r, f + 0.08)));
	if ((set & 8) != 0) far = min(far, barOf(p, vec2(l + 0.08, f), vec2(r - 0.08, f)));
	if ((set & 16) != 0) far = min(far, barOf(p, vec2(l, m - 0.05), vec2(l, f + 0.08)));
	if ((set & 32) != 0) far = min(far, barOf(p, vec2(l, h - 0.08), vec2(l, m + 0.05)));
	if ((set & 64) != 0) far = min(far, barOf(p, vec2(l + 0.05, m), vec2(r - 0.05, m)));
	return far;
}
/** A number round a middle, \`high\` metres tall: 1 where it is sewn on. */
float numbered(int n, vec2 at, float high, float px) {
	float unit_ = high / 1.7;
	vec2 p = at / unit_ + vec2(n > 9 ? 1.02 : 0.5, 0.85);
	int own = n;
	if (n > 9) {
		own = p.x > 1.02 ? n % 10 : n / 10;
		if (p.x > 1.02) p.x -= 1.04;
	}
	if (p.x < -0.1 || p.x > 1.12 || p.y < -0.1 || p.y > 1.85) return 0.0;
	float soft_ = max(px / unit_, 0.012);
	return 1.0 - smoothstep(0.135 - soft_, 0.135 + soft_, digit(own, p));
}
vec3 kitPaint(vec3 lit) {
	int kit = int(vKit.x) % 8, number = int(vKit.x) / 8;
	float px = max(length(fwidth(vRest)), 1e-5);
	bool top = vPaint > 1.9 && vPaint < 2.95, bottom = vPaint > 2.95 && vPaint < 3.95;
	bool sock = vPaint > 4.95 && vPaint < 5.95;
	bool arm = vLimb.x > 0.5 && vLimb.x < 1.5;
	vec3 r = vRest;
	// Folds and shade are in the light part of the cloth; new dyes keep them.
	vec3 fold = lit / max(vTint, vec3(0.02));
	vec3 dye = vTint;
	vec3 white = vec3(0.83, 0.84, 0.83);
	// Thin cloth over a moving body lies in long soft folds, deeper the further down it hangs.
	if (top || bottom) {
		vec2 q = vec2(r.x * 11.0 + r.y * 5.0, r.y * 6.0 - r.z * 8.0) + vSeed * 29.0;
		float long_ = 1.0 - abs(2.0 * cityNoise(q) - 1.0), small = 1.0 - abs(2.0 * cityNoise(q * 2.7 + 3.0) - 1.0);
		float loose = bottom ? 0.9 : arm ? 0.6 : smoothstep(1.42, 1.08, r.y);
		standsOut += (0.011 * long_ + 0.0035 * small) * loose * smoothstep(0.012, 0.002, px);
	}
	if (kit == ${KIT.home}) {
		if (top && arm) {
			// Sleeves in the colour of the shirt, with a white hem.
			dye = mix(vTint, white, smoothstep(1.222, 1.218, r.y));
		} else if (top) {
			// Thin white lines, a sixth of the cloth: nobody takes this shirt for a white one.
			const float apart = 0.062, thin = ${THIN};
			float s = abs(fract(r.x / apart + 0.5) - 0.5);
			float soft_ = max(px / apart, 0.02);
			// Once a line is finer than the picture it is its share of the whole.
			float stripe = mix(smoothstep(thin * 0.5 + soft_ * 0.5, thin * 0.5 - soft_ * 0.5, s), thin, smoothstep(0.3, 0.8, soft_));
			// The back is left plain behind the number.
			float panel = r.z > 0.0 ? smoothstep(0.128, 0.122, abs(r.x)) : 0.0;
			dye = mix(vTint, white, stripe * (1.0 - panel));
		} else if (bottom) dye = mix(white, vec3(0.2, 0.42, 0.72), smoothstep(0.012, 0.009, abs(r.z - 0.005)) * step(0.1, abs(r.x)));
		else if (sock) dye = mix(vTint, white, step(0.402, r.y) * step(r.y, 0.425) + step(0.365, r.y) * step(r.y, 0.388));
	} else if (kit == ${KIT.guest}) {
		if (top) {
			float line = smoothstep(0.011, 0.008, abs(r.z - 0.012)) * step(arm ? 9.0 : 0.13, abs(r.x));
			dye = mix(vTint, white, max(line, arm ? smoothstep(1.222, 1.218, r.y) : 0.0));
		} else if (bottom) dye = mix(vTint, white, smoothstep(0.012, 0.009, abs(r.z - 0.005)) * step(0.1, abs(r.x)));
		else if (sock) dye = mix(vTint, white, step(0.4, r.y) * step(r.y, 0.42));
	} else if (kit == ${KIT.track}) {
		if (top && !arm) dye = mix(vTint, white, smoothstep(0.012, 0.008, abs(r.y - 1.31)));
		if (top && arm) dye = mix(vTint, white, smoothstep(0.012, 0.008, abs(r.z - 0.01)) * step(0.19, abs(r.x)) * step(r.y, 1.36));
	} else if (kit == ${KIT.referee} && top && !arm && r.z < 0.0) {
		dye = mix(vTint, vec3(0.5), smoothstep(0.004, 0.002, abs(max(abs(abs(r.x) - 0.09) - 0.035, abs(r.y - 1.3) - 0.03))));
	}
	if (number > 0) {
		vec3 ink = kit == ${KIT.keeper} ? (dot(vTint, vec3(0.33)) > 0.25 ? vec3(0.03) : white) : white;
		if (top && !arm && r.z > 0.0) {
			float n = numbered(number, vec2(r.x, r.y - 1.235), 0.25, px);
			float rim = numbered(number, vec2(r.x, r.y - 1.235) * 0.955, 0.25, px + 0.004);
			dye = mix(mix(dye, vTint * 0.35, rim * 0.6 * step(float(kit), 1.5)), ink, n);
		} else if (top && !arm) {
			vec2 at = vec2(-r.x, r.y - 1.3);
			dye = mix(dye, kit == ${KIT.home} ? vec3(0.05, 0.14, 0.32) : ink, numbered(number, at, 0.095, px));
		} else if (bottom && r.z < 0.0 && r.x < 0.0) {
			vec2 at = vec2(-(r.x + 0.095), r.y - 0.62);
			dye = mix(dye, kit == ${KIT.home} ? vec3(0.1, 0.26, 0.5) : ink, numbered(number, at, 0.085, px));
		}
	}
	vec3 out_ = top || bottom || sock ? fold * dye : lit;
	float sweat = vKit.z, dirt = vKit.w;
	if (top && sweat > 0.0) {
		// Wet first between the shoulder blades, under the arms and on the breastbone.
		float back = exp(-dot(vec2(r.x / 0.1, (r.y - 1.28) / 0.15), vec2(r.x / 0.1, (r.y - 1.28) / 0.15)));
		float pit = arm ? 0.0 : smoothstep(0.1, 0.0, length(vec2(abs(r.x) - 0.17, r.y - 1.31)));
		float wet = smoothstep(0.75, 0.35, cityNoise(r.xy * 17.0 + vSeed * 9.0) + 0.7 - sweat * (0.35 + 0.8 * max(back, pit)));
		out_ *= 1.0 - 0.3 * wet;
	}
	if ((bottom || sock || top) && dirt > 0.0) {
		// Hips, knees and seat take the grass first.
		float low = bottom ? 0.55 + 0.45 * smoothstep(0.08, 0.16, abs(r.x)) : sock ? 0.5 + 0.5 * smoothstep(0.34, 0.42, r.y)
			: 0.3 + 0.4 * smoothstep(1.1, 0.95, r.y);
		float big = cityNoise(vec2(r.x * 9.0 + r.z * 7.0, r.y * 6.0) + vSeed * 31.0);
		float fine = cityNoise(vec2(r.x * 30.0 + r.z * 60.0, r.y * 17.0) + 7.0);
		float smear = smoothstep(1.0 - 0.62 * dirt * low, 1.12 - 0.4 * dirt * low, big * 0.78 + fine * 0.3);
		vec3 stain = mix(vec3(0.13, 0.17, 0.05), vec3(0.17, 0.12, 0.075), cityNoise(r.xy * 5.0 + vSeed * 9.0));
		out_ = mix(out_, stain, 0.62 * smear);
	}
	if (kit == ${KIT.keeper} && vPaint < 0.9 && arm && r.y < 0.925) {
		// Big white gloves with a dark back.
		out_ = mix(vec3(0.75), vec3(0.06, 0.1, 0.16), step(0.0, abs(r.x) - 0.197)) * (0.8 + 0.3 * cityNoise(r.xy * 40.0));
		fleshy = 0.0;
		gloss = 0.8;
	}
	return out_;
}
`;
export const KIT_COLOUR = 'diffuseColor.rgb = kitPaint(diffuseColor.rgb);\n';
