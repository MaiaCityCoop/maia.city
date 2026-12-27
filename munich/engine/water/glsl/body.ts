// What lies under the skin: the bed seen through moving water, the colour deep water takes, light
// that the waves gather into nets on the stones, foam, ice and leaves; and above the waterline the
// bank with its wet edge. Runs inside the material, where vCity and the weather are known.
import { PEBBLES } from '../pictures';

export const BODY_GLSL = /* glsl */ `
uniform sampler2D tPebble, tPebbleShape;
flat varying vec2 vTile;
varying vec2 vLocal;

/** Told once per pixel in the colour step and used by the later steps. */
vec3 waterUp;
float isWater, waterRough, waterFlat, snowHere, wetHere;

/** Stones at a place: colour, and their slopes. Far away they are only their mean. */
vec3 stonesAt(vec2 at, vec2 gx, vec2 gy, out vec2 lean) {
	const float span = ${PEBBLES.toFixed(2)};
	vec3 small = textureGrad(tPebble, at / span, gx / span, gy / span).rgb;
	// The same picture lies there once more, turned and three times the size, as cobbles.
	const mat2 turned_ = mat2(0.8, 0.6, -0.6, 0.8);
	vec2 big = at * turned_ / (span * 2.7);
	vec3 large = textureGrad(tPebble, big, gx * turned_ / (span * 2.7), gy * turned_ / (span * 2.7)).rgb;
	float which = smoothstep(0.38, 0.68, cityNoise(at * 0.23) * 0.6 + cityNoise(at * 0.9) * 0.4);
	vec2 a = textureGrad(tPebbleShape, at / span, gx / span, gy / span).rg;
	vec2 b = textureGrad(tPebbleShape, big, gx / span, gy / span).rg;
	lean = (mix(a, transpose(turned_) * b, which) * 255.0 - 128.0) / 100.0;
	return mix(small, large, which);
}
/** Bright nets of light, where two sets of ripples agree. */
float nets(vec2 at, vec2 flow, vec2 gx, vec2 gy) {
	float a = ripple(at - flow * 0.12 * sin(uTime * 0.9) + uTime * vec2(0.11, 0.07), 1.7, gx, gy).z;
	float b = ripple(at.yx * vec2(1.0, -1.0) - uTime * vec2(0.09, -0.12) + 5.0, 1.3, gx, gy).z;
	float line = max(1.0 - abs(a + b) * 0.75, 0.0);
	return line * line;
}
/** Fallen leaves that drift together: colour, and how much of the pixel they cover. */
vec4 leavesOn(vec2 at, float edge, float pixel) {
	float many = uLeaves * mix(0.16, 0.6, smoothstep(10.0, 0.5, edge)) * smoothstep(0.3, 0.75, cityNoise(at * 0.12 + 3.0) + 0.15);
	if (many < 0.01) return vec4(0.0);
	vec2 p = (at - uBreeze * 0.012 * uTime) * 3.1;
	vec2 cell = floor(p);
	float roll = chance(cell);
	vec2 to = fract(p) - 0.5 - 0.5 * (vec2(chance(cell + 3.1), chance(cell + 7.7)) - 0.5);
	float turn = roll * 40.0;
	to = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * to;
	float shape = smoothstep(0.15, 0.1, length(to * vec2(1.0, 1.9)));
	vec3 colour = mix(vec3(0.42, 0.21, 0.05), vec3(0.5, 0.36, 0.08), chance(cell + 1.3));
	colour = mix(colour, vec3(0.16, 0.09, 0.04), step(0.7, chance(cell + 5.9)));
	float close = smoothstep(0.35, 0.1, pixel * 3.1);
	return vec4(colour, (roll < many ? shape : 0.0) * close + many * 0.07 * (1.0 - close));
}

/** Light swallowed by a metre of water, what it gives back, and how fast it hides the bed. */
void waterKind(float still, float stony, out vec3 swallow, out vec3 own, out float murk) {
	// The Isar is green rather than turquoise: olive where it is dammed, grey-green in the riffles.
	swallow = mix(vec3(0.62, 0.42, 0.56), vec3(0.72, 0.46, 0.95), still);
	own = mix(vec3(0.05, 0.066, 0.042), vec3(0.036, 0.044, 0.021), still);
	murk = 0.85;
	// After a storm it carries ground limestone: a pale grey beige, not the brown of a lowland river.
	swallow = mix(swallow, vec3(1.6, 1.9, 2.6), uBrown * (1.0 - still));
	own = mix(own, vec3(0.25, 0.243, 0.196), uBrown * (1.0 - still));
	murk = mix(murk, 6.0, uBrown * (1.0 - still));
}

/** The bank above the water: turf, gravel or cut stone, dark where the water licks it. */
vec3 bankAt(vec2 at, float high, float stony, float steep, vec2 gx, vec2 gy, out vec2 lean) {
	vec3 stones = stonesAt(at, gx, gy, lean) * vec3(1.1, 1.06, 0.98);
	float patchy = cityNoise(at * 0.8) * 0.6 + cityNoise(at * 3.7) * 0.4;
	// A flood sorts what it carries: sand and silt settle in long tongues between the stones.
	float sand = smoothstep(0.56, 0.7, cityNoise(at * RUNS * vec2(0.05, 0.19) + 11.0) * 0.72 + patchy * 0.28);
	float bare = sand * smoothstep(0.75, 0.35, dot(stones, vec3(0.8)) + 0.2 * cityNoise(at * 9.0));
	stones = mix(stones, vec3(0.345, 0.31, 0.245) * (0.86 + 0.28 * cityNoise(at * 31.0)), bare * 0.85);
	lean *= 1.0 - 0.8 * bare;
	// From some steps away the pebbles melt into one grey. What the eye still sees of a gravel bank
	// is its patches, from a hand to a room in size, and the dark line of twigs the last flood left.
	float pixel = max(length(gx), length(gy));
	float patches = 0.36 * cityNoise(at * 1.1 + 5.0) + 0.34 * cityNoise(at * 3.3)
		+ 0.3 * mix(cityNoise(at * 9.7), 0.5, smoothstep(0.03, 0.12, pixel));
	stones *= 1.0 + (smoothstep(0.3, 0.7, patches) - 0.5) * mix(0.1, 0.5, smoothstep(0.01, 0.05, pixel));
	float twigs = smoothstep(0.045, 0.0, abs(high - 0.3 - (patchy - 0.5) * 0.22)) * smoothstep(0.42, 0.62, cityNoise(at * 5.3 + 60.0));
	stones = mix(stones, vec3(0.105, 0.085, 0.06), twigs * 0.6);
	vec3 turf = mix(vec3(0.09, 0.12, 0.036), vec3(0.155, 0.165, 0.062), patchy);
	turf *= 0.72 + 0.56 * cityNoise(at * 23.0);
	vec3 earth = vec3(0.13, 0.1, 0.066) * (0.75 + 0.5 * patchy);
	turf = mix(earth, turf, smoothstep(0.05, 0.3, high + (patchy - 0.5) * 0.25));
	vec3 cut = vec3(0.3, 0.285, 0.25) * (0.75 + 0.4 * patchy);
	float gravel = smoothstep(0.18, 0.42, stony + (patchy - 0.5) * 0.24);
	// A steep bank is earth and turf, with a few stones at its foot, where the river washes it.
	gravel *= 1.0 - steep * mix(0.75, 1.0, smoothstep(0.1, 0.4, high + (patchy - 0.5) * 0.16)) * smoothstep(0.95, 0.8, stony);
	vec3 colour = mix(turf, stones, gravel);
	// Pioneer weeds settle on the gravel the floods have not reached for a while.
	float weeds = smoothstep(0.62, 0.8, cityNoise(at * 0.35 + 40.0) * 0.6 + patchy * 0.4) * smoothstep(0.35, 0.7, high);
	colour = mix(colour, turf * 1.1, weeds * gravel * 0.75);
	lean *= gravel * (1.0 - 0.7 * weeds);
	float dressed = smoothstep(0.75, 0.95, stony);
	lean *= 1.0 - dressed;
	return mix(colour, cut, dressed);
}

/** Works out one pixel of water or bank. gx, gy: how far the place moves per pixel. */
vec3 waterColour() {
	vec2 at = vCity.xz;
	vec2 gx = dFdx(at), gy = dFdy(at);
	float pixel = max(length(gx), length(gy));
	// Water level with the eye: the next pixel lies behind the horizon, endlessly far or nowhere.
	if (isnan(pixel) || pixel > 60.0) {
		gx = vec2(60.0, 0.0);
		gy = vec2(0.0, 60.0);
		pixel = 60.0;
	}
	vec4 bed = bedAt(vTile.x, vLocal);
	if (bed.z < -0.07) discard;
	vec4 flow = flowAt(vTile.x, vLocal);
	float still = stillness(bed.w);
	// The mean slope of whatever is on top, water or bank, from its neighbours half a metre away.
	vec4 e = bedAt(vTile.x, vLocal + vec2(0.5, 0.0)), w = bedAt(vTile.x, vLocal - vec2(0.5, 0.0));
	vec4 n = bedAt(vTile.x, vLocal - vec2(0.0, 0.5)), s = bedAt(vTile.x, vLocal + vec2(0.0, 0.5));
	vec2 falls = vec2(e.x - w.x, s.x - n.x), rises = falls + vec2(e.y - w.y, s.y - n.y);
	vec3 wave = eisbachWave(at);
	float deep = bed.w * uRise - bed.y + max(wave.x, 0.0);
	vec3 toEye = normalize(cameraPosition - vCity);
	Skin skin = skinAt(at, gx, gy, flow.xy, flow.z, wave.y, still, deep, bed.z);
	skin = withWave(skin, at, wave);
	// Water laps a little up the stones, never twice at the same height.
	float lap = 0.018 * sin(uTime * 1.4 + cityNoise(at * 1.7) * 9.0) * (0.4 + flow.z);
	isWater = smoothstep(-0.006, 0.022 + pixel * 0.04, deep + lap);
	vec2 stoneLean;
	vec3 bank = vec3(0.0);
	stoneLean = vec2(0.0);
	// Open water never shows its bank, and most pixels are open water.
	if (isWater < 1.0) bank = bankAt(at, -deep, flow.w, smoothstep(0.2, 0.5, length(rises)), gx, gy, stoneLean);
	float damp = smoothstep(0.17, 0.03, -deep + (cityNoise(at * 5.0) - 0.5) * 0.09);
	wetHere = max(uWet, damp) * (1.0 - isWater);
	snowHere = uSnow * smoothstep(0.1, 0.3, -deep) * (1.0 - isWater);
	bank *= 1.0 - 0.36 * damp;
	vec3 bankUp = normalize(vec3(-rises.x - stoneLean.x * 0.55, 1.0, -rises.y - stoneLean.y * 0.55));
	waterRough = 0.92;
	waterFlat = 0.0;
	waterUp = bankUp;
	if (isWater <= 0.0) return bank;

	vec2 slope = falls + skin.slope;
	vec3 up = normalize(vec3(-slope.x, 1.0, -slope.y));
	// The eye's ray bends at the skin and meets the bed further on.
	vec3 eased = normalize(vec3(-slope.x * 0.6, 1.0, -slope.y * 0.6));
	vec3 below = refract(-toEye, eased, 0.752);
	float dive = max(-below.y, 0.25);
	vec2 shift = below.xz / dive * min(deep, 1.6);
	vec4 under = bedAt(vTile.x, clamp(vLocal + shift, vec2(-0.9), vec2(32.9)));
	float there = max(under.w * uRise - under.y + max(wave.x, 0.0), 0.0);
	there = mix(deep, there, 0.7);
	vec2 bedPlace = at + below.xz / dive * there;
	vec3 swallow, own;
	float murk;
	waterKind(still, flow.w, swallow, own, murk);
	vec2 lean;
	// Fast water shakes the picture of the bed until only its larger stones remain.
	float shaken = 1.05 + 5.0 * smoothstep(0.1, 0.6, flow.z) * smoothstep(0.1, 0.5, there);
	vec3 stones = stonesAt(bedPlace, gx * shaken, gy * shaken, lean);
	// A brown-green coat grows on stones that never dry; mud covers the bed of a lake.
	float coat = smoothstep(0.03, 0.4, there) * (0.45 + 0.5 * cityNoise(bedPlace * 0.7));
	vec3 bottom = stones * mix(vec3(0.6), vec3(0.47, 0.48, 0.37), coat);
	vec3 mud = vec3(0.17, 0.15, 0.085) * (0.7 + 0.6 * cityNoise(bedPlace * 1.9));
	bottom = mix(mud, bottom, max(smoothstep(0.1, 0.45, flow.w), 1.0 - still) * (1.0 - 0.75 * still));
	float bright = smoothstep(2.4, 0.15, there) * smoothstep(0.12, 0.02, pixel) * smoothstep(0.03, 0.2, there);
	bright *= 1.0 - 0.85 * smoothstep(0.12, 0.45, flow.z);
	bottom *= 1.0 + bright * (nets(bedPlace, flow.xy, gx, gy) * 1.1 - 0.24) * (1.0 - uBrown);
	float path = there * (1.0 / dive + 1.12);
	vec3 seen = bottom * exp(-swallow * path) + own * (1.0 - exp(-murk * path));
	seen = mix(seen, mix(vec3(0.235, 0.29, 0.23), own * 1.25, uBrown), skin.milk * 0.72);
	float foam = skin.foam * (0.62 + 0.38 * skin.bubbles);
	vec3 froth = mix(vec3(0.36, 0.42, 0.37), vec3(0.84, 0.86, 0.85), skin.bubbles) * mix(vec3(1.0), vec3(0.88, 0.8, 0.66), uBrown);
	vec4 leaf = leavesOn(at, bed.z, pixel) * vec4(1.0, 1.0, 1.0, still);
	seen = mix(seen, leaf.rgb, leaf.a);
	seen = mix(seen, froth, foam);
	// Ice grows out from every quiet shore; only a lake closes over.
	float calm = 1.0 - smoothstep(0.3, 1.0, length(flow.xy));
	float reach = uIce * calm * (mix(1.5, 11.0, still) + (cityNoise(at * 0.6) + cityNoise(at * 2.3) * 0.5 - 0.7) * mix(1.4, 5.0, still));
	float ice = uIce > 0.0 ? smoothstep(0.0, 0.12 + pixel, reach - bed.z) : 0.0;
	float cracks = smoothstep(0.03, 0.0, abs(cityNoise(at * 0.9 + 9.0) - 0.5)) * 0.25;
	seen = mix(seen, vec3(0.42, 0.47, 0.49) * (0.8 + 0.3 * cityNoise(at * 1.3)) + cracks, ice * 0.8);
	snowHere = max(snowHere, ice * smoothstep(0.3, 0.9, uSnow) * 0.9);

	float dull = max(foam, max(ice * 0.9, leaf.a));
	waterFlat = isWater * (1.0 - dull);
	waterRough = mix(waterRough, mix(clamp(sqrt(0.003 + skin.lost * 1.6), 0.055, 0.42), mix(0.75, 0.3, ice), dull), isWater);
	up = normalize(mix(up, vec3(0.0, 1.0, 0.0), ice * 0.93));
	waterUp = normalize(mix(bankUp, upright(up, toEye), isWater));
	return mix(bank * (1.0 - 0.3 * damp), seen, isWater);
}
`;
