// What the ground at the lake is made of, point by point: mown and trodden lawn, bare earth, fine
// gravel, tar, the wet rim and the bed under the water. All from the photographs of
// engine/materials; where each one lies follows from the plan (plan.ts) and from noise, so no
// border runs along a line.
import { layerOf, lookOf } from '../../materials';
import { PHOTO_GLSL } from '../../materials/shader';
import { PLAN_GLSL } from './plan';
import { RIPPLES, WATER_BODY } from './water.glsl';

const metres = (v: number) => v.toFixed(3);
const GRAVEL = layerOf('gravel');
const TAR = layerOf('asphalt');
const LOOSE = layerOf('plasterRough');

export const GROUND_HEAD = /* glsl */ `
${PHOTO_GLSL}
${PLAN_GLSL}
${WATER_BODY}
${RIPPLES}
/** Share of the ground under leaves. */
uniform float uStrewn;
uniform vec3 uStrewnTone;
struct LakeGround { vec3 colour; float rough; vec2 lean; float wet; };
/** How much of a point is the meadow's (engine/meadow), which draws it instead. */
float lakeGreen = 0.0;
LakeGround lakeGround = LakeGround(vec3(0.1), 0.9, vec2(0.0), 0.0);
vec3 lakeMean(int layer) { return uMean[layer].rgb; }
/** Water drains to hollows of a hand's width; the lawn is worn in patches of some metres. */
float worn(vec2 at) {
	return lakeNoise(at * 0.21) * 0.45 + lakeNoise(at * 0.73 + 5.0) * 0.33 + lakeNoise(at * 2.6 + 9.0) * 0.22;
}
/** Leaves that fell: single ones near, a brown tone far. */
vec4 strewn(vec2 at, float much, float pixel) {
	vec4 sum = vec4(uStrewnTone * 0.7, 0.0);
	for (int i = 0; i < 3; i++) {
		vec2 p = at * (6.5 + 2.1 * float(i)) + float(i) * 13.7, cell = floor(p);
		float dice = lakeHash(cell + 5.9);
		if (dice > much) continue;
		float a = lakeHash(cell + 1.3) * 6.2831853;
		vec2 q = fract(p) - 0.5 - 0.3 * (vec2(lakeHash(cell + 0.3), lakeHash(cell + 8.8)) - 0.5);
		q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
		float shape = abs(q.y) * (2.1 + 2.0 * abs(q.x)) + abs(q.x) * 1.1;
		float one = smoothstep(0.4 + pixel * 3.0, 0.4 - pixel * 3.0, shape);
		float rib = 0.82 + 0.18 * smoothstep(0.0, 0.05, abs(q.y));
		float luck = lakeHash(cell + 6.1);
		sum = mix(sum, vec4(uStrewnTone * mix(vec3(0.5, 0.42, 0.38), vec3(1.35, 1.15, 0.8), luck) * rib, 1.0), one);
	}
	sum.a = mix(sum.a, much * 0.75, smoothstep(0.025, 0.08, pixel));
	return sum;
}
`;

export const GROUND_COLOUR = /* glsl */ `
	{
		vec2 at = vCity.xz;
		float pixel = length(fwidth(at)) * 0.5;
		vec4 here = lakePlan(at);
		float over = vCity.y - LAKE_LEVEL;
		float ragged = worn(at);
		float fine = lakeNoise(at * 5.3) * 0.6 + lakeNoise(at * 14.0) * 0.4;
		// The bed under the ripples swims a little.
		float deep = max(-over, 0.0);
		vec3 lap = deep > 0.0 && deep < 1.6 ? ripples(at, 3.0) : vec3(0.0);
		vec2 seen = at + lap.xy * min(deep, 0.8) * 0.9;

		// Earth: trodden along ways, at the water where the ducks are fed, and in deep shade.
		CityPhoto loose = cityPhoto(${LOOSE}, seen / 1.7, vec2(1.0 / 1024.0));
		CityPhoto stones = cityPhoto(${GRAVEL}, seen / 1.35, vec2(1.0 / 1024.0));
		vec3 earth = vec3(0.105, 0.078, 0.05) * mix(vec3(1.0), loose.tone, 1.3) * (0.75 + 0.5 * ragged);
		earth = mix(earth, earth * 0.35 + lakeMean(${GRAVEL}) * stones.tone * 0.3, smoothstep(0.55, 0.8, fine) * 0.7);
		vec3 colour = earth;
		float rough = 0.95;
		vec2 lean = loose.lean * 0.8 + stones.lean * 0.3;

		// Leaves under the trees all year, over everything in autumn.
		float shade = smoothstep(0.72, 0.98, here.z + (ragged - 0.5) * 0.35);
		float fallen = clamp(uStrewn * (0.12 + 1.1 * smoothstep(0.1, 0.8, here.z)) * (0.45 + ragged)
			+ 0.3 * shade, 0.0, 0.95) * step(0.0, over);
		fallen *= 1.0 - 0.75 * smoothstep(0.3, -0.4, here.y);
		vec4 leaves = strewn(at, fallen, pixel);
		colour = mix(colour, leaves.rgb, leaves.a);

		// Ways: fine gravel rolled hard, pale in the middle, with earth and grass eating its edge.
		float edge = here.y + (ragged - 0.5) * 0.7 + (fine - 0.5) * 0.28;
		float onWay = smoothstep(0.1, -0.12, edge) * step(-0.05, over);
		if (here.y < 1.0) {
			CityPhoto grit = cityPhoto(${GRAVEL}, at / 0.74, vec2(1.0 / 1024.0));
			CityPhoto tar = cityPhoto(${TAR}, at / ${metres(lookOf('asphalt').metres)}, vec2(1.0 / 1024.0));
			vec3 pale = vec3(0.26, 0.226, 0.168) * mix(vec3(1.0), grit.tone, 0.85);
			pale *= 0.86 + 0.2 * lakeNoise(at * 0.6 + 8.0) + 0.1 * (lakeNoise(at * 3.0) - 0.5);
			// Two lines where most feet and wheels go; loose stones gather beside them.
			pale = mix(pale, pale * vec3(0.8, 0.77, 0.73), smoothstep(-0.7, 0.0, edge) * 0.8);
			vec3 dark = lakeMean(${TAR}) * tar.tone * (0.92 + 0.3 * ragged);
			dark = mix(dark, earth * 1.4, smoothstep(-0.35, 0.05, edge) * 0.6);
			float hard = smoothstep(0.7, 0.9, here.w);
			vec3 way = mix(pale, dark, hard);
			// Trodden earth, as in front of a bench: neither rolled nor swept.
			way = mix(way, earth * 1.75, smoothstep(0.25, 0.45, here.w) * smoothstep(0.75, 0.55, here.w));
			way = mix(way, leaves.rgb, leaves.a * 0.8);
			colour = mix(colour, way, onWay);
			rough = mix(rough, 0.93, onWay);
			lean = mix(lean, mix(grit.lean * 0.6, tar.lean, hard), onWay);
		}

		// The rim: wet dark earth and small stones a hand over the water.
		float damp = smoothstep(0.2, 0.02, over + (fine - 0.5) * 0.1) ;
		float rim = smoothstep(0.34, 0.1, over + (fine - 0.5) * 0.16 + (ragged - 0.5) * 0.12);
		vec3 shingle = lakeMean(${GRAVEL}) * stones.tone * vec3(0.62, 0.6, 0.54);
		vec3 mud = mix(vec3(0.085, 0.066, 0.042) * loose.tone, shingle * vec3(0.8, 0.74, 0.62), smoothstep(0.4, 0.62, ragged * 0.6 + fine * 0.4));
		colour = mix(colour, mud, rim * (1.0 - onWay));
		lean = mix(lean, stones.lean * 0.8, rim);

		// The bed: pebbles in pale silt near the edge, algae and old leaves farther out.
		if (over < 0.02) {
			vec3 silt = vec3(0.30, 0.255, 0.155) * mix(vec3(1.0), loose.tone, 0.7);
			vec3 bed = mix(silt, shingle * vec3(1.15, 1.05, 0.8), smoothstep(0.35, 0.7, fine * 0.5 + photoLight(stones.tone) * 0.3));
			bed = mix(bed, vec3(0.075, 0.085, 0.03), smoothstep(0.42, 0.75, lakeNoise(at * 0.5 + 60.0) * 0.6 + ragged * 0.4) * 0.75);
			vec4 sunk = strewn(seen * 0.9 + 50.0, 0.1 + 0.4 * here.z, pixel);
			bed = mix(bed, sunk.rgb * 0.6, sunk.a * 0.85);
			colour = mix(colour, bed, smoothstep(0.02, -0.05, over));
			// Of the light's colour the water takes its share here; how much of the bed shows at all
			// is the water's own business.
			vec3 clear = lakeClear(deep, max(normalize(cameraPosition - vCity).y, 0.05));
			colour *= clear / max(dot(clear, vec3(0.3, 0.5, 0.2)), 1e-3);
			// Light dances on a shallow bed.
			vec2 c = at * 2.1 + lap.xy * 6.0;
			float net = abs(lakeNoise(c + vec2(uTime * 0.35, 0.0)) - lakeNoise(c.yx * 1.15 - vec2(0.0, uTime * 0.4)));
			colour *= 1.0 + 0.3 * smoothstep(0.16, 0.0, net) * smoothstep(0.06, 0.3, deep) * smoothstep(1.2, 0.4, deep);
		}
		colour *= 1.0 - 0.55 * damp * step(0.0, over + 0.02);
		// Leaves lie on the grass; under it everything else ends.
		lakeGreen = (1.0 - onWay) * (1.0 - rim) * step(0.02, over) * (1.0 - leaves.a);
		lakeGround = LakeGround(colour, rough, lean, damp);
		diffuseColor.rgb = max(colour, vec3(0.002));
	}
`;

export const GROUND_ROUGH = /* glsl */ `
	roughnessFactor = clamp(mix(lakeGround.rough, 0.3, lakeGround.wet * 0.8), 0.05, 1.0);
`;
export const GROUND_NORMAL = /* glsl */ `
	normal = cityLean(normal, lakeGround.lean, vCity.xz, -vViewPosition);
`;
