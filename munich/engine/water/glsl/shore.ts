// Everything of the bank above the waterline: the Isar's loose gravel with its silt and driftwood
// line, rubble and set blocks where men have built, and grown banks of grass, bare earth and
// fallen leaves. Read by body.ts, which knows how high over the water a pixel lies.
import { BLOCKS } from '../blocks';
import { PEBBLES } from '../pictures';
import { WORN } from '../shore';

/** The picture of the pebbles lies there once more, turned and so many times the size, as cobbles.
 * More than this makes plates of them, and one sees the picture's own points. */
const COBBLES = 1.5;

export const SHORE_GLSL = /* glsl */ `
uniform sampler2D tPebble, tPebbleShape, tBlocks;
/** Living grass and dead, as the year has them, and the share of the ground that lies under leaves. */
uniform vec3 uTurf, uStraw;
uniform float uFallen;

/** Stones at a place: colour, and their slopes. Far away they are only their mean. */
vec3 stonesAt(vec2 at, vec2 gx, vec2 gy, out vec2 lean) {
	const float span = ${PEBBLES.toFixed(2)};
	vec3 small = textureGrad(tPebble, at / span, gx / span, gy / span).rgb;
	const mat2 turned_ = mat2(0.8, 0.6, -0.6, 0.8);
	const float cobbles = ${(PEBBLES * COBBLES).toFixed(2)};
	vec2 big = at * turned_ / cobbles;
	vec3 large = textureGrad(tPebble, big, gx * turned_ / cobbles, gy * turned_ / cobbles).rgb;
	float which = smoothstep(0.38, 0.68, cityNoise(at * 0.23) * 0.6 + cityNoise(at * 0.9) * 0.4);
	vec2 a = textureGrad(tPebbleShape, at / span, gx / span, gy / span).rg;
	vec2 b = textureGrad(tPebbleShape, big, gx / span, gy / span).rg;
	lean = (mix(a, transpose(turned_) * b, which) * 255.0 - 128.0) / 100.0;
	// Closer than the picture knows them stones are rough and speckled.
	float close = smoothstep(0.004, 0.0015, max(length(gx), length(gy)));
	return mix(small, large, which) * (1.0 + close * (0.55 * cityNoise(at * 310.0) + 0.35 * cityNoise(at * 131.0 + 7.0) - 0.45));
}
/** Blocks set by hand: slopes, how pale each is, its height over the mortar. */
vec4 blocksAt(vec2 at, vec2 gx, vec2 gy) {
	const float span = ${BLOCKS.toFixed(2)};
	vec2 bent = at + 0.02 * (vec2(cityNoise(at * 17.0), cityNoise(at * 17.0 + 9.0)) - 0.5);
	return textureGrad(tBlocks, bent / span, gx / span, gy / span);
}
float dressedAt(float stony) { return smoothstep(0.62, 0.78, stony); }
/** Loose rubble, heaped and not set: the long backs of stone in the middle of the river. */
float heapedAt(float stony) { return dressedAt(stony) * smoothstep(0.96, 0.88, stony); }

/** Metres the stones stand over the smooth bed here: this is what frays the line of the water. */
float knobs(vec2 at, float stony, vec2 gx, vec2 gy) {
	float broad = (cityNoise(at * 0.47) - 0.5) * 0.13 + (cityNoise(at * 1.7) - 0.5) * 0.09;
	float set_ = dressedAt(stony);
	float loose = 0.0;
	if (set_ < 1.0) {
		vec2 big = at * mat2(0.8, 0.6, -0.6, 0.8) / ${(PEBBLES * COBBLES).toFixed(2)};
		loose = (textureGrad(tPebbleShape, big, gx / 7.0, gy / 7.0).b - 0.3) * 0.09;
	}
	float laid = 0.0;
	if (set_ > 0.0) laid = (blocksAt(at, gx, gy).a - 0.45) * mix(0.07, 0.24, heapedAt(stony));
	return broad + mix(loose, laid, set_);
}

/** Gravel as the last flood has left it, silt between the stones, twigs along its highest line. */
vec3 gravelAt(vec2 at, float high, float patchy, float pixel, vec2 gx, vec2 gy, out vec2 lean) {
	vec3 stones = stonesAt(at, gx, gy, lean) * vec3(1.16, 1.11, 1.02);
	// A flood sorts what it carries: sand and silt settle in long tongues between the stones.
	float sand = smoothstep(0.54, 0.7, cityNoise(at * RUNS * vec2(0.05, 0.19) + 11.0) * 0.72 + patchy * 0.28);
	float bare = sand * smoothstep(0.75, 0.35, dot(stones, vec3(0.8)) + 0.2 * cityNoise(at * 9.0));
	stones = mix(stones, vec3(0.4, 0.355, 0.28) * (0.86 + 0.28 * cityNoise(at * 31.0)), bare * 0.85);
	lean *= 1.0 - 0.8 * bare;
	// Single stones as large as a fist or a head lie among them, pale ones and dark, and one tells
	// them apart from the other bank.
	for (int i = 0; i < 2; i++) {
		vec2 q = at * mat2(0.94, 0.34, -0.34, 0.94) * (i == 0 ? 1.7 : 3.9) + float(i) * 5.3, cell = floor(q);
		float roll = chance(cell), odd = chance(cell + 3.3);
		vec2 to = fract(q) - 0.5 - 0.44 * (vec2(odd, chance(cell + 6.1)) - 0.5);
		float off = length(to * vec2(1.0, 1.2 + 0.7 * odd)) / (0.13 + 0.15 * roll * roll);
		float there = step(0.45, fract(roll * 7.7)) * smoothstep(0.25, 0.08, pixel * (i == 0 ? 1.0 : 2.2));
		stones *= 1.0 - 0.45 * there * smoothstep(1.45, 0.95, off);
		vec3 own = mix(vec3(0.2, 0.19, 0.175), vec3(0.56, 0.54, 0.49), roll) * (0.8 + 0.4 * cityNoise(at * 23.0));
		stones = mix(stones, own * (1.08 - 0.3 * off * off), there * smoothstep(1.0, 0.86, off));
	}
	// From some steps away the pebbles melt into one grey. What the eye still sees of a gravel bank
	// is its patches, from a hand to a room in size, and the dark line of twigs the last flood left.
	float patches = 0.36 * cityNoise(at * 1.1 + 5.0) + 0.34 * cityNoise(at * 3.3)
		+ 0.3 * mix(cityNoise(at * 9.7), 0.5, smoothstep(0.03, 0.12, pixel));
	stones *= 1.0 + (smoothstep(0.3, 0.7, patches) - 0.5) * mix(0.1, 0.4, smoothstep(0.01, 0.05, pixel));
	float twigs = smoothstep(0.05, 0.0, abs(high - 0.3 - (patchy - 0.5) * 0.22)) * smoothstep(0.42, 0.62, cityNoise(at * 5.3 + 60.0));
	return mix(stones, vec3(0.105, 0.085, 0.06), twigs * 0.6);
}

/** Rough limestone laid by hand. Floods scour some of it white and leave a brown film on the rest. */
vec3 masonryAt(vec2 at, float high, float heaped, float patchy, float pixel, vec2 gx, vec2 gy, out vec2 lean) {
	vec4 b = blocksAt(at, gx, gy);
	float far_ = smoothstep(0.06, 0.4, pixel);
	float block = mix(smoothstep(0.02, 0.16, b.a), 0.62, far_);
	float grain = 0.75 + 0.5 * mix(cityNoise(at * 41.0) * 0.5 + cityNoise(at * 13.0) * 0.5, 0.5, smoothstep(0.02, 0.1, pixel));
	float scoured = smoothstep(0.4, 0.64, cityNoise(at * RUNS * vec2(0.11, 0.24) + 3.0) * 0.62 + cityNoise(at * 0.83) * 0.38);
	scoured = max(scoured, heaped * 0.55);
	// Silt has filled whole stretches up to the tops of the blocks.
	float silt = smoothstep(0.42, 0.66, cityNoise(at * RUNS * vec2(0.16, 0.41) + 50.0) * 0.55 + cityNoise(at * 1.9 + 8.0) * 0.45) * (1.0 - heaped);
	block *= 1.0 - silt * smoothstep(0.95, 0.55, b.a + 0.5 * (cityNoise(at * 7.0) - 0.5));
	vec3 pale = mix(vec3(0.33, 0.305, 0.265), vec3(0.62, 0.585, 0.52), mix(b.b, 0.5, far_ * 0.6));
	vec3 film = mix(vec3(0.27, 0.235, 0.19), vec3(0.36, 0.32, 0.265), b.b);
	vec3 stone = mix(film, pale, scoured * (0.35 + 0.65 * smoothstep(0.25, 0.6, b.b + patchy * 0.5)));
	vec3 mortar = mix(vec3(0.225, 0.198, 0.16), vec3(0.4, 0.37, 0.32), scoured * 0.6);
	mortar *= 0.8 + 0.4 * cityNoise(at * 23.0);
	// Between loose rubble there is no mortar but shadow, and what the river has left in it.
	mortar = mix(mortar, vec3(0.12, 0.105, 0.085), heaped * 0.8);
	vec3 colour = mix(mortar, stone, block) * grain;
	float weeds = smoothstep(0.6, 0.78, cityNoise(at * 0.62 + 20.0) * 0.55 + cityNoise(at * 2.9) * 0.45);
	colour = mix(colour, uTurf * 0.9, weeds * (1.0 - 0.75 * block) * smoothstep(0.25, 0.6, high));
	colour *= mix(1.0, 0.62 + 0.38 * smoothstep(0.0, 0.5, b.a), 1.0 - far_);
	lean = (b.rg * 255.0 - 128.0) / 100.0 * mix(1.1, 1.8, heaped);
	return colour;
}

/** Noise with a depth, for banks so steep that a pattern laid from above would be drawn out. */
float solid(vec3 p) {
	float y = floor(p.y), f = fract(p.y);
	return mix(cityNoise(p.xz + y * vec2(37.2, 17.7)), cityNoise(p.xz + (y + 1.0) * vec2(37.2, 17.7)), f * f * (3.0 - 2.0 * f));
}
/** Grass, straw, trodden earth and fallen leaves of a bank nobody has built. */
vec3 grownAt(vec2 at, float high, float steep, float stony, vec2 rises, float pixel) {
	// Bent a little everywhere, or the two grains lie across each other like the threads of a cloth.
	vec2 bent = at + 0.09 * vec2(cityNoise(at * 5.1), cityNoise(at * 5.1 + 23.0)) + 0.02 * vec2(cityNoise(at * 27.0 + 3.0), cityNoise(at * 27.0 + 41.0));
	vec3 p = vec3(bent.x, high, bent.y);
	const mat3 a = mat3(0.8, 0.0, 0.6, 0.0, 1.0, 0.0, -0.6, 0.0, 0.8), b = mat3(0.28, 0.0, 0.96, 0.0, 1.0, 0.0, -0.96, 0.0, 0.28);
	float wide = cityNoise(at * 0.31), clump = solid(a * p * 1.9), tuft = solid(b * p * 6.1);
	float fine = mix(solid(a * p * 19.0) * 0.6 + solid(b * p * 47.0) * 0.4, 0.5, smoothstep(0.015, 0.07, pixel));
	float dry = smoothstep(0.45, 0.9, wide * 0.4 + clump * 0.35 + fine * 0.35);
	vec3 grass = mix(uTurf, uStraw * 0.8, dry * 0.5);
	grass *= 0.42 + 0.44 * clump + 0.3 * tuft + 0.55 * (fine - 0.3);
	vec3 earth = mix(vec3(0.105, 0.083, 0.058), vec3(0.27, 0.222, 0.16), tuft * 0.45 + fine * 0.55);
	// Where the bank runs out flat the floods have left sand on it.
	earth = mix(earth * 1.5, earth, max(steep, smoothstep(0.5, 1.1, high)));
	// Small stones and dead stalks lie on it, and here and there a patch of moss.
	float crumbs = smoothstep(0.62, 0.8, solid(b * p * 23.0) * 0.6 + tuft * 0.4) * (1.0 - smoothstep(0.02, 0.08, pixel));
	earth = mix(earth, vec3(0.34, 0.3, 0.23), crumbs * 0.6);
	earth = mix(earth, uTurf * 0.7, smoothstep(0.55, 0.75, clump * 0.5 + cityNoise(at * 0.9 + 30.0) * 0.5) * 0.6);
	// The water gnaws at the foot; further up feet and dogs have worn some places through.
	float washed = smoothstep(0.16, -0.1, high - 0.2 - (clump - 0.5) * 0.5 - (tuft - 0.5) * 0.3 - (wide - 0.5) * 0.5);
	float worn = smoothstep(0.02, ${WORN.toFixed(2)}, stony) * (0.55 + 0.6 * tuft);
	float bare = clamp(max(washed, worn) + 0.25 * steep * (tuft - 0.5), 0.0, 1.0);
	vec3 colour = mix(grass, earth, smoothstep(0.3, 0.6, bare + (fine - 0.5) * 0.5));
	// Leaves, thickest under the trees and where the slope holds them.
	float many = clamp(uFallen * mix(1.0, 3.6, wide * 0.6 + clump * 0.4) - 0.09, 0.0, 0.8);
	vec2 flat_ = abs(rises.x) > 1.2 && abs(rises.x) > abs(rises.y) ? vec2(at.y, high) : abs(rises.y) > 1.2 ? vec2(at.x, high) : at;
	vec3 litter = colour;
	// Two layers of them, each leaf turned its own way; the lower ones have gone brown.
	for (int i = 0; i < 2; i++) {
		vec2 q = flat_ * (i == 0 ? 13.0 : 10.0) + float(i) * 7.3;
		vec2 cell = floor(q);
		float roll = chance(cell), turn = roll * 57.0;
		vec2 to = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (fract(q) - 0.5 - 0.3 * (vec2(chance(cell + 1.7), chance(cell + 5.1)) - 0.5));
		// Pointed at both ends, curled to one side, no two of one size; few are still yellow.
		to *= 1.2 + 1.5 * chance(cell + 8.3);
		to.y += (roll - 0.5) * 1.1 * to.x * to.x;
		float broad = (0.3 - 1.25 * to.x * to.x) * (0.6 + 0.6 * chance(cell + 4.4));
		float leaf = step(chance(cell + 2.9), many) * smoothstep(-0.02, 0.03 + pixel * 4.0, broad - abs(to.y));
		vec3 tint = i == 0 ? mix(vec3(0.13, 0.08, 0.042), vec3(0.27, 0.175, 0.09), roll) : mix(vec3(0.24, 0.13, 0.045), vec3(0.45, 0.3, 0.085), roll * roll);
		// One half lies in its own shade.
		litter = mix(litter, tint * (0.75 + 0.4 * fine) * (to.y > 0.0 ? 1.0 : 0.72), leaf);
	}
	return mix(litter, mix(colour, vec3(0.3, 0.19, 0.075), many * 0.75), smoothstep(0.02, 0.07, pixel));
}

/** The bank above the water. steep: 1 where it rises faster than one can walk up. */
vec3 bankAt(vec2 at, float high, float stony, vec2 rises, vec2 gx, vec2 gy, out vec2 lean) {
	float slope = length(rises), steep = smoothstep(0.2, 0.5, slope);
	float pixel = max(length(gx), length(gy));
	float patchy = cityNoise(at * 0.8) * 0.6 + cityNoise(at * 3.7) * 0.4;
	float dressed = dressedAt(stony);
	float gravel = smoothstep(0.18, 0.42, stony + (patchy - 0.5) * 0.24);
	// A steep bank is earth and turf, with a few stones at its foot, where the river washes it.
	gravel *= 1.0 - steep * mix(0.6, 1.0, smoothstep(0.05, 0.3, high + (patchy - 0.5) * 0.3)) * (1.0 - dressed);
	vec3 colour = vec3(0.0);
	lean = vec2(0.0);
	if (dressed < 1.0) {
		vec3 grown = gravel < 1.0 || high > 0.3 ? grownAt(at, high, steep, stony, rises, pixel) : vec3(0.0);
		vec3 stones = gravelAt(at, high, patchy, pixel, gx, gy, lean);
		// Pioneer weeds settle on the gravel the floods have not reached for a while.
		float weeds = smoothstep(0.62, 0.8, cityNoise(at * 0.35 + 40.0) * 0.6 + patchy * 0.4) * smoothstep(0.35, 0.7, high);
		colour = mix(grown, stones, gravel * (1.0 - 0.75 * weeds));
		lean *= gravel * (1.0 - 0.7 * weeds);
	}
	if (dressed > 0.0) {
		vec2 blockLean;
		float heaped = heapedAt(stony);
		vec3 built = masonryAt(at, high, heaped, patchy, pixel, gx, gy, blockLean);
		if (heaped > 0.0) {
			// Smaller stones fill the gaps of the rubble, packed by a hundred floods.
			const mat2 askew = mat2(0.94, 0.34, -0.34, 0.94) * 1.9;
			vec2 fillLean;
			vec3 fill = masonryAt(askew * at, high, 1.0, patchy, pixel, askew * gx, askew * gy, fillLean);
			built = mix(built, fill, heaped);
			blockLean = mix(blockLean, fillLean * askew / 1.9, heaped);
		}
		colour = mix(colour, built, dressed);
		lean = mix(lean, blockLean, dressed);
	}
	return colour;
}
`;
