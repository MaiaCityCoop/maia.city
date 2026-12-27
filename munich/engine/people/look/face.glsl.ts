// Faces, painted from where a point lies on the standing head: brows, lids, lashes, lips, beards,
// the red of blood and the lines of age. The relief under it is real (models/head.ts), and before
// the eye so are the lids; from a few steps on eyes are painted, by the same line the lids follow.
import { EYE, MOUTH } from '../models/grow/face';
import { FACE_MARK } from '../models/paint';
import { SIGHT } from './sight.glsl';

const has = (mark: number) => `(vCode / ${mark}) % 2 == 1`;
const n = (v: number) => v.toFixed(5);

export const FACE = /* glsl */ `
/** Mouth open, lids down, cheeks red, a smile, each 0 to 1. Places where people are merry swap this. */
vec4 moodOf() { return vec4(0.0); }
/**
 * A painted line: never thinner than the picture can show, or lids and mouths drop out between the
 * pixels a few metres off and leave a mask. Wider than it is, it is fainter.
 */
float stroke(float off, float thick, float dot_) {
	float wide = max(thick, 0.55 * dot_);
	float edge = 0.4 * dot_ + 0.0003;
	return (1.0 - smoothstep(wide - edge, wide + edge, abs(off))) * pow(thick / wide, 0.6);
}
/** Height of the edge of a lid over a place across the eye, as in models/grow/face.ts. */
float lidLine(float t, bool up) {
	float s = clamp(t, 0.001, 0.999);
	return ${n(EYE[1] - 0.0017)} + 0.0024 * t + (up ? 0.0051 * pow(sin(3.14159 * pow(s, 0.86)), 0.72)
		: -0.0044 * pow(sin(3.14159 * pow(s, 1.22)), 0.82));
}
/** Where a beard grows: jaw, chin and upper lip. */
float beardAt(vec2 side, float z) {
	float jaw = smoothstep(0.007, -0.017, side.y - 1.589 - 0.62 * max(side.x - 0.018, 0.0))
		* smoothstep(-0.008, 0.03, side.y - 1.522 - 0.55 * max(side.x - 0.02, 0.0))
		* smoothstep(0.006, -0.012, z + 0.25 * (side.y - 1.6));
	float arch = 1.6125 - 0.3 * side.x;
	float lip = 0.9 * smoothstep(arch + 0.0015, arch - 0.004, side.y) * smoothstep(1.59, 1.597, side.y)
		* smoothstep(0.04, 0.026, side.x) * mix(0.72, 1.0, smoothstep(0.0, 0.004, side.x));
	return max(jaw, lip);
}
/** Eyes a few steps off: a grey almond, a dark disc in it, a line above. */
vec3 paintedEye(vec3 c, vec2 side, float t, float dot_, bool man) {
	float low = lidLine(t, false), up = mix(lidLine(t, true), low, 0.85 * moodOf().y);
	float across = smoothstep(-0.02, 0.05, t) * smoothstep(1.02, 0.95, t);
	float soft_ = 0.0004 + 0.3 * dot_;
	float open = across * smoothstep(-soft_, soft_, min(up - side.y, side.y - low));
	float disc = 1.0 - smoothstep(0.0058 - soft_, 0.0058 + soft_, length(side - vec2(${n(EYE[0])}, 1.6523)));
	vec3 ball = mix(vec3(0.3, 0.26, 0.24), vec3(0.028, 0.022, 0.02), disc);
	ball *= 1.0 - 0.55 * smoothstep(0.004, 0.0, up - side.y);
	c = mix(c, ball, 0.92 * open);
	float line = stroke(side.y - up - 0.0004, man ? 0.0009 : 0.0014, dot_) * smoothstep(-0.05, 0.08, t) * smoothstep(1.08, 0.98, t);
	c = mix(c, vec3(0.035, 0.024, 0.02), (man ? 0.62 : 0.8) * line);
	return c * (1.0 - 0.16 * stroke(side.y - low + 0.0008, 0.0009, dot_) * across);
}
/** The rim of a lid is pink for a millimetre; behind it, beside the ball, lie the white and the red
 * flesh of the inner corner. */
vec3 lidEdge(vec3 skin, vec3 r) {
	vec3 c = vec3(abs(r.x) - ${n(EYE[0])}, r.y - ${n(EYE[1])}, r.z - ${n(EYE[2])});
	bool upper = ${has(FACE_MARK.lid)};
	float in_ = clamp(upper ? (0.45 - vShade) / 0.2 : (0.95 - vShade) / 0.25, 0.0, 0.98);
	vec3 rim = mix(skin, vec3(0.5, 0.24, 0.2), 0.45) * 0.8;
	vec3 white = mix(vec3(0.34, 0.255, 0.225), vec3(0.32, 0.15, 0.125), smoothstep(-0.0095, -0.0125, c.x));
	// Along the ball it is the lid's wet edge, beside the ball the white goes on behind it.
	float deep = smoothstep(0.0075, 0.0105, abs(c.x)) * smoothstep(0.08, 0.3, in_);
	gloss = 0.6;
	// In the corners it goes on from the ball in one light: dark under the upper lid, paler below.
	float t = (abs(r.x) - 0.0168) / 0.0294;
	float under = lidLine(t, true) - r.y, over_ = r.y - lidLine(t, false);
	white *= 0.62 + 0.38 * smoothstep(0.0, 0.55, under / max(under + over_, 0.0006));
	skyHere = max(skyHere, 0.82);
	rim = mix(rim, vec3(0.2, 0.095, 0.08), smoothstep(0.4, 0.5, abs(t - 0.5)));
	return mix(rim, white, deep);
}
/** Hairs of the brow: short strokes that stand up at the nose and lie down to the tail. */
float browAt(vec3 r, float dot_, bool man) {
	float own = fract(vSeed * 23.7) - 0.5, high = fract(vSeed * 61.3) - 0.5;
	float x = abs(r.x), t = clamp((x - 0.0115) / 0.0405, 0.0, 1.0);
	float middle = 1.6728 + 0.0012 * own + 0.0008 * sign(r.x) * high + (man ? 0.0 : 0.0016)
		+ (0.0052 + 0.0034 * own) * sin(3.14159 * (0.12 + 0.62 * t)) - 0.0042 * t * t;
	float wide = (man ? 0.0043 : 0.0029) * (1.0 + 0.55 * high) * (1.0 - 0.72 * t * t) * (0.55 + 0.45 * smoothstep(0.0, 0.2, t));
	float ends = smoothstep(0.009, 0.0165, x) * smoothstep(0.055, 0.046, x);
	float lean = mix(1.9, -0.25, smoothstep(0.0, 0.7, t));
	vec2 at = vec2(x - (r.y - middle) / max(abs(lean) + 0.35, 0.5) * sign(lean + 0.01) * 0.6, r.y);
	float hairs = 0.55 * cityNoise(vec2(at.x * 1500.0, at.y * 210.0 + x * 180.0 * lean)) + 0.45 * cityNoise(vec2(at.x * 3100.0, at.y * 330.0));
	hairs = mix(hairs, 0.5, smoothstep(0.0007, 0.002, dot_));
	float off = abs(r.y - middle) / max(wide, 0.3 * dot_);
	return clamp((1.0 - off * off * 0.8) * ends * (0.62 + 0.75 * hairs), 0.0, 1.0) * min(1.0, wide / (0.3 * dot_ + 1e-5));
}
/** Lips: where they are, 0 to 1, and in \`line\` the shadow they meet in. */
float lipsAt(vec3 r, float dot_, bool man, out float line, out float high) {
	float x = abs(r.x), t = min(x / 0.0262, 1.3);
	float near = 0.14 + 0.86 * max(1.0 - pow(t, 2.6), 0.0);
	float smile = (0.0019 * fract(vSeed * 17.3) - 0.0002 + 0.0022 * moodOf().w) * smoothstep(0.5, 1.0, t) - 0.0006 * smoothstep(0.1, 0.5, t) * (1.0 - smoothstep(0.5, 1.0, t));
	high = (r.y - ${n(MOUTH)} - smile) / near;
	float bow = (man ? 0.0076 : 0.0086) - 0.0014 * smoothstep(0.0045, 0.0, x);
	float under = man ? 0.0082 : 0.0092;
	float edge = 0.0007 + 0.35 * dot_;
	line = stroke(high * near, 0.0007 + 0.0005 * smoothstep(0.75, 1.0, t), dot_) * smoothstep(1.12 + 8.0 * dot_, 0.98, t);
	return smoothstep(-edge, edge, min(bow - high, high + under)) * smoothstep(1.02, 0.93, t);
}
/** Between lips that part the skin is drawn out long: there it is dark, with the upper teeth in it. */
vec3 openMouth(vec3 c, vec3 r, float drawn) {
	float gap = smoothstep(1.9, 3.2, drawn) * smoothstep(0.027, 0.023, abs(r.x)) * smoothstep(0.004, 0.002, abs(r.y - ${n(MOUTH - 0.001)}));
	if (gap <= 0.0) return c;
	float deep = (${n(MOUTH)} - r.y) / 0.002;
	float teeth = smoothstep(0.42, 0.3, deep) * smoothstep(0.019, 0.014, abs(r.x));
	fleshy *= 1.0 - gap;
	gloss = mix(gloss, 0.35, gap);
	return mix(c, mix(vec3(0.028, 0.008, 0.007), vec3(0.42, 0.37, 0.31), teeth), gap);
}
/** No two places of a face have the same colour: the brow is yellower, chin and hollows cooler, cheeks,
 * nose and eyelids full of blood; a man's jaw is a little grey, however well he shaved. */
vec3 zoned(vec3 c, vec2 side, float front, bool man, bool old) {
	float brow = smoothstep(1.668, 1.69, side.y), chin = inOval(side, vec2(0.0, 1.553), vec2(0.03, 0.016));
	c *= mix(vec3(1.0), vec3(1.01, 1.0, 0.92), 0.8 * brow * front);
	c *= mix(vec3(1.0), vec3(0.94, 0.985, 1.0), front * max(chin, 0.6 * inOval(side, vec2(0.03, 1.594), vec2(0.014, 0.018))));
	c *= mix(vec3(1.0), vec3(0.96, 0.99, 1.03), inOval(side, vec2(0.062, 1.665), vec2(0.018, 0.024)));
	// White hair throws no shadow through the skin.
	if (man) c *= mix(vec3(1.0), vec3(0.9, 0.95, 0.98), 0.7 * beardAt(side, vRest.z) * smoothstep(0.3, 0.08, vUnder.g));
	return old ? mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.08, 0.99, 0.9), 0.12) : c;
}
vec3 aged(vec3 c, vec3 r, vec2 side, float front, float near) {
	// Crow's feet, lines under the eyes, and skin that has spots.
	vec2 foot = side - vec2(0.05, 1.6525);
	float fan = abs(fract(atan(foot.y, foot.x) * 2.6 + 0.5) - 0.5) * smoothstep(0.004, 0.008, foot.x) * step(length(foot), 0.018);
	float line = 0.24 * smoothstep(0.1, 0.0, fan) * smoothstep(0.018, 0.008, length(foot)) * smoothstep(0.003, 0.008, foot.x) * smoothstep(-0.01, -0.03, r.z);
	standsOut -= 0.0004 * line * near;
	// Three lines across the forehead, never quite straight, and the fold from nose to mouth.
	float high = r.y - 0.0035 * (cityNoise(vec2(side.x * 60.0 + vSeed * 30.0, 1.0)) - 0.5) - 0.0012 * cos(side.x * 90.0);
	float row = abs(fract((high - 1.6865) / 0.0092) - 0.5) * 0.0092;
	float brow = smoothstep(0.0013, 0.0002, row) * smoothstep(1.683, 1.688, high) * smoothstep(1.7165, 1.711, high) * smoothstep(0.036, 0.02, side.x);
	vec2 from = side - vec2(0.0185, 1.6165), along = vec2(0.0125, -0.031);
	float t = clamp(dot(from, along) / dot(along, along), 0.0, 1.0);
	float fold = smoothstep(0.0026, 0.0004, length(from - along * t - vec2(0.003, 0.0) * sin(t * 3.14159))) * smoothstep(1.0, 0.6, t);
	// A measured old face has its folds as form; these only break up here and there.
	if (${has(FACE_MARK.measured)}) {
		brow *= 0.75 * smoothstep(0.25, 0.75, flesh3(vec3(r.x * 85.0, row, floor((high - 1.6865) / 0.0092) * 7.0 + vSeed * 40.0)));
		fold *= 0.4;
		standsOut -= 0.0003 * brow * near;
	}
	line = max(line, front * max(0.13 * brow, 0.2 * fold));
	float spots = smoothstep(0.76, 0.9, flesh3(r * 190.0 + vSeed * 50.0));
	// Old skin is thinner: finer creases, and more of the blood shows.
	standsOut += near * 0.0002 * (flesh3(r * vec3(260.0, 420.0, 260.0)) - 0.5);
	return c * (1.0 - line * near) * mix(vec3(1.0), vec3(0.88, 0.8, 0.72), 0.45 * spots);
}
vec3 bearded(vec3 c, vec3 r, vec2 side, vec3 hair, float lips, float px) {
	float kind = fract(vSeed * 7.31), at = beardAt(side, r.z) * (1.0 - lips) * (1.0 - thinHere);
	float fine_ = 1.0 - smoothstep(0.0006, 0.002, px);
	float bristle = mix(0.5, cityNoise(vec2(atan(r.x, -r.z) * 95.0, r.y * 240.0)) * 0.6 + 0.4 * flesh3(r * 1300.0), fine_);
	// Shaved, a shadow by the evening, or a full one.
	if (kind < 0.78) {
		float much = kind < 0.5 ? 0.1 + 0.1 * kind : 0.34;
		vec3 dark = mix(c * vec3(0.72, 0.74, 0.8), hair, 0.3);
		return mix(c, dark, at * much * (0.7 + 0.6 * bristle));
	}
	// Some wear it round the mouth alone. It thins out to single hairs on the cheek and the neck.
	if (kind > 0.92) at *= mix(smoothstep(0.04, 0.026, side.x + 0.5 * max(1.56 - side.y, 0.0)), 0.12, 0.12);
	float tuft = flesh3(r * vec3(150.0, 90.0, 150.0)) - 0.5;
	float full = smoothstep(-0.12, 0.3, at - 0.42 + (0.75 * (bristle - 0.5) + 0.5 * tuft) * mix(1.0, 0.35, at));
	// On the chin it is longest, and greys first.
	float chin = inOval(side, vec2(0.0, 1.553), vec2(0.024, 0.02));
	hair = mix(hair, vec3(dot(hair, vec3(0.33))) * 1.5 + 0.03, 0.4 * chin * step(0.86, kind));
	standsOut += full * (0.0016 * bristle + 0.0022 * tuft + 0.001 * chin);
	gloss = mix(gloss, 0.75, full);
	fleshy = mix(fleshy, 0.0, step(0.6, full));
	// Skin shows between the hairs; from some metres on that makes the whole of it paler.
	return mix(c, (hair * 0.9 + 0.008) * (0.6 + 0.8 * bristle + 0.5 * tuft), mix(0.7, 0.93, fine_) * full);
}
/** Hair that grows before the ears, under the edge of the cut: to the middle of the ear with men,
 * a soft down with everybody else. */
vec3 templed(vec3 c, vec3 r, vec3 hair, bool man, float px) {
	float ends = man ? mix(1.63, 1.66, fract(vSeed * 41.3)) : 1.664;
	float fine_ = 1.0 - smoothstep(0.0006, 0.002, px);
	float single = mix(0.5, cityNoise(vec2(r.z * 1100.0 + r.y * 260.0, r.y * 130.0)), fine_) - 0.5;
	float ahead = r.z + 0.021 + 0.62 * max(r.y - 1.668, 0.0) + 0.006 * (cityNoise(vec2(r.y * 210.0, vSeed * 70.0)) - 0.5);
	float grows = smoothstep(-0.011, 0.006, ahead) * smoothstep(0.02, 0.012, r.z)
		* smoothstep(ends - 0.004, ends + 0.02, r.y) * smoothstep(0.045, 0.055, abs(r.x));
	float full = smoothstep(0.1, 0.8, grows + 0.9 * single * (1.0 - 0.5 * grows) * smoothstep(0.02, 0.2, grows));
	gloss = mix(gloss, 0.75, full);
	return mix(c, (hair * 0.72 + 0.004) * (1.0 + 0.9 * single), (man ? 0.82 : 0.45) * full);
}
/** The hair on the edge of a lid: single ones near by, a soft dark rim further off. */
void lashCut(vec3 r, float px) {
	float along = 1.0 - vShade, x = abs(r.x) - ${n(EYE[0])};
	float single = abs(fract(x * 620.0 + along * 1.4 * x * 90.0) - 0.5) * 2.0;
	single = mix(single, 0.5, smoothstep(0.0005, 0.0012, px));
	bool upper = ${has(FACE_MARK.lid)};
	float long_ = 0.75 + 0.5 * cityHash(vec2(floor(x * 620.0 + along * 1.4 * x * 90.0), 7.0));
	if (single > (upper ? 1.06 : 0.55) - along * (upper ? 0.95 : 0.6) / long_) discard;
}
${SIGHT}
vec3 facePaint(vec3 skin, vec3 r, float px) {
	// The measured head knows itself where its lips are; the rest of its lower face is painted by the
	// same places as the grown one's, which has a shorter way from the eyes to the mouth.
	bool told = ${has(FACE_MARK.measured)};
	if (told && r.y < ${n(EYE[1])}) r.y = ${n(EYE[1])} + (r.y - ${n(EYE[1])}) * 0.82;
	vec2 side = vec2(abs(r.x), r.y);
	bool man = ${has(FACE_MARK.man)}, old = ${has(FACE_MARK.old)}, child = ${has(FACE_MARK.child)};
	bool cut = ${has(FACE_MARK.eyes)};
	float drawn = length(dFdy(vViewPosition)) / max(length(dFdy(vRest)), 1e-6);
	fleshy = 1.0;
	vec3 hair = vUnder;
	if (${has(FACE_MARK.inside)}) return mouthPaint(vRest);
	if (told && ${has(FACE_MARK.lash)}) return lashPaint(vRest, hair, man, px);
	if (told && ${has(FACE_MARK.edge)}) return rimPaint(skin, vRest);
	if (${has(FACE_MARK.lash)}) {
		lashCut(r, px);
		fleshy = 0.0;
		gloss = 0.7;
		return mix(vec3(0.012, 0.009, 0.008), hair * 0.35, man ? 0.6 : 0.25);
	}
	if (${has(FACE_MARK.edge)}) {
		return lidEdge(skin, r);
	}
	float front = smoothstep(-0.05, -0.066, r.z);
	// The size of a pixel here, and 1 where the relief is finer than the picture.
	float dot_ = px * 0.7, far = smoothstep(0.0022, 0.006, dot_), near = 1.0 - far;
	float ear = ${has(FACE_MARK.ear)} ? 1.0 : 0.0;
	// The mark holds for whole triangles; a measured ear tells how much of one it is.
	if (told) ear = side.x > 0.058 && r.z > -0.05 ? smoothstep(0.55, 1.0, vLock.x) : 0.0;
	thinHere = max(ear, 0.5 * front * inOval(side, vec2(0.013, 1.6205), vec2(0.007, 0.007)));
	vec3 c = bareSkin(skin, told ? vRest : r, px), throat = c;
	// Forehead a little yellow, the middle of the face red, the jaw of a man cool.
	c *= mix(vec3(1.0), vec3(1.0, 1.0, 0.95), smoothstep(1.67, 1.7, r.y));
	float flush = 0.55 + 0.5 * fract(vSeed * 3.19) + 1.1 * moodOf().z;
	vec2 apple = (side - vec2(0.042, 1.623)) / vec2(0.021, 0.017), nose = (side - vec2(0.0, 1.6215)) / vec2(0.0165, 0.011);
	float warm = 0.5 * exp(-dot(apple, apple)) * (0.6 + 0.8 * flesh3(r * 70.0 + vSeed * 9.0)) + 0.6 * exp(-dot(nose, nose));
	c = blooded(c, flush * front * (warm + 0.2 * inOval(side, vec2(0.0, 1.56), vec2(0.018, 0.013))));
	c = blooded(c, 0.5 * ear);
	if (told) c = zoned(c, side, front, man && !child, old);
	// Around the eyes the skin is thin, and blood shows blue.
	vec2 socket = (side - vec2(0.029, 1.6555)) / vec2(0.0235, 0.0145);
	c *= 1.0 - vec3(0.13, 0.17, 0.13) * (1.0 + 1.1 * far) * front * exp(-1.3 * dot(socket, socket));
	c *= 1.0 - vec3(0.12, 0.13, 0.08) * front * inOval(side, vec2(0.0265, 1.6435), vec2(0.012, 0.0045)) * (old ? 1.6 : 0.8);
	// What the relief no longer shows from here: the shade under nose and lower lip.
	c *= 1.0 - vec3(0.34, 0.38, 0.38) * far * front * inOval(side, vec2(0.0, 1.6125), vec2(0.0135, 0.003) + dot_ * vec2(0.2, 0.5));
	c *= 1.0 - vec3(0.2, 0.22, 0.22) * far * front * inOval(side, vec2(0.0, 1.5755), vec2(0.014, 0.002) + dot_ * vec2(0.2, 0.5));
	float t = (side.x - 0.0168) / 0.0294;
	if (front > 0.3 && t > -0.3 && t < 1.4 && abs(r.y - ${n(EYE[1])}) < 0.02) {
		float fold = r.y - lidLine(t, true) - 0.0036;
		float over_ = smoothstep(-0.05, 0.2, t) * smoothstep(1.2, 0.85, t);
		if (!told) c *= 1.0 - vec3(0.3, 0.34, 0.32) * near * over_ * exp(-fold * fold / 1.4e-6);
		if (!cut) c = paintedEye(c, side, t, dot_, man);
		else if (!told) c = mix(c, vec3(0.05, 0.03, 0.025), (man ? 0.35 : 0.6) * over_ * smoothstep(0.0011, 0.0002, abs(r.y - lidLine(t, true) - 0.0003)));
	}
	float brow = front * (told ? ownBrow(vRest, dot_, man, old, child) : browAt(r, dot_, man) * (child ? 0.6 : 1.0));
	if (told) c = mix(c, min(hair * 0.8, skin * 0.4) + 0.006, brow * (man ? 0.86 : 0.74));
	else c = mix(c, min(hair * 0.75, skin * 0.42) + 0.008, brow * (man ? 0.7 : 0.55));
	standsOut += 0.0003 * brow * near;
	float line, high;
	float lips = lipsAt(r, dot_, man, line, high) * front;
	// The coarsest net has no lips of its own: there they are painted by their place alone.
	if (told && cut) {
		// Their red begins as single touches and is full only in the middle.
		lips = vLock.x + 0.1 * (flesh3(vec3(vRest.x * 700.0, vRest.y * 260.0, 4.0)) - 0.5) * near;
		lips = smoothstep(0.22, 0.85, lips) * front * step(r.y, 1.63);
		// None of it runs up the groove under the nose, and it is thin at the corners of the mouth.
		lips *= mix(1.0, 0.4, smoothstep(0.018, 0.0255, side.x)) * smoothstep(1.5965, 1.5935, vRest.y - 0.12 * side.x);
		// Near by the line between them is a real gap; from afar, where the nets are coarse, it is paint.
		line = lips * smoothstep(0.86, 0.94, vLock.x) * smoothstep(0.0003, 0.0009, px);
		high = 0.01;
		float hole = smoothstep(0.1, 0.34, vLock.y) * smoothstep(1.5925, 1.5965, vRest.y) * front * step(r.y, 1.63);
		c = mix(c, skin * vec3(0.16, 0.06, 0.05), 0.85 * hole);
		skyHere *= 1.0 - 0.6 * hole;
	}
	else if (told) lips *= 0.6;
	float lipstick = man || child ? 0.0 : 0.75 * smoothstep(0.76, 0.8, fract(vSeed * 5.3));
	float grain = flesh3(vec3(r.x * 900.0, r.y * 160.0, 1.0)) - 0.5;
	vec3 bare = told ? c * mix(vec3(0.84, 0.6, 0.6), vec3(0.8, 0.52, 0.54), fract(vSeed * 29.3)) : skin * vec3(0.8, 0.5, 0.48);
	vec3 lip = mix(bare, skin * vec3(0.7, 0.24, 0.26), lipstick) * (1.0 + 0.16 * grain * near);
	c = mix(c, lip, lips * (man ? 0.62 : 0.78) * (old ? 0.75 : 1.0));
	standsOut += lips * near * grain * 0.0003;
	c = mix(c, skin * vec3(0.2, 0.08, 0.07), 0.86 * front * line);
	c = mix(c, skin * vec3(0.12, 0.05, 0.045), 0.62 * near * inOval(side, vec2(0.0068, 1.6138), vec2(0.0036, 0.0014)) * step(r.z, -0.088) * (told ? 0.0 : 1.0));
	if (old) c = aged(c, r, side, front, near);
	gloss = mix(0.64, 0.5, front * max(inOval(side, vec2(0.0, 1.69), vec2(0.035, 0.022)), inOval(side, vec2(0.0, 1.638), vec2(0.011, 0.03))));
	// Where the lips meet they turn inward: no light gets there, and nothing shines.
	float inner = lips * max(smoothstep(0.0036, 0.0012, abs(high)), told ? 0.0 : smoothstep(0.014, 0.021, side.x));
	c *= 1.0 - 0.22 * inner * near;
	gloss = mix(mix(gloss, 0.42 - 0.1 * lipstick, lips), 0.85, inner);
	if (man && !told) c = bearded(c, r, side, hair, lips, px);
	if (told) c = r.z > -0.09 ? mix(scalpPaint(c, vRest, hair, scalpHere(vLock.xy, vRest) + (child ? 0.055 : 0.0), man && !child, px), c, bareEar(vLock.xy, vRest)) : c;
	else if (ear < 0.5 && r.y > 1.62) c = templed(c, r, hair, man && !child, px);
	if (!told) return openMouth(c, r, drawn);
	// Down the throat it becomes the skin of the chest, with nothing of a face in it.
	float face = smoothstep(1.503, 1.55, vRest.y);
	gloss = mix(0.66, gloss, face);
	c = mix(throat, c, face);
	// Last of all, as it grows down over the throat.
	return man && !child ? beardPaint(c, vRest, hair, lips, px) : c;
}
/** An eyeball seen from the front: white that is not white, iris, pupil, the shade of the lid. */
vec3 eyePaint(vec3 r) {
	if (${has(FACE_MARK.measured)}) return ballPaint(r);
	// Eyes rest on a thing for a second or two and jump to the next.
	float beat = floor(uTime / 1.7 + vSeed * 40.0);
	vec2 look = vec2(0.0022, 0.0009) * (vec2(cityHash(vec2(beat, vSeed)), cityHash(vec2(vSeed, beat))) - 0.5);
	float side = r.x > 0.0 ? 1.0 : -1.0;
	vec2 at = vec2(r.x - ${n(EYE[0])} * side, r.y - ${n(EYE[1])}) - look;
	float d = length(at), kind = fract(vSeed * 3.77);
	// Under the paint of an eye lies the skin: fair people have light eyes, dark ones hardly ever.
	vec3 iris = kind < 0.42 || vUnder.g < 0.24 ? vec3(0.07, 0.034, 0.015) : kind < 0.76 ? vec3(0.1, 0.16, 0.21) : kind < 0.9 ? vec3(0.1, 0.11, 0.05) : vec3(0.15, 0.16, 0.16);
	float rays = 0.62 + 0.76 * cityNoise(vec2(atan(at.y, at.x) * 11.0, d * 260.0));
	// Veins at the corners, and the ball turns into its own shade there.
	float rim = smoothstep(0.0055, 0.0125, abs(at.x));
	vec3 c = mix(vec3(0.5, 0.455, 0.425), vec3(0.4, 0.24, 0.2), rim) * (1.0 - 0.3 * rim);
	c = mix(c, iris * rays, smoothstep(0.0062, 0.0055, d));
	c *= 1.0 - 0.65 * smoothstep(0.0044, 0.0057, d) * smoothstep(0.0066, 0.0059, d);
	c = mix(c, vec3(0.005), smoothstep(0.0024, 0.0019, d));
	gloss = 0.08;
	// The ball ends where the lids begin, however a face is pulled.
	float t = (abs(r.x) - 0.0168) / 0.0294;
	float under = lidLine(t, true) - r.y, over_ = r.y - lidLine(t, false);
	if (min(under, over_) < -0.0014) discard;
	return c * (0.32 + 0.68 * smoothstep(-0.0002, 0.0036, under)) * (0.7 + 0.3 * smoothstep(0.0, 0.0012, over_));
}
`;
