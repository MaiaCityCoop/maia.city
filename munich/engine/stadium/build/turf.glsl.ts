// The level ground of the stadium in one shader: the pitch with its lines, stripes and worn places,
// the path around it, asphalt and slabs up to the street. Told in the stadium's own metres.
import { PITCH, TURN } from '../plan/frame';

const f = (v: number) => v.toFixed(3);
const { grass, box, small, spot, circle, corner, line, stripe } = PITCH;
const [HX, HZ] = [PITCH.long / 2, PITCH.wide / 2];

/** Lines and stripes, for the ground and for every blade that grows on it. */
export const MARKS = /* glsl */ `
/** Metres from the nearest edge of a box, negative inside. */
float boxAway(vec2 p, vec2 half_) {
	vec2 d = abs(p) - half_;
	return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
/** Metres from the middle of the nearest white line. */
float lineAway(vec2 p) {
	vec2 q = vec2(abs(p.x), abs(p.y));
	float best = abs(boxAway(p, vec2(${f(HX - line / 2)}, ${f(HZ - line / 2)})));
	if (q.y < ${f(HZ)}) best = min(best, abs(p.x));
	float r = length(p);
	best = min(best, abs(r - ${f(circle)}));
	best = min(best, max(r - 0.11, 0.0));
	if (q.x < ${f(HX)}) {
		vec2 g = vec2(${f(HX)} - q.x, q.y);
		best = min(best, abs(boxAway(g, vec2(${f(box.deep)}, ${f(box.wide / 2)}))) + step(g.x, 0.0));
		best = min(best, abs(boxAway(g, vec2(${f(small.deep)}, ${f(small.wide / 2)}))));
		float penalty = length(g - vec2(${f(spot)}, 0.0));
		best = min(best, max(penalty - 0.11, 0.0));
		if (g.x > ${f(box.deep)}) best = min(best, abs(penalty - ${f(circle)}));
		if (q.y < ${f(HZ)}) best = min(best, abs(length(vec2(g.x, ${f(HZ)} - q.y)) - ${f(corner)}));
	}
	return best;
}
/** 1 where the mower drove one way, -1 where it came back; \`fray\` shifts the border a little. */
float mownAt(float x, float fray) {
	float laid = mod(floor(x / ${f(stripe)}), 2.0) < 0.5 ? 1.0 : -1.0;
	float in_ = abs(fract(x / ${f(stripe)}) - 0.5) * 2.0;
	return laid * smoothstep(1.0, 0.94, in_ + fray);
}
/** How much one looks along the mower's way: 1 with it, -1 against it. */
float mownWay(vec3 city) {
	vec2 ahead = -normalize(cameraPosition.xz - city.xz + 1e-3);
	return dot(ahead, vec2(${f(-Math.sin(TURN))}, ${f(Math.cos(TURN))}));
}`;

export const TURF_HEAD = /* glsl */ `
varying vec3 vHere;
uniform vec3 uGrass, uStraw;
uniform float uFrost, uMud;
float highMm, metal_;
${MARKS}
/** 0 fresh, 1 bare earth: where goalkeepers stand, where teams warm up, where linesmen run. */
float worn(vec2 p) {
	vec2 g = vec2(${f(HX)} - abs(p.x), abs(p.y));
	float mouth = 1.0 - smoothstep(0.2, 1.0, length((g - vec2(1.6, 0.0)) / vec2(3.6, 5.2)));
	float keeper = 1.0 - smoothstep(0.1, 1.0, length((g - vec2(5.2, 0.0)) / vec2(2.4, 2.8)));
	float shot = 1.0 - smoothstep(0.0, 1.0, length((g - vec2(${f(spot)}, 0.0)) / vec2(1.0, 0.8)));
	float middle = 1.0 - smoothstep(0.0, 1.0, length(p / vec2(2.2, 2.2)));
	float along = exp(-pow((abs(p.y) - ${f(HZ + 0.75)}) / 0.5, 2.0)) * smoothstep(${f(HX)}, 0.0, p.x * sign(p.y));
	float warm = exp(-pow((p.y - ${f(HZ + 3.2)}) / 1.3, 2.0)) * smoothstep(34.0, 26.0, abs(p.x - 7.0));
	return max(max(mouth, 0.72 * keeper), max(max(0.62 * shot, 0.5 * middle), max(0.5 * along, 0.6 * warm)));
}`;

const GRASS = /* glsl */ `
	vec2 p = here.xz;
	float a = cityNoise(p * 0.21), b = cityNoise(mat2(0.8, 0.6, -0.6, 0.8) * p * 0.9);
	float c = cityNoise(p * 4.1), d = cityNoise(p * vec2(19.0, 13.0));
	float bit = cityNoise(p * vec2(61.0, 47.0)) * 0.6 + cityNoise(p * vec2(133.0, 121.0)) * 0.4;
	vec3 leaf = uGrass * (0.86 + 0.16 * a + 0.16 * b);
	leaf = mix(leaf, uGrass * vec3(1.32, 1.1, 0.9), 0.5 * smoothstep(0.45, 0.8, c * 0.4 + b * 0.6));
	leaf *= 1.0 + 0.3 * (c - 0.5) * smoothstep(0.35, 0.05, footprint) + 0.42 * (d - 0.5) * smoothstep(0.07, 0.01, footprint);
	leaf *= 1.0 + 0.8 * (bit - 0.5) * smoothstep(0.02, 0.003, footprint);
	// The mower drives to and fro across the pitch: laid away from the eye the grass shines.
	float laid = mownAt(p.x, 0.05 * (c - 0.5));
	float along_ = mownWay(vCity);
	float mown = 1.0 - smoothstep(0.0, 0.4, boxAway(p, vec2(${f(HX + 1.6)}, ${f(HZ + 1.6)})));
	leaf *= 1.0 + laid * mown * (0.075 + 0.16 * along_);
	float wear = worn(p) * (0.72 + 0.5 * b);
	float hold = c * 0.35 + d * 0.3 + b * 0.35;
	// In summer the mouth of a goal is thin and pale; bare earth comes with the wet months.
	float bare_ = smoothstep(-0.16, 0.2, wear - 0.38 - 0.5 * hold - 0.6 * (1.0 - uMud));
	vec3 earth = vec3(0.16, 0.115, 0.072) * (0.7 + 0.5 * c + 0.35 * (d - 0.5));
	leaf = mix(leaf, uStraw, 0.5 * smoothstep(0.12, 0.7, wear) * (0.4 + 0.8 * d) * (0.5 + 0.5 * hold));
	// No lawn is one green: greyer grass in broad flecks, dry ones, and seed that came up late.
	float dry = smoothstep(0.5, 0.86, cityNoise(p * vec2(0.13, 0.17) + 7.0) * 0.6 + b * 0.4);
	leaf = mix(leaf, mix(leaf, vec3(dot(leaf, vec3(0.3, 0.6, 0.1))) * vec3(1.2, 1.12, 0.72), 0.55), 0.35 + 0.5 * dry);
	diffuseColor.rgb = mix(leaf, earth, bare_ * 0.9);
	// Holes that studs tore out, trodden in again.
	float torn = step(0.93, cityHash(floor(p / 0.6) + 2.0)) * (1.0 - smoothstep(0.03, 0.09, length(fract(p / 0.6) - 0.5) * 0.6 + 0.05 * (d - 0.5)));
	diffuseColor.rgb = mix(diffuseColor.rgb, earth, torn * 0.7);
	// Chalk on leaves: its edge frays by a finger, and boots carry it off.
	float away = lineAway(p) + (d - 0.5) * 0.035 + (bit - 0.5) * 0.03 * smoothstep(0.02, 0.004, footprint);
	float white = 1.0 - smoothstep(${f(line / 2)} - 0.012, ${f(line / 2)} + 0.02 + footprint * 0.5, away);
	white *= min(1.0, ${f(line)} / max(footprint, 0.001));
	white *= 0.9 - 0.45 * smoothstep(0.35, 0.95, wear + 0.4 * (c - 0.5)) - 0.18 * bit;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.74, 0.7), clamp(white, 0.0, 1.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.61, 0.67), uFrost * 0.35);
	highMm = (d * 0.5 + bit * 0.5) * 9.0;
	rough_ = 0.9;`;

const PAVED = /* glsl */ `
	vec2 p = here.xz;
	float broad = cityNoise(p * 0.23), mid = cityNoise(p * 1.7);
	float grit = cityNoise(p * 61.0) * 0.5 + cityNoise(p * 137.0) * 0.5;
	bool street = p.y > 62.2;
	// Setts under the ticket hatches, moss between them where nobody queues.
	bool setts = p.x > 83.4 && p.x < 85.9 && p.y > -36.6 && p.y < -0.4;
	vec3 tar = vec3(0.15, 0.146, 0.14) * (0.8 + 0.3 * broad + 0.16 * (mid - 0.5));
	vec2 patch_ = floor(vec2(p.x / 6.7, p.y / 3.1));
	float mended = step(0.82, cityHash(patch_ + 3.0));
	tar *= 1.0 - 0.16 * mended;
	vec2 rim = vec2(fract(p.x / 6.7) * 6.7, fract(p.y / 3.1) * 3.1);
	float seam = min(min(rim.x, 6.7 - rim.x), min(rim.y, 3.1 - rim.y));
	tar *= 1.0 - 0.4 * mended * (1.0 - smoothstep(0.01, 0.04 + footprint, seam));
	float crack = abs(cityNoise(p * 0.7 + 4.0 * cityNoise(p * 0.3)) - 0.5);
	tar *= 1.0 - 0.45 * near_ * (1.0 - smoothstep(0.002, 0.006 + footprint * 0.3, crack));
	tar *= 1.0 + 0.5 * (grit - 0.5) * near_;
	vec2 gum = p / 0.5;
	vec2 off = fract(gum) - 0.25 - 0.5 * vec2(cityHash(floor(gum)), cityHash(floor(gum) + 9.0));
	tar *= 1.0 - 0.3 * near_ * (1.0 - smoothstep(0.03, 0.05, length(off))) * step(0.6, cityHash(floor(gum) + 5.0));
	diffuseColor.rgb = tar;
	highMm = grit * 2.0;
	rough_ = 0.88;
	float field = boxAway(p - vec2(${f((grass.minX + grass.maxX) / 2)}, ${f((grass.minZ + grass.maxZ) / 2)}), vec2(${f((grass.maxX - grass.minX) / 2)}, ${f((grass.maxZ - grass.minZ) / 2)}));
	if (field < 0.12) {
		// A kerb of concrete keeps the grass from the path.
		diffuseColor.rgb = vec3(0.36, 0.35, 0.33) * (0.7 + 0.4 * mid) * (1.0 - 0.5 * smoothstep(0.46, 0.5, abs(fract((p.x + p.y)) - 0.5)));
	} else if (field < 3.2) {
		// The old cinder track, red and trampled, half grown over at its rim.
		vec3 cinder = vec3(0.24, 0.112, 0.074) * (0.7 + 0.4 * broad + 0.34 * mid) * (1.0 + 0.5 * (grit - 0.5) * near_);
		float left = smoothstep(3.2, 2.7, field + (mid - 0.5) * 0.7);
		diffuseColor.rgb = mix(diffuseColor.rgb, cinder, left);
		float weeds = smoothstep(0.62, 0.8, cityNoise(p * 2.7) * 0.6 + cityNoise(p * 9.0) * 0.4 + 0.24 * smoothstep(0.6, 0.12, field));
		diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * (0.7 + 0.5 * mid), weeds * 0.8);
	} else if (setts) {
		vec2 row = p.yx / vec2(0.115, 0.1);
		row.x += 0.5 * mod(floor(row.y), 2.0) + 0.16 * cityHash(vec2(floor(row.y), 7.0));
		vec2 from_ = abs(fract(row) - 0.5);
		float joint = smoothstep(0.38, 0.47, max(from_.x, from_.y) + 0.12 * (grit - 0.5)) * (1.0 - smoothstep(0.012, 0.05, footprint));
		diffuseColor.rgb = vec3(0.2, 0.19, 0.178) * (0.62 + 0.6 * cityHash(floor(row) + 5.0) + 0.2 * broad);
		float moss = smoothstep(0.4, 0.75, mid * 0.6 + broad * 0.4);
		diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05, 0.045, 0.036), vec3(0.055, 0.085, 0.02), moss), joint * 0.9);
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.08, 0.025), 0.3 * moss);
		highMm = grit * 1.5 - 7.0 * joint;
	} else if (street) {
		vec2 slab = p / vec2(0.5) + vec2(0.0, 0.5 * mod(floor(p.x / 0.5), 2.0));
		vec2 in_ = abs(fract(slab) - 0.5) * 0.5;
		float gap = smoothstep(0.24 - footprint * 0.5, 0.247, max(in_.x, in_.y)) * (1.0 - smoothstep(0.03, 0.12, footprint));
		diffuseColor.rgb = vec3(0.3, 0.292, 0.275) * (0.72 + 0.24 * broad + 0.24 * cityHash(floor(slab) + 3.0)) * (1.0 - 0.5 * gap);
		highMm -= 3.0 * gap;
	}`;

export const TURF_COLOUR = /* glsl */ `
vec3 here = vHere;
float footprint = max(length(dFdx(here.xz)), length(dFdy(here.xz)));
float near_ = 1.0 - smoothstep(0.004, 0.02, footprint);
float rough_ = 0.9;
highMm = 0.0;
metal_ = 0.0;
bool green_ = here.x > ${f(grass.minX)} && here.x < ${f(grass.maxX)} && here.z > ${f(grass.minZ)} && here.z < ${f(grass.maxZ)};
if (green_) {${GRASS}
} else {${PAVED}
}`;
