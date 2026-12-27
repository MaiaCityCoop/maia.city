// Cloth: folds that gather where a joint bends and hang where nothing holds them, seams, hems,
// prints and stripes, the wear of denim, soles and laces.
import { LEG_MARK } from '../models/paint';
import { FOLDING } from './folds.glsl';

/** What the blackest dye still sends back. */
export const DYE = 0.03;
export const CLOTH = /* glsl */ `
${FOLDING}
float seam(float d, float wide) { return 1.0 - smoothstep(wide * 0.4, wide, abs(d)); }
/** Two rows of thread beside an edge, dashed where one stands near enough. */
float stitched(float d, float along, float near) {
	return near * max(seam(d, 0.0012), seam(d - 0.005, 0.0012)) * (0.45 + 0.55 * step(0.35, fract(along * 260.0)));
}
/** Something printed, seen from the front in units of its own size: lettering nobody can read,
 * bars, a big round sign. 1 is ink. */
float printed(vec2 q, float which) {
	if (max(abs(q.x), abs(q.y)) > 1.0) return 0.0;
	if (which < 0.45) {
		// Two or three words of upright strokes, each its own height.
		float line = floor((q.y + 1.0) * 1.25);
		vec2 letter = vec2((q.x + 1.0) * (5.0 + 3.0 * line), fract((q.y + 1.0) * 1.25));
		float own = cityHash(vec2(floor(letter.x), line + floor(which * 90.0)));
		float stem = step(0.18, fract(letter.x)) * step(fract(letter.x), 0.42);
		float bar = step(abs(letter.y - 0.25 - 0.5 * own), 0.1) * step(0.18, fract(letter.x)) * step(fract(letter.x), 0.85);
		return max(stem, bar) * step(0.14, letter.y) * step(letter.y, 0.88) * step(0.12, own);
	}
	float d = length(q * vec2(1.0, 0.8));
	// Three bars, each shorter than the one above it.
	if (which < 0.75) return step(abs(q.x), 0.3 + 0.25 * floor((q.y + 1.0) * 1.5)) * step(0.3, fract((q.y + 1.0) * 1.5));
	return step(d, 0.8) * (1.0 - step(abs(q.x + 0.3 * q.y), 0.12)) * (1.0 - step(abs(d - 0.55), 0.05));
}
/** A shop's sign on both broad sides of a paper bag. */
vec3 bagPrint(vec3 paper, vec3 r) {
	vec2 q = vec2(r.z, r.y - 0.5) / vec2(0.1, 0.085);
	float ink = printed(q, fract(vSeed * 71.3)) * step(0.03, abs(r.x + 0.205));
	bool pale = dot(paper, vec3(0.33)) > 0.2;
	vec3 dye = pale ? mix(vec3(0.03), vec3(0.42, 0.03, 0.05), step(0.5, fract(vSeed * 37.1))) : vec3(0.7);
	return mix(paper, dye, 0.9 * ink);
}
/** What is sewn, woven or printed: only on shirts and dresses, not under a coat. */
vec3 patterned(vec3 cloth, vec3 r, vec3 dyed) {
	float kind = fract(vSeed * 13.7);
	bool arm = sleeveHere();
	bool woman = vCode % 2 == 1, dress = (vCode / 2) % 2 == 1;
	// Nobody prints on wool; one pullover in fourteen has rings.
	if (vCode / 256 == 1 && kind > 0.07) return cloth;
	// Every second summer dress is printed; hardly any man wears flowers.
	float large = dress ? mix(0.62, 1.15, fract(vSeed * 6.7)) : 1.25;
	if (dress) kind = kind < 0.42 ? 0.2 : kind < 0.54 ? 0.05 : 0.99;
	else if (!woman && kind > 0.19 && kind < 0.27) kind = 0.3;
	// By its dye, not by the shade of a seam, or that would have dashes of the other colour.
	float white = step(0.25, dot(dyed, vec3(0.33)));
	vec3 other = mix(vec3(0.62, 0.61, 0.58), vec3(0.035, 0.045, 0.08), white);
	if (kind < 0.07) {
		// Rings: narrow dark on white, or the other way round.
		float line = fract(r.y * 46.0), blur = clamp(fwidth(r.y) * 46.0, 0.02, 0.5);
		return mix(cloth, other, smoothstep(0.62 - blur, 0.62 + blur, line) * smoothstep(1.0, 1.0 - blur, line) * 0.9);
	}
	if (kind > 0.1 && kind < 0.17) {
		// Woven straight: the upright lines do not run together at the neck, and go on over the flank.
		float flank = abs(r.x) + 0.8 * (0.1 - abs(r.z)) * smoothstep(0.09, 0.14, abs(r.x)) * smoothstep(1.4, 1.34, r.y);
		vec2 line = step(0.62, fract(vec2(arm ? r.z : flank, r.y) * 26.0));
		return cloth * (1.0 - 0.38 * line.x) * (1.0 - 0.38 * line.y);
	}
	if (kind > 0.19 && kind < 0.27) {
		// Small flowers.
		// The flanks are panels of their own, or the flowers would run out long over the hips.
		bool panel = !arm && abs(r.x) > 1.3 * abs(r.z - 0.01) + 0.03;
		vec2 q = vec2(arm ? r.x + r.z : panel ? r.z + 0.7 * sign(r.x) : r.x, r.y) * 30.0 * large;
		q.y += 0.37 * floor(q.x);
		vec2 cell = floor(q);
		vec2 at = fract(q) - 0.36 - 0.28 * vec2(cityHash(cell), cityHash(cell + 7.0));
		float turn = atan(at.y, at.x) + 6.0 * cityHash(cell + 11.0);
		float petal = (0.21 + 0.055 * sin(turn * 5.0) + 0.1 * cityHash(cell + 5.0)) * step(0.22, cityHash(cell + 17.0));
		vec3 bloom = mix(mix(other, vec3(0.42, 0.15, 0.14), cityHash(cell + 3.0)), cloth, 0.25);
		float soft_ = 0.03 + 30.0 * large * fwidth(r.y);
		cloth = mix(cloth, bloom, smoothstep(petal + soft_, petal - soft_, length(at)));
		return mix(cloth, vec3(0.5, 0.38, 0.14), 0.8 * smoothstep(0.07 + soft_, 0.07 - soft_, length(at)));
	}
	if (kind > 0.33 && kind < 0.38 && !arm && r.z < 0.0 && (vCode / 8) % 2 == 0) {
		// A print on the chest, never across buttons.
		float ink = printed(vec2(r.x, r.y - 1.29) / vec2(0.105, 0.062), fract(vSeed * 71.3));
		return mix(cloth, mix(other, vec3(0.4, 0.06, 0.05), step(0.75, fract(vSeed * 37.1))), 0.85 * ink);
	}
	return cloth;
}
/** The strip of a shirt that is buttoned up: two rows of thread, and a button every nine centimetres. */
vec3 buttoned(vec3 cloth, vec3 r, float near) {
	bool woman = vCode % 2 == 1, tucked = (vCode / 16) % 2 == 1;
	// A polo shirt has two or three buttons and ends its strip below them.
	bool polo = !tucked && fract(vSeed * 53.7) < 0.42;
	float x = r.x - (woman ? -0.002 : 0.002);
	float low = polo ? 1.29 : 0.0;
	float on = step(low, r.y) * step(r.z, 0.0) * step(r.y, 1.475);
	float strip = smoothstep(0.0175, 0.016, abs(x)) * on;
	float edge = seam(x - (woman ? -0.0165 : 0.0165), 0.0022) * on + seam(r.y - low, 0.002) * step(abs(x), 0.0165) * step(r.z, 0.0);
	standsOut += 0.0011 * strip;
	cloth *= 1.0 - 0.42 * edge - 0.13 * near * stitched(abs(x) - 0.011, r.y, near) * on;
	float every = polo ? 0.055 : 0.092;
	vec2 at = vec2(x, (fract((r.y - 1.452) / every + 0.5) - 0.5) * every);
	float d = length(at), button = smoothstep(0.0058, 0.0049, d) * on;
	vec3 horn = dot(cloth, vec3(0.33)) > 0.1 || fract(vSeed * 91.7) < 0.4 ? vec3(0.55, 0.53, 0.49) : cloth * 0.6 + 0.012;
	cloth = mix(cloth, horn * (0.72 + 0.28 * smoothstep(0.0012, 0.002, abs(d - 0.0036))), button);
	cloth *= 1.0 - 0.35 * smoothstep(0.0085, 0.0058, d) * (1.0 - button) * on;
	standsOut += 0.0016 * button;
	return cloth;
}
/** The neck of a shirt without a collar: a ribbed band along its edge, or cut to a point. */
vec3 neckOf(vec3 cloth, vec3 r, float near) {
	bool woman = vCode % 2 == 1;
	vec2 dir = normalize(vec2(r.x, r.z - 0.015));
	float ahead = max(-dir.y, 0.0);
	float dip = pow(max(1.0 - (1.0 - ahead * ahead) / 0.8, 0.0), 0.8);
	float edge = r.y - (woman ? 1.508 - 0.07 * dip : 1.518 - 0.05 * dip);
	float cut = fract(vSeed * 41.7);
	if (r.z < 0.0 && cut < (woman ? 0.45 : 0.12)) {
		float gap = (r.y - (woman ? 1.345 : 1.395)) * 0.62 - abs(r.x);
		float hem_ = seam(gap + 0.013, 0.0022);
		standsOut += 0.0014 * smoothstep(-0.016, -0.013, gap);
		cloth *= 1.0 - 0.3 * hem_ - 0.35 * seam(gap + 0.001, 0.0035);
		return mix(cloth, vUnder * 0.93, smoothstep(0.0, 0.0025, gap));
	}
	float band = smoothstep(-0.02, -0.0185, edge);
	float rib = 0.5 + 0.5 * sin(atan(r.x, -r.z) * 210.0);
	standsOut += 0.0014 * band + 0.0004 * band * rib * near;
	return cloth * (1.0 - 0.38 * seam(edge + 0.0195, 0.0028) + band * near * (0.05 - 0.12 * rib));
}
/** Knitted: ribs at the hem and columns of stitches; a hooded one has cords and a pocket for both hands. */
vec3 knitted(vec3 cloth, vec3 r, float px, float near) {
	float round = sleeveHere() ? atan(abs(r.x) - 0.19, -r.z) * 0.05 : atan(r.x, -r.z) * 0.15;
	float low = sleeveHere() ? 0.0 : smoothstep(0.925, 0.922, r.y);
	float rib = 0.5 + 0.5 * sin(round * 900.0);
	standsOut += near * low * (0.0009 * rib - 0.0014 * smoothstep(0.918, 0.923, r.y));
	cloth *= 1.0 - near * low * 0.16 * (1.0 - rib);
	cloth *= 1.0 + 0.16 * strands(vec2(round * 260.0, r.y * 420.0), px * 420.0) * (1.0 - low);
	// Melange: pale and dark fibres are spun into one thread.
	cloth *= 0.93 + 0.16 * cityNoise(vec2(round * 210.0, r.y * 90.0));
	if (sleeveHere() || r.z > 0.0 || fract(vSeed * 29.3) < 0.4) return cloth;
	vec2 q = vec2(abs(r.x), r.y - 0.94);
	float slant = 0.145 - 0.55 * max(q.y - 0.05, 0.0), in_ = step(q.x, slant) * step(q.y, 0.165) * step(0.0, q.y);
	standsOut += 0.0022 * in_;
	return cloth * (1.0 - 0.4 * near * max(seam(q.x - slant, 0.003) * step(q.y, 0.165) * step(0.0, q.y), seam(q.y - 0.165, 0.003) * step(q.x, slant)));
}
/** Where the pieces of a top are sewn together: over the shoulder and down the side. The armhole
 * needs no paint, there the sleeve really goes into the trunk. */
vec3 sewn(vec3 cloth, vec3 r, float near, bool arm) {
	float over = arm ? 0.0 : seam(r.z + 0.006, 0.0028) * step(1.41, r.y) * step(0.07, abs(r.x));
	float flank = seam(r.z - 0.012, 0.0028) * step(arm ? 2.0 : 0.13, abs(r.x)) * step(r.y, 1.36);
	float inside = arm ? seam(r.z - 0.012, 0.0028) * step(abs(r.x), 0.19) * step(r.y, 1.3) : 0.0;
	float all = max(over, max(flank, inside));
	standsOut -= near * 0.0008 * all;
	return cloth * (1.0 - near * 0.26 * all);
}
/** Hems are turned up and sewn with two rows: a step in the cloth and a dashed line. */
vec3 hemmed(vec3 cloth, float up, float along, float near) {
	standsOut += 0.0011 * smoothstep(0.024, 0.0225, up);
	return cloth * (1.0 - 0.32 * stitched(up - 0.0175, along, near) - 0.2 * near * seam(up - 0.0235, 0.002));
}
/** The cuff of a long sleeve: a double band with a slit and a button on the outside, or knitted ribs. */
vec3 cuffed(vec3 cloth, vec3 r, float near) {
	float up = r.y - 0.948, band = smoothstep(0.001, -0.001, up);
	float round = atan(abs(r.x) - 0.194, -r.z);
	if (fract(vSeed * 47.3) < 0.45) {
		float rib = 0.5 + 0.5 * sin(round * 34.0);
		standsOut += band * near * 0.0006 * rib;
		return cloth * (1.0 - near * band * 0.16 * (1.0 - rib) - 0.25 * near * seam(up, 0.0025));
	}
	vec2 at = vec2((round - 1.9) * 0.034, r.y - 0.92);
	float slit = seam(at.x + 0.011, 0.0018) * step(r.y, 1.02);
	float button = smoothstep(0.0055, 0.0046, length(at));
	standsOut += 0.0012 * band + 0.0014 * button;
	cloth *= 1.0 - 0.35 * near * max(seam(up, 0.0024), slit) - 0.16 * stitched(-up - 0.004, r.z * 1.3 + r.x, near);
	return mix(cloth, cloth * 0.55 + 0.1, button);
}
/** The front of a jacket or a coat: a zip up to the collar, or lapels that open over a shirt. */
vec3 frontPaint(vec3 cloth, vec3 r, float near) {
	int front = vCode / 64;
	bool shut = front % 4 == 0 ? fract(vSeed * 29.3) < 0.55 : front % 2 == 0;
	float low = shut ? 1.405 : 1.19, within = step(low, r.y);
	float gap = (r.y - low) * (shut ? 0.42 : 0.235) - abs(r.x);
	float line = seam(gap + 0.001, 0.006) * within;
	float edge = seam(r.x - (shut ? 0.0 : 0.014), 0.0035) * step(r.y, low);
	vec2 q = vec2(abs(r.x) - 0.115, r.y - (shut ? 1.03 : 0.99));
	if (shut) {
		// Slanting pockets with a flap of their own, and the teeth of the zip.
		float slant = seam(q.x + 0.32 * q.y, 0.0038) * step(abs(q.y), 0.075);
		float teeth = seam(r.x, 0.0042) * step(r.y, low) * (0.4 + 0.6 * step(0.5, fract(r.y * 210.0)));
		float strips = smoothstep(0.021, 0.0195, abs(r.x)) * step(r.y, low);
		standsOut += 0.0016 * strips + 0.0022 * smoothstep(-0.012, -0.0105, q.x + 0.32 * q.y) * step(abs(q.y), 0.075) * step(q.x + 0.32 * q.y, 0.0);
		cloth *= 1.0 - 0.55 * slant - 0.4 * near * seam(abs(r.x) - 0.0205, 0.003) * step(r.y, low);
		cloth = mix(cloth, vec3(fract(vSeed * 77.1) < 0.4 ? 0.3 : 0.035), near * teeth);
	} else {
		float wide = 0.026 + 0.05 * smoothstep(low, 1.38, r.y);
		float lapel = smoothstep(0.003, 0.0, -gap - wide) * step(gap, 0.0) * within * step(r.y, 1.445 + 0.25 * (abs(r.x) - 0.06));
		// The notch where collar and lapel meet.
		cloth *= 1.0 - 0.5 * seam(-gap - wide, 0.0045) * within * step(r.y, 1.445) - 0.45 * line;
		standsOut += 0.0045 * lapel;
		float flap = step(abs(q.x), 0.065) * step(abs(q.y), 0.024);
		cloth *= 1.0 - 0.5 * step(abs(q.x), 0.065) * seam(q.y - 0.024, 0.0034) - 0.32 * step(abs(q.x), 0.065) * seam(q.y + 0.024, 0.0045);
		standsOut += 0.0024 * flap;
		vec2 b = vec2(r.x + 0.004, (fract((r.y - 1.17) / 0.105 + 0.5) - 0.5) * 0.105);
		float button = smoothstep(0.0095, 0.0082, length(b)) * step(r.y, 1.19) * step(0.93, r.y);
		cloth *= 1.0 - 0.5 * edge;
		cloth = mix(cloth, cloth * 0.45 + 0.01, button);
		standsOut += 0.0022 * button - 0.0028 * edge;
	}
	return mix(cloth, vUnder * 0.95, within * smoothstep(0.0, 0.003, gap));
}
/** Down in tubes: they swell between the rows of thread, and the cloth is drawn in along them. */
vec3 quilted(vec3 cloth, vec3 r, float near) {
	float t = (r.y - 0.84) / 0.075 * 3.14159265, tube = abs(sin(t));
	float round = atan(r.x, -r.z);
	float drawn = cityNoise(vec2(round * (sleeveHere() ? 7.0 : 17.0), floor(t / 3.14159265) * 5.0 + r.y * 9.0)) - 0.5;
	standsOut += 0.0052 * pow(tube, 0.75) + near * 0.0035 * drawn * (1.0 - tube);
	skyHere *= 0.8 + 0.2 * smoothstep(0.0, 0.5, tube);
	return cloth * (1.0 - 0.15 * smoothstep(0.14, 0.0, tube));
}
/** The zip of a down jacket under its strip of cloth, slanting pockets, and a smooth band at hem and neck. */
vec3 downFront(vec3 cloth, vec3 r, float near) {
	float ahead = step(r.z, 0.0), strip = smoothstep(0.017, 0.015, abs(r.x)) * ahead;
	float teeth = seam(r.x, 0.0042) * ahead * (0.4 + 0.6 * step(0.5, fract(r.y * 210.0)));
	vec2 q = vec2(abs(r.x) - 0.115, r.y - 1.0);
	float slant = seam(q.x + 0.32 * q.y, 0.004) * step(abs(q.y), 0.07) * ahead;
	standsOut += 0.002 * strip;
	cloth *= 1.0 - near * (0.4 * seam(abs(r.x) - 0.0165, 0.003) * ahead + 0.5 * slant);
	return mix(cloth, vec3(fract(vSeed * 77.1) < 0.3 ? 0.3 : 0.035), near * teeth);
}
vec3 topPaint(vec3 cloth, vec3 r, float px, bool open) {
	bool arm = sleeveHere(), quilt = (vCode / 32) % 2 == 1;
	bool gown = (vCode / 2) % 2 == 1, woman = vCode % 2 == 1;
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	vec3 dyed = cloth;
	cloth = quilt ? quilted(cloth, r, near) : sewn(cloth, r, near, arm);
	if (vLimb.z > 0.5) {
		cloth = patterned(cloth, r, dyed);
		if (arm) {
			bool short_ = (vCode / 8) % 2 == 1;
			cloth = short_ ? hemmed(cloth, r.y - (woman ? 1.29 : 1.235), r.z + r.x, near) : cuffed(cloth, r, near);
			if (vCode / 256 == 1) cloth = knitted(cloth, r, px, near);
		} else {
			bool collar_ = (vCode / 8) % 2 == 1;
			if (collar_) cloth = buttoned(cloth, r, near);
			else if (r.y > 1.3) cloth = neckOf(cloth, r, near);
			if (vCode / 256 == 1) cloth = knitted(cloth, r, px, near);
			else if (!gown && (vCode / 16) % 2 == 0)
				cloth = hemmed(cloth, r.y - (collar_ ? (woman ? 0.86 : 0.85) : woman ? 0.87 : 0.86), r.x + r.z, near);
			// One in three shirts has a pocket on the heart.
			if (collar_ && !woman && fract(vSeed * 61.3) < 0.4 && r.z < 0.0) {
				vec2 q = abs(vec2(r.x + 0.07, r.y - 1.29)) - vec2(0.045, 0.05);
				float d = max(q.x, q.y);
				standsOut += 0.0009 * step(d, 0.0);
				cloth *= 1.0 - 0.3 * near * max(seam(d, 0.0022), 0.6 * stitched(-d - 0.002, r.x + r.y, near));
			}
		}
	}
	if (open && r.z < 0.0) cloth = frontPaint(cloth, r, near);
	if (quilt && !arm) cloth = downFront(cloth, r, near);
	// Knitted cuffs and hems of a jacket that is zipped up; buttons on the cuff of others.
	if (vLimb.z < 0.5 && arm && !quilt) {
		float cuff = seam(r.y - 0.945, 0.003);
		cloth *= 1.0 - 0.35 * near * cuff;
	}
	return cloth;
}
vec3 legPaint(vec3 cloth, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	float x = abs(r.x);
	bool denim = cloth.b > cloth.r * 1.35, thigh = r.y > 0.5;
	vec2 off = vec2(x - 0.09, r.z - 0.004);
	float side = seam(off.y, 0.003) * step(0.02, off.x), inner = seam(off.y, 0.003) * step(off.x, -0.02);
	float front = step(r.z, -0.01);
	float fly = max(seam(x, 0.0025), seam(r.x - 0.03 + 0.12 * max(0.9 - r.y, 0.0), 0.002) * step(0.865, r.y)) * step(0.82, r.y) * front;
	float hip = seam(r.y - 1.0 + 0.62 * (x - 0.085), 0.0034) * front * step(0.075, x) * step(0.93, r.y);
	vec2 q = abs(vec2(x - 0.078, r.y - 0.905)) - vec2(0.056, 0.06 - 0.018 * step(0.0, 0.905 - r.y) * (1.0 - abs(x - 0.078) / 0.056));
	float back = seam(max(q.x, q.y), 0.0026) * step(0.03, r.z);
	float yoke = seam(r.y - 0.985 + 0.16 * (0.1 - x), 0.0026) * step(0.03, r.z) * step(0.8, r.y);
	float band = step(0.985, r.y);
	cloth *= 1.0 - near * (0.4 * side + 0.32 * inner + 0.4 * fly + 0.45 * hip + 0.34 * back + (denim ? 0.3 * yoke : 0.0));
	standsOut += near * 0.0012 * (step(max(q.x, q.y), 0.0) * step(0.03, r.z) + band - side - inner - hip);
	if (denim) {
		float twill = strands(vec2((r.x + r.y) * 700.0, (r.y - r.x + r.z) * 120.0), px * 700.0);
		float slub = strands(vec2(atan(off.x, -off.y) * 90.0, r.y * 9.0), px * 900.0);
		// Rubbed pale on the thigh and the knee, and in whiskers that run from the hip.
		float worn = smoothstep(0.075, 0.0, abs(off.x)) * front * smoothstep(0.38, 0.52, r.y) * smoothstep(0.9, 0.72, r.y);
		float rays = smoothstep(0.55, 0.9, cityNoise(vec2((r.y + 0.55 * x) * 62.0, 3.0 + vSeed * 9.0))) * front * smoothstep(0.78, 0.84, r.y) * smoothstep(0.93, 0.88, r.y);
		float fade = fract(vSeed * 23.1);
		cloth *= 1.0 + 0.3 * twill + 0.16 * slub;
		cloth = mix(cloth, cloth * 1.4 + 0.02, (0.25 + 0.65 * fade) * worn + 0.35 * fade * rays);
		// Yellow thread beside every seam.
		float thread = max(max(stitched(off.y - 0.004, r.y, near) * step(0.02, off.x), stitched(-max(q.x, q.y) - 0.002, r.x + r.y, near) * step(0.03, r.z)),
			max(stitched(r.x - 0.026 + 0.12 * max(0.9 - r.y, 0.0), r.y, near) * step(0.865, r.y) * front, stitched(r.y - 0.991, x, near)));
		cloth = mix(cloth, vec3(0.34, 0.2, 0.075), 0.6 * thread);
	} else if (thigh || fract(vSeed * 9.1) > 0.55) {
		// Pressed trousers have a crease down the front, and one behind.
		float crease = smoothstep(0.016, 0.0, abs(off.x)) * step(0.03, abs(off.y)) * smoothstep(0.84, 0.76, r.y) * step(0.7, fract(vSeed * 9.1));
		standsOut += 0.0012 * crease;
	}
	// A belt through its loops, where the shirt is worn inside; under every other shirt nobody sees it.
	if (r.y > 0.985 && fract(vSeed * 19.9) < 0.75) {
		float loop = step(0.42, abs(fract(atan(r.x, -r.z) * 1.12) - 0.5));
		float buckle = step(abs(r.x), 0.021) * step(r.z, 0.0) * step(0.012, max(abs(r.x), abs(r.y - 1.0) * 1.3));
		vec3 hide = fract(vSeed * 5.3) < 0.55 ? vec3(0.022) : vec3(0.075, 0.035, 0.018);
		cloth = mix(mix(hide, cloth, loop), vec3(0.42), buckle);
		clothy = 0.0;
		gloss = mix(0.55, 0.3, buckle);
	}
	return cloth;
}
/** Trainers with a thick pale sole, plain leather shoes, or boots of suede. */
vec3 shoePaint(vec3 shoe, vec3 r) {
	float light = dot(shoe, vec3(0.33)), kind = fract(vSeed * 17.3);
	bool sport = light > 0.12 || kind > 0.4;
	float x = abs(r.x) - 0.092 + r.z * 0.08, wide = abs(x);
	vec3 c = shoe * (0.9 + 0.2 * cityNoise(r.xz * 90.0));
	float tongue = smoothstep(0.017, 0.015, wide) * step(-0.1, r.z) * step(r.z, -0.015) * step(0.05, r.y);
	float laces = tongue * step(0.42, fract(r.z * 95.0 + 1.2 * wide * 60.0));
	float toe = smoothstep(0.004, 0.0, abs(length(vec2(x, r.z + 0.09)) - 0.042)) * step(r.z, -0.09);
	float panel = seam(r.y - 0.062 - 0.3 * (r.z + 0.02), 0.003) * step(0.022, wide) * step(-0.09, r.z);
	c *= 1.0 - 0.4 * tongue * (1.0 - laces) - 0.35 * toe - 0.3 * panel;
	standsOut += 0.0016 * laces;
	c = mix(c, sport ? mix(vec3(0.6), c, step(0.7, fract(vSeed * 3.7))) : c * 0.7, 0.85 * laces);
	if (sport && kind > 0.72) {
		// A stripe or a hook on the side, as every maker has one.
		float mark = seam(r.y - 0.055 + 0.7 * (r.z + 0.02), 0.011) * step(0.03, wide) * step(abs(r.z + 0.03), 0.032);
		c = mix(c, light > 0.12 ? vec3(0.03, 0.035, 0.05) : vec3(0.6), mark);
	}
	float high = sport ? 0.031 : 0.02;
	float sole = smoothstep(high, high - 0.002, r.y);
	c = mix(c, sport && kind < 0.93 ? vec3(0.52, 0.51, 0.48) : vec3(0.02), sole);
	c = mix(c, c * 0.35, seam(r.y - high, 0.0025));
	gloss = sport ? 0.85 : kind < 0.2 ? 0.38 : 0.7;
	// Dust of the street gets on whatever touches it.
	c = mix(c, vec3(0.16, 0.15, 0.135), 0.35 * smoothstep(0.02, 0.0, r.y));
	skyHere *= mix(1.0, 0.45, smoothstep(0.03, 0.0, r.y));
	return c;
}
/** A skirt: a hem, a waistband and one seam at the side. */
vec3 skirtPaint(vec3 cloth, vec3 r, float px) {
	float near = 1.0 - smoothstep(0.004, 0.012, px);
	float side = seam(r.z - 0.006, 0.003) * step(0.05, abs(r.x));
	standsOut += near * 0.001 * (step(0.985, r.y) - side);
	return hemmed(cloth * (1.0 - 0.3 * near * side), r.y - 0.56, r.x + r.z, near);
}
vec3 clothPaint(vec3 cloth, vec3 r, float px) {
	bool trousers = vPaint > 2.5 && vPaint < 3.9, heavy = vPaint > 11.5 || vLimb.z < 0.5;
	clothy = 1.0;
	gloss = 0.96;
	if (trousers && vCode == ${LEG_MARK.tights}) {
		// Tights are thin where they are stretched: at the knee and the calf skin shines through.
		float thin = 0.5 + 0.5 * cityNoise(r.yx * 30.0 + r.z * 20.0);
		return (cloth * 0.95 + ${DYE}) * (0.94 + 0.12 * thin + 0.1 * strands(r.xy * vec2(900.0, 300.0), px * 900.0));
	}
	float hollow, fold = foldsAt(r, hollow);
	// What it is made of: knitted, woven of thick wool with a nap, twilled, or fine cotton.
	bool knit = !trousers && vCode / 256 == 1, wool = !trousers && (vCode / 64) % 8 == 1;
	float round_ = atan(r.x, -r.z) * 0.14 + r.x * 0.3;
	float weave = strands(r.xy * 480.0 + r.z * 390.0, px * 480.0);
	float worn = cityNoise(r.xy * 8.0 + r.z * 6.0 + vSeed * 7.0) - 0.5;
	// Between the folds cloth is never flat: small dents a finger wide, soft and shallow.
	float dents = cityNoise(vec2(r.x + r.z, r.y * 1.3 - r.z) * 62.0 + vSeed * 11.0)
		+ 0.6 * cityNoise(vec2(r.y - r.x, r.z + r.y) * 97.0 + 5.0);
	float fine = 1.0 - smoothstep(0.003, 0.009, px);
	standsOut = fine * dents * mix(0.00008, 0.00028, fract(vSeed * 3.3)) + weave * 0.00018;
	// No dye is so black that a lit fold does not show: black cotton still sends back a thirtieth.
	cloth = cloth * 0.95 + (vPaint > 11.5 ? 0.034 : ${DYE});
	cloth = !trousers ? topPaint(cloth, r, px, vPaint > 11.5)
		: vCode > 3 ? skirtPaint(cloth, r, px) : legPaint(cloth, r, px);
	if (wool || knit) {
		// Hairs of wool lie in all directions and catch the light one by one.
		float nap = cityNoise(vec2(round_ * 700.0, r.y * 260.0)) + cityNoise(vec2(round_ * 240.0 + r.y * 300.0, r.y * 620.0)) - 1.0;
		float near_ = 1.0 - smoothstep(0.0007, 0.0022, px);
		cloth *= 1.0 + near_ * nap * (wool ? 0.34 : 0.22);
		standsOut += near_ * nap * 0.00022;
	}
	float light_ = 1.0 + 0.12 * weave + 0.05 * worn;
	// Valleys see less sky than ridges, and dye rubs off where cloth stands out.
	skyHere *= 1.0 - 0.26 * smoothstep(0.0, -1.0, hollow) + 0.08 * smoothstep(0.0, 0.8, hollow);
	return cloth * light_ * (1.0 + 0.09 * clamp(hollow, -1.0, 1.0) * (heavy ? 0.7 : 1.0));
}
`;
