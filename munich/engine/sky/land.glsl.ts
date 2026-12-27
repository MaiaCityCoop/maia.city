// The country beyond the baked map: suburbs and woods to the horizon, seen only from far off. The
// map's own rim fades into it, so the city runs on instead of ending at a table's edge.
import { type Box, WORLD } from '../../city/geo';

/** Built in full though it lies on the map's rim: the Kleinhesseloher See, the box of lake/place.ts. */
const LAKE: Box = { minX: 1216, minZ: -2880, maxX: 1920, maxZ: -2032 };
/** Metres around it over which the open country comes back. */
const SOFT = 260;

const f = (v: number) => v.toFixed(1);
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** Metres over which each side of the map gives way: the last fifth of them is the rim. Narrow in
 * the south, where the stadium of Giesing stands not far from the edge. */
const SIDE = { west: 2816, east: 2816, north: 2432, south: 1000 } as const;

/** rimOf() of the shader without its ragged edge: 0 inside the map, 1 at its rim. */
export function rimAt(x: number, z: number): number {
	const far =
		1 -
		Math.min(
			(x - WORLD.minX) / SIDE.west,
			(WORLD.maxX - x) / SIDE.east,
			(z - WORLD.minZ) / SIDE.north,
			(WORLD.maxZ - z) / SIDE.south
		);
	const beside = Math.hypot(
		Math.max(LAKE.minX - x, x - LAKE.maxX, 0),
		Math.max(LAKE.minZ - z, z - LAKE.maxZ, 0)
	);
	return smooth(0.8, 0.98, far + 0.02) * smooth(0, SOFT, beside);
}

export const LAND_GLSL = /* glsl */ `
uniform vec3 uLand;
uniform float uWhite;
const float LAND_Y = -6.0;
float landHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float landNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(landHash(i), landHash(i + vec2(1, 0)), f.x),
		mix(landHash(i + vec2(0, 1)), landHash(i + vec2(1, 1)), f.x), f.y);
}
/** Colour of the ground at a place; pixel is how many metres a pixel spans there. */
vec3 landAt(vec2 p, float pixel) {
	float green = landNoise(p / 900.0) * 0.6 + landNoise(p / 260.0) * 0.4;
	float out_ = smoothstep(2500.0, 9000.0, length(p));
	vec3 wood = mix(vec3(0.045, 0.07, 0.03), vec3(0.11, 0.14, 0.055), landNoise(p / 140.0));
	// Streets turn with the quarter; between them houses with red or grey roofs and dark yards.
	float turn = floor(landNoise(p / 1500.0) * 5.0) * 0.4;
	vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p / vec2(26.0, 17.0);
	float kind = landHash(floor(q));
	vec3 roof = kind < 0.42 ? vec3(0.27, 0.12, 0.075) : kind < 0.7 ? vec3(0.2, 0.19, 0.19)
		: kind < 0.85 ? vec3(0.33, 0.3, 0.26) : vec3(0.07, 0.09, 0.045);
	roof *= 0.75 + 0.5 * landHash(floor(q) + 7.0);
	roof = mix(roof, vec3(0.19, 0.155, 0.125), smoothstep(6.0, 30.0, pixel));
	float woods = smoothstep(0.5 - 0.22 * out_, 0.62 - 0.22 * out_, green);
	vec3 colour = mix(roof, wood, woods);
	return mix(colour, vec3(0.74, 0.78, 0.84), uWhite * mix(0.8, 0.35, woods)) * uLand;
}
/** 0 inside the map and at the lake, 1 at the map's rim. */
float rimOf(vec2 p) {
	vec2 before = (p - vec2(${f(WORLD.minX)}, ${f(WORLD.minZ)})) / vec2(${f(SIDE.west)}, ${f(SIDE.north)});
	vec2 behind = (vec2(${f(WORLD.maxX)}, ${f(WORLD.maxZ)}) - p) / vec2(${f(SIDE.east)}, ${f(SIDE.south)});
	vec2 least = min(before, behind);
	float far = 1.0 - min(least.x, least.y);
	float ragged = landNoise(p / 130.0) * 0.12;
	vec2 low = vec2(${f(LAKE.minX)}, ${f(LAKE.minZ)}), high = vec2(${f(LAKE.maxX)}, ${f(LAKE.maxZ)});
	float beside = length(max(max(low - p, p - high), 0.0));
	return smoothstep(0.8, 0.98, far + ragged - 0.04) * smoothstep(0.0, ${f(SOFT)}, beside);
}
/** The ground as it is seen: itself, the open country, or between the two at the rim. */
vec3 pastRim(vec3 ground, vec2 p, float pixel) {
	float rim = rimOf(p);
	if (rim <= 0.0) return ground;
	vec3 land = landAt(p, pixel);
	return rim < 1.0 ? mix(ground, land, rim) : land;
}
`;
