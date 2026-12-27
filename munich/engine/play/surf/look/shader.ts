// How skin, neoprene, hair, cloth and boards look. Everything is painted from where a point lies in
// the standing body, so cuffs, seams and lips stay sharp however near one comes. Colours and
// habits of a person stand in their row of the table.
import { B, COUNT, FLOATS } from '../body/skeleton';
import { PAINT } from '../body/paint';

/** Texels of a row: the bones, then colours and habits. */
export const AT = (COUNT * FLOATS) / 4;
export const WIDTH = 64;
export const ROW = {
	...{ skin: AT, hair: AT + 1, suit: AT + 2, panel: AT + 3, top: AT + 4, bottom: AT + 5 },
	...{ cap: AT + 6, board: AT + 7, mark: AT + 8, state: AT + 9 }
} as const;

export const HEAD = /* glsl */ `
in vec4 aPlace, aNormal, aBones, aShares, aRest;
uniform highp sampler2D uPeople;
out vec3 vRest;
out vec2 vMark;
out float vShade;
flat out ivec3 vWho;
vec4 person(int at) { return texelFetch(uPeople, ivec2(at, int(aPlace.w)), 0); }
mat3x4 boneOf(float bone) {
	int o = int(bone) * 3;
	return mat3x4(person(o), person(o + 1), person(o + 2));
}
`;
export const BODY = /* glsl */ `
	vec3 at = aPlace.xyz * 1e-4;
	mat3x4 held = boneOf(aBones.x) * (aShares.x / 255.0);
	if (aShares.y > 0.0) held += boneOf(aBones.y) * (aShares.y / 255.0);
	if (aShares.z > 0.0) held += boneOf(aBones.z) * (aShares.z / 255.0);
	placeNow = vec4(at, 1.0) * held;
	normalNow = normalize(vec4(aNormal.xyz, 0.0) * held);
`;
export const PASS = /* glsl */ `
	vRest = aRest.xyz * 1e-4;
	vMark = vec2(aRest.w * 0.01, aBones.w / 255.0);
	vShade = aNormal.w;
	vWho = ivec3(int(aPlace.w), int(aShares.w), int(aBones.x));
`;

const is = (name: keyof typeof PAINT) => `vWho.y == ${PAINT[name]}`;

export const SKIN = /* glsl */ `
uniform highp sampler2D uPeople;
in vec3 vRest;
in vec2 vMark;
in float vShade;
flat in ivec3 vWho;
vec4 habit(int at) { return texelFetch(uPeople, ivec2(at, vWho.x), 0); }
float spot(vec2 p, vec2 at, vec2 size) {
	vec2 d = (p - at) / size;
	return 1.0 - smoothstep(0.75, 1.15, dot(d, d));
}
/** A line keeps its share of a pixel when it is thinner than one, or it would break into dashes. */
float line(float d, float wide) {
	float w = max(wide, 1.2 * fwidth(d));
	return (1.0 - smoothstep(w * 0.5, w, abs(d))) * wide / w;
}
/** Fine patterns end where a pixel is as wide as they are, or they would crawl. */
float calm(float phase) { return 1.0 - smoothstep(0.7, 2.4, fwidth(phase)); }
bool onArm() { return vWho.z >= ${B.upperL} && vWho.z <= ${B.handR}; }
float grain(vec3 r, float k) { return cityNoise(r.xy * k + r.zx * k * 0.71); }

/** Bare skin: blood near the surface, pores, fine hair of a beard; pale and blue in the cold. */
vec3 bare(vec3 skin, vec3 r) {
	// Skin is less red than one remembers it.
	skin = mix(vec3(dot(skin, vec3(0.3, 0.6, 0.1))), skin, 0.72);
	vec3 c = skin * (0.93 + 0.14 * grain(r, 60.0));
	float knuckle = grain(r, 24.0);
	return mix(c, c * vec3(1.08, 0.82, 0.76), 0.35 * knuckle);
}
vec3 face(vec3 skin, vec3 r, float man) {
	vec2 s = vec2(abs(r.x), r.y);
	float front = smoothstep(-0.045, -0.07, r.z);
	vec3 c = bare(skin, r);
	c = mix(c, c * vec3(1.05, 0.82, 0.77), 0.2 * front * spot(s, vec2(0.04, 1.63), vec2(0.03, 0.026)));
	c = mix(c, c * vec3(1.05, 0.82, 0.77), 0.25 * front * spot(s, vec2(0.0, 1.634), vec2(0.015, 0.014)));
	c *= 1.0 - 0.16 * front * spot(s, vec2(0.0305, 1.671), vec2(0.021, 0.0125));
	c = mix(c, vec3(0.62, 0.6, 0.57), front * spot(s, vec2(0.0305, 1.6655), vec2(0.0122, 0.0046)));
	c = mix(c, vec3(0.035, 0.028, 0.022), front * spot(s, vec2(0.03, 1.6658), vec2(0.0054, 0.0052)));
	c = mix(c, vec3(0.03, 0.022, 0.018), 0.85 * front * spot(s, vec2(0.0315, 1.6705), vec2(0.0142, 0.0019)));
	vec3 brow = habit(${ROW.hair}).rgb * 0.7;
	c = mix(c, brow, 0.8 * front * spot(s, vec2(0.0325, 1.6865 - 0.12 * abs(s.x - 0.034)), vec2(0.0185, 0.0036)));
	c = mix(c, skin * vec3(0.84, 0.56, 0.52), 0.7 * front * spot(s, vec2(0.0, 1.6035), vec2(0.0235, 0.0085)));
	c = mix(c, skin * 0.2, 0.85 * front * spot(s, vec2(0.0, 1.6038), vec2(0.0225, 0.0012)));
	c = mix(c, vec3(0.02), 0.8 * front * spot(s, vec2(0.0068, 1.6285), vec2(0.0036, 0.0021)) * step(r.z, -0.09));
	float chin = smoothstep(1.632, 1.6, r.y - 0.35 * abs(r.x) + 0.012) * smoothstep(1.535, 1.555, r.y) * smoothstep(0.02, -0.03, r.z);
	float stubble = 0.55 + 0.45 * smoothstep(0.35, 0.65, grain(r, 520.0));
	vec3 shaved = vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(0.56, 0.53, 0.52) + brow * 0.3;
	c = mix(c, shaved, 0.75 * man * chin * stubble);
	return c;
}
/** What one sees of an arm's length: veins, fine hair, joints, nails, and the drops that stay on it. */
vec3 drawnNear(vec3 c, vec3 r, float wet, bool hand, inout float high, inout float gloss) {
	float a = atan(abs(r.x) - 0.19, r.z);
	vec2 p = vec2(a * 0.045, r.y);
	float branch = cityNoise(p * vec2(55.0, 17.0) + 3.0) - 0.5;
	float vein = exp(-60.0 * branch * branch) * smoothstep(0.35, 0.6, cityNoise(p * 21.0));
	c = mix(c, c * vec3(0.84, 0.93, 0.97), 0.55 * vein);
	high += 0.0007 * vein;
	float hair = smoothstep(0.62, 0.8, cityNoise(vec2(p.x * 900.0 + p.y * 260.0, p.y * 70.0)));
	c *= 1.0 - (hand ? 0.05 : 0.2) * hair * calm(p.x * 900.0);
	if (hand) {
		// Joints lie a third and two thirds of a finger from the knuckle.
		float joint = max(line(vMark.x - 25.0, 5.0), line(vMark.x - 50.0, 5.0));
		c = mix(c, c * vec3(0.9, 0.7, 0.64), 0.6 * joint);
		high -= 0.0006 * joint * (0.5 + 0.5 * sin(vMark.x * 4.0));
		// Tendons run from the wrist to the knuckles.
		float back = step(vMark.x, 0.5) * smoothstep(0.822, 0.835, r.y) * smoothstep(0.9, 0.865, r.y);
		high += 0.0011 * back * (0.5 + 0.5 * cos((r.z + 0.0305) * 314.0 * mix(1.0, 1.7, smoothstep(0.82, 0.9, r.y))));
		float nail = smoothstep(0.55, 0.7, vMark.y) * smoothstep(60.0, 66.0, vMark.x);
		c = mix(c, vec3(0.62, 0.44, 0.38), 0.75 * nail);
		gloss = mix(gloss, 0.2, nail);
	}
	vec2 q = p * 85.0, cell = floor(q);
	vec2 mid = 0.3 + 0.4 * vec2(cityNoise(cell * 1.37 + 5.0), cityNoise(cell * 2.11 + 9.0));
	float drop = (1.0 - length(q - cell - mid) / (0.12 + 0.2 * cityNoise(cell * 3.3))) * step(0.52, cityNoise(cell * 1.9 + 2.0));
	drop = max(drop, 0.0) * wet * (1.0 - smoothstep(0.25, 0.7, fwidth(q.y)));
	high += 0.0011 * sqrt(drop);
	gloss = mix(gloss, 0.06, step(0.02, drop));
	return c * (1.0 - 0.1 * step(0.02, drop));
}
/** Metres to the edge of a suit, positive on the skin: cuffs of arms and legs, the collar. */
float suitEdge(vec3 r, float arm, float leg) {
	if (onArm()) return arm - r.y;
	if (r.y < 0.8) return leg - r.y;
	return -1.0;
}
/** A hood leaves the face free, gloves and shoes leave nothing. */
float hoodEdge(vec3 r) {
	vec2 d = vec2(r.x / 0.058, (r.y - 1.642) / 0.076);
	return r.z > -0.02 ? -1.0 : (1.0 - length(d)) * 0.06;
}
/** Neoprene: smooth, matt, sewn flat, with a paler knee and wrinkles where it is pressed. */
vec3 suit(vec3 r, float edge, out float high) {
	// Black rubber still sends back three parts in a hundred.
	vec3 c = habit(${ROW.suit}).rgb * 0.9 + 0.02;
	vec4 other = habit(${ROW.panel});
	other.rgb = other.rgb * 0.95 + 0.012;
	float x = abs(r.x);
	bool arm = onArm() && r.y < 1.42;
	float yoke = r.y - 1.33 - 0.32 * x;
	float side = arm ? r.z - 0.012 : r.y < 0.8 ? r.z - 0.004 : r.z - 0.02 - 0.3 * (1.1 - r.y) * step(r.y, 1.1);
	float panel = arm ? step(0.0, r.y - 1.18) : step(0.0, yoke) * step(1.2, r.y);
	c = mix(c, other.rgb, panel);
	float seam = arm ? min(abs(side), abs(r.y - 1.18)) : r.y < 0.8 ? abs(side) : min(max(abs(side), 0.1 - x), abs(yoke) + step(r.y, 1.25));
	float stitch = line(seam, 0.0035);
	c = mix(c, c * 0.5 + 0.02, stitch * 0.7);
	float knee = smoothstep(0.075, 0.05, length(vec2(x - 0.092, r.y - 0.49) * vec2(1.4, 1.0))) * step(r.z, 0.0);
	c = mix(c, c * 0.72 + 0.006, knee);
	float a = atan(x - (arm ? 0.19 : 0.09), r.z);
	float fold = sin((r.y + 0.012 * sin(a * 2.0 + r.y * 40.0)) * 330.0) * 0.5
		+ sin((r.y - 0.01 * sin(a * 3.0)) * 520.0 + a) * 0.25;
	high = 0.0011 * fold * vMark.y * calm(r.y * 520.0) - 0.0009 * stitch + 0.00025 * grain(r, 900.0);
	high += 0.0025 * (cityNoise(vec2(a * 1.7, r.y * 16.0)) - 0.5) * (0.4 + vMark.y);
	high -= 0.0016 * smoothstep(-0.006, 0.0, edge);
	c *= 0.9 + 0.2 * grain(r, 30.0);
	return c;
}
/** Cloth lies in long soft ridges across a limb, closest where it is pushed together. */
float folds(float a, float y) {
	float bend = cityNoise(vec2(a * 0.9 + 7.0, y * 3.0)) * 3.0;
	float one = 2.0 * cityNoise(vec2(a * 0.7 + bend, y * 9.0 + bend)) - 1.0;
	float two = 2.0 * cityNoise(vec2(a * 1.4 - bend, y * 19.0 + a * 2.0)) - 1.0;
	return exp(-9.0 * one * one) * 0.7 + exp(-9.0 * two * two) * 0.3;
}
vec3 jersey(vec3 r, vec4 dye, out float high) {
	float a = onArm() ? atan(abs(r.x) - 0.19, r.z) : atan(r.x, r.z);
	float knit = sin(a * 330.0) * sin(r.y * 2100.0) * calm(r.y * 2100.0) * calm(a * 330.0);
	vec3 c = (dye.rgb * 0.95 + 0.026) * (0.94 + 0.08 * knit + 0.16 * (grain(r, 9.0) - 0.5) + 0.07 * (grain(r, 300.0) - 0.5));
	if (dye.a > 2.5) c = mix(c, c * 0.4, step(0.55, fract(r.y * 22.0)));
	else if (dye.a > 1.5) c = mix(c, vec3(0.62), step(0.62, fract(r.y * 34.0)));
	float fold = folds(a, r.y);
	c *= 0.8 + 0.45 * fold;
	// Rib at hem and cuff, a seam over the shoulder, a pocket on the belly.
	float arm = step(1.0, r.y) * step(0.15, abs(r.x));
	float rib = max(line(r.y - 0.905, 0.03) * (1.0 - arm), 0.0);
	c *= 1.0 - 0.22 * rib * step(0.0, sin(a * 150.0));
	float seam = min(abs(abs(r.x) - 0.172 - (r.y - 1.44) * 0.1) + step(r.y, 1.3), abs(r.y - 0.925) + arm);
	c *= 1.0 - 0.35 * line(seam, 0.003);
	high = 0.0004 * knit + 0.007 * fold
		- 0.001 * line(seam, 0.004) + 0.0006 * rib * sin(a * 150.0);
	return c;
}
vec3 denim(vec3 r, vec4 dye, out float high) {
	float x = abs(r.x);
	float a = atan(x - 0.09, r.z);
	float twill = sin(a * 160.0 + r.y * 1900.0) * calm(r.y * 1900.0);
	float worn = smoothstep(0.1, 0.0, abs(r.y - 0.66)) * step(r.z, -0.02);
	vec3 c = dye.rgb * (0.88 + 0.1 * twill + 0.2 * (grain(r, 12.0) - 0.5) + 0.5 * worn);
	if (dye.a > 0.5) c = mix(dye.rgb, vec3(0.7, 0.72, 0.74), smoothstep(0.25, 0.3, abs(fract((x + r.y * 0.15) * 26.0) - 0.5)) * 0.75);
	float seam = min(abs(r.z - 0.006), abs(r.y - 0.075));
	c *= 1.0 - 0.3 * line(seam, 0.003);
	high = 0.0025 * (cityNoise(vec2(a * 2.4 - r.y * 5.0, r.y * 19.0)) - 0.5) - 0.0008 * line(seam, 0.004);
	return c;
}
vec3 boarded(vec3 r, vec4 base, vec4 mark, out float gloss) {
	float t = vMark.x * 0.01;
	float kind = mark.a;
	bool deck = normalize(vUpward).y * 0.0 + r.y > 0.018 * (1.0 - t) + 0.13 * pow(max((t - 0.52) / 0.48, 0.0), 2.6) + 0.004;
	vec3 c = base.rgb * (0.97 + 0.05 * cityNoise(r.xz * 9.0));
	gloss = 0.3;
	float x = abs(r.x);
	// A stringer of wood, yellowed laps along the rails, a print, and wax where one stands.
	c = mix(c, vec3(0.3, 0.2, 0.1), 0.75 * line(r.x, 0.0035) * step(kind, 2.5));
	if (kind < 0.5) c = mix(c, mark.rgb, smoothstep(0.012, 0.008, abs(r.x - 0.32 * (t - 0.74) + 0.05)) * step(0.55, t));
	else if (kind < 1.5) c = mix(c, mark.rgb, step(0.66 + 0.5 * x, t) * step(t, 0.87 + 0.3 * x));
	else if (kind < 2.5) c = mix(c, mark.rgb, smoothstep(0.012, 0.006, abs(length(r.xz - vec2(0.0, -0.32)) - 0.085)));
	else {
		float rail = 0.5 * 0.57 * pow(max(1.0 - pow(max((t - 0.52) / 0.48, 0.0), 2.3), 0.0), 1.0 / 2.1);
		c = mix(c, mark.rgb, step(rail * (1.0 - 0.38 * step(t, 0.52) * pow((0.52 - t) / 0.52, 2.3)) - 0.022, x));
		gloss = 0.42;
	}
	if (deck) {
		float pad = step(t, 0.17) * step(0.02, t) * step(x, 0.15);
		c = mix(c, vec3(0.035) * (0.7 + 0.6 * step(0.5, fract(r.z * 90.0))), pad);
		float wax = smoothstep(0.35, 0.75, grain(r, 34.0)) * smoothstep(0.9, 0.7, t) * (1.0 - pad);
		c = mix(c, c * vec3(0.86, 0.85, 0.8), 0.6 * wax);
		gloss = mix(gloss, 0.72, max(0.75 * wax, pad));
	} else c *= 0.97;
	float dirt = cityNoise(r.xz * vec2(30.0, 7.0)) * cityNoise(r.xz * 60.0);
	return c * (1.0 - 0.12 * smoothstep(0.35, 0.8, dirt));
}
`;

export const COLOUR = /* glsl */ `
	float high_ = 0.0, gloss_ = 0.5, sheen_ = 0.0, bare_ = 0.0;
	{
		vec4 skin = habit(${ROW.skin}), hairy = habit(${ROW.hair}), wool = habit(${ROW.suit});
		vec4 leg = habit(${ROW.panel}), state = habit(${ROW.state});
		int gear = int(habit(${ROW.cap}).a);
		vec3 c = vec3(0.5), r = vRest;
		if ((gear & 16) == 16 && (${is('head')} || ${is('hair')} || ${is('strand')} || r.y > 1.5 && ${is('suit')})) discard;
		if ((gear & 1) == 1 && (${is('hair')} || ${is('strand')})) discard;
		float wet = hairy.a;
		if (${is('suit')} || ${is('foot')} || ${is('hand')} || (${is('head')} && (gear & 1) == 1)) {
			float edge = ${is('hand')} ? ((gear & 2) == 2 ? -1.0 : 1.0) : ${is('foot')} ? ((gear & 4) == 4 ? -1.0 : 1.0)
				: ${is('head')} ? hoodEdge(r) : suitEdge(r, wool.a, leg.a);
			if (edge < 0.0) {
				c = suit(r, edge, high_);
				gloss_ = mix(0.8, 0.32 + 0.1 * grain(r, 14.0), wet);
				sheen_ = 1.0 - 0.6 * wet;
			} else {
				c = ${is('head')} ? face(skin.rgb, r, skin.a) : bare(skin.rgb, r);
				c *= mix(0.55, 1.0, smoothstep(0.0, 0.006, edge));
				if (${is('foot')}) {
					float gap = smoothstep(-0.128, -0.14, r.z) * (1.0 - smoothstep(0.0, 0.0022, abs(fract((abs(r.x) - 0.06) / 0.0165) - 0.5) * 0.0165));
					c *= 1.0 - 0.5 * gap;
				}
				gloss_ = mix(0.52, 0.27 + 0.14 * grain(r, 38.0), wet);
				bare_ = 1.0;
				if (onArm()) c = drawnNear(c, r, wet, ${is('hand')}, high_, gloss_);
			}
		} else if (${is('head')}) {
			c = face(skin.rgb, r, skin.a);
			gloss_ = mix(0.5, 0.26, wet);
			bare_ = 1.0;
		} else if (${is('bare')}) {
			c = bare(skin.rgb, r);
			bare_ = 1.0;
		} else if (${is('hair')} || ${is('strand')}) {
			float lay = ${is('hair')} ? atan(r.x, r.z - 0.012) * 26.0 : vMark.x * 0.19 + r.x * 90.0;
			float strand = cityNoise(vec2(lay * 3.0, r.y * 14.0)) * 0.6 + cityNoise(vec2(lay * 9.0, r.y * 20.0)) * 0.4;
			if (${is('strand')}) {
				float across = step(50.0, vMark.x);
				float u = vMark.x - across * 100.0;
				if (strand < 0.18 + 0.5 * smoothstep(12.0, 20.0, u)) discard;
			}
			c = (hairy.rgb * 1.25 + 0.006) * (0.45 + 1.0 * strand) * mix(1.0, 0.45, wet);
			gloss_ = mix(0.55, 0.28, wet);
			high_ = 0.0012 * strand;
		} else if (${is('top')}) {
			c = jersey(r, habit(${ROW.top}), high_);
			gloss_ = 0.92;
			sheen_ = 0.5;
		} else if (${is('bottom')}) {
			c = denim(r, habit(${ROW.bottom}), high_);
			gloss_ = 0.88;
		} else if (${is('shoe')}) {
			c = r.y < 0.022 ? vec3(0.55) : mix(vec3(0.07), vec3(0.5), step(0.6, state.y));
			c *= 0.8 + 0.3 * grain(r, 40.0);
			c = mix(c, vec3(0.7), line(fract(r.z * 48.0) - 0.5, 0.2) * step(abs(abs(r.x) - 0.094), 0.02) * step(0.05, r.y) * step(r.z, 0.0) * step(-0.11, r.z));
			gloss_ = 0.7;
		} else if (${is('cap')}) {
			c = habit(${ROW.cap}).rgb;
			float front = (gear & 32) == 32 ? 1.0 : -1.0;
			float a = atan(r.x, front * (r.z - 0.014));
			if ((gear & 8) == 8) {
				// A knitted hat.
				high_ = 0.0016 * sin(a * 60.0) * (0.6 + 0.4 * sin(r.y * 900.0 + a * 60.0)) * calm(a * 60.0);
				c *= 0.75 + 220.0 * high_;
			} else {
				// White in front, dark net behind, a round patch without a name on it.
				vec3 net = mix(vec3(0.035, 0.04, 0.085), vec3(0.012), step(0.5, fract(a * 44.0)) * step(0.5, fract(r.y * 340.0)));
				bool visor = vMark.x < -50.0;
				float patch_ = length(vec2(a * 0.09, r.y - 1.74));
				vec3 panel = mix(c, vec3(0.42, 0.05, 0.05), smoothstep(0.024, 0.022, patch_) - 0.75 * smoothstep(0.019, 0.017, patch_));
				c = visor ? vec3(0.13, 0.13, 0.22) : mix(net, panel, step(abs(a), 0.95));
				c *= 1.0 - 0.3 * line(abs(a) - 0.95, 0.03);
				high_ = 0.0006 * grain(r, 500.0);
			}
			gloss_ = 0.85;
		} else if (${is('board')}) c = boarded(r, habit(${ROW.board}), habit(${ROW.mark}), gloss_);
		else if (${is('dark')}) { c = vec3(0.018); gloss_ = 0.35; }
		else if (${is('phone')}) { c = vec3(0.02); gloss_ = 0.12; }
		else if (${is('lens')}) { c = vec3(0.02, 0.022, 0.026); gloss_ = 0.05; }
		else if (${is('cord')}) c = vec3(0.6, 0.6, 0.58);
		else if (${is('wood')}) {
			float ring = cityNoise(vec2(r.x * 70.0 + r.y * 50.0, r.z * 1.3)) * 0.6 + cityNoise(vec2(r.x * 260.0 + r.y * 200.0, r.z * 5.0)) * 0.4;
			c = mix(vec3(0.045, 0.034, 0.025), vec3(0.17, 0.14, 0.11), ring) * (0.7 + 0.5 * grain(r, 3.0));
			c = mix(c, vec3(0.03, 0.04, 0.02), smoothstep(-0.9, -1.7, r.y));
			high_ = 0.0016 * ring;
			gloss_ = 0.85;
		}
		else if (${is('metal')}) { c = vec3(0.4); gloss_ = 0.4; }
		else if (${is('fur')}) {
			high_ = 0.004 * grain(vec3(r.x, r.y * 0.4, r.z * 0.3), 160.0);
			c = habit(${ROW.top}).rgb * (0.5 + 180.0 * high_);
			gloss_ = 0.8;
		}
		// The inside of a collar or a sleeve is dark; a sheet of hair has no inside.
		bool cloth = ${is('suit')} || ${is('top')} || ${is('bottom')};
		diffuseColor.rgb = c * (gl_FrontFacing || !cloth ? 1.0 : 0.15);
	}
`;
export const ROUGH = 'roughnessFactor = gloss_;';
export const GLOW = /* glsl */ `
	if (${is('phone')} && vMark.x > 50.0)
		totalEmissiveRadiance += vec3(0.5, 0.6, 0.62) * habit(${ROW.state}).z
			* (0.35 + 0.65 * cityNoise(vRest.xy * vec2(90.0, 60.0)));
`;
/** Wrinkles, seams and knit as bumps, where one is near enough to see them. */
export const NORMAL = /* glsl */ `
	{
		vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
		vec3 r1 = cross(q1, normal), r2 = cross(normal, q0);
		float det = dot(q0, r1);
		vec3 lean = sign(det) * (dFdx(high_) * r1 + dFdy(high_) * r2);
		// Never steeper than cloth folds, and flat where one looks along it: there bumps only sparkle.
		vec3 slope = lean / max(abs(det), 1e-9);
		slope *= min(1.0, 0.7 / max(length(slope), 1e-5));
		slope *= smoothstep(0.05, 0.4, abs(dot(normal, normalize(vViewPosition))));
		normal = normalize(normal - slope);
	}
`;
/** Little sky reaches armpits and laps, less still what stands under trees. Skin lets some red
 * through, neoprene and wool catch a pale rim. */
export const LIGHT = /* glsl */ `
	{
		float open_ = vShade * habit(${ROW.state}).w;
		reflectedLight.indirectDiffuse *= mix(vec3(open_), sqrt(vec3(open_, open_ * open_, open_ * open_)) * 0.5 + 0.5 * open_, 0.15 * bare_);
		// What lies in the shade of trees mirrors trees, not the sky.
		reflectedLight.indirectSpecular *= open_ * open_ * vShade;
		// Foam and wet stone throw light back up under chins and brims.
		reflectedLight.indirectDiffuse *= 1.0 + 0.8 * (0.5 - 0.5 * normalize(vUpward).y);
		float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
		reflectedLight.indirectDiffuse *= 1.0 + 0.9 * sheen_ * rim;
		reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.05, 0.95, 0.92), bare_);
	}
`;
