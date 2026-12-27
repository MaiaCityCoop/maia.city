// What the ground of the walk looks like, point by point: rolled gravel with a trodden middle and
// loose stones along its edges, leaves and black earth under the trees, bare gravel by the water.
// Grass and herbs come from engine/meadow; `walkGreen` tells how much of a point is theirs.
import { layerOf, lookOf } from '../../materials';
import { PHOTO_GLSL } from '../../materials/shader';
import { HOLES_GLSL } from '../../water/holes';
import { ASIDE } from './land';
import { SIDES } from './sheet';

const [GRAVEL, TAR, EARTH] = [layerOf('gravel'), layerOf('asphalt'), layerOf('plasterRough')];
const JUMP = 'vec2(1.0 / 1024.0)';

export const FLOOR_HEAD = /* glsl */ `
${PHOTO_GLSL}
${HOLES_GLSL}
varying vec4 vFloor;
varying vec4 vHold;
varying float vHalf;
/** Share of the ground under fallen leaves, and their colour. */
uniform float uStrewn;
uniform vec3 uStrewnTone;
float walkGreen = 0.0;
struct WalkFloor { vec3 colour; float rough; vec2 lean; float pool; };
WalkFloor walkFloor = WalkFloor(vec3(0.1), 0.95, vec2(0.0), 0.0);
float ragged(vec2 at) {
	return cityNoise(at * 0.23) * 0.42 + cityNoise(at * 0.81 + 5.0) * 0.33 + cityNoise(at * 2.7 + 9.0) * 0.25;
}
/** Metres to the edge of the path. Between points on both sides of it only the signed distance to
 * its middle runs evenly; where it does not grow metre by metre the points mean different paths. */
float pathEdge(vec2 at) {
	float off = vFloor.x * ${(ASIDE + 2).toFixed(1)} - 2.0, side = (vHold.w * 2.0 - 1.0) * ${SIDES.toFixed(1)};
	vec2 dx = dFdx(at), dy = dFdy(at), ds = vec2(dFdx(side), dFdy(side));
	float whole = dx.x * dy.y - dx.y * dy.x;
	if (abs(whole) < 1e-12) return off;
	float grows = length(vec2(ds.x * dy.y - ds.y * dx.y, ds.y * dx.x - ds.x * dy.x) / whole);
	return grows > 0.6 && grows < 1.3 ? min(off, abs(side) - vHalf) : off;
}
/** Loose stones on the rolled sand, a finger wide and less: pale and dark ones, each with the shadow
 * on its far side. Nobody sees them one by one from some metres off. */
vec3 pebbles(vec2 at, vec3 ground, float much, float px) {
	float seen = smoothstep(0.012, 0.003, px);
	if (seen <= 0.0) return ground;
	for (int i = 0; i < 2; i++) {
		float many = 26.0 + 29.0 * float(i);
		vec2 p = at * many + float(i) * 7.3, cell = floor(p);
		float luck = photoHash(cell + 2.7);
		if (luck > much) continue;
		vec2 q = fract(p) - 0.5 - 0.4 * (vec2(photoHash(cell + 4.1), photoHash(cell + 9.2)) - 0.5);
		float r = 0.16 + 0.2 * photoHash(cell + 1.9), soft_ = 0.04 + px * many;
		float shade = smoothstep(r + 0.1, r - 0.1, length(q - vec2(0.09, 0.07)));
		float stone = smoothstep(r + soft_, r - soft_, length(q * vec2(1.0, 1.25)));
		vec3 tone = mix(vec3(0.17, 0.16, 0.145), vec3(0.42, 0.4, 0.36), photoHash(cell + 6.6));
		ground = mix(ground, ground * 0.5, shade * seen * 0.8);
		ground = mix(ground, tone * (0.85 - 0.9 * dot(q, vec2(0.6, 0.5))), stone * seen);
	}
	return ground;
}
/** Leaves that fell, one by one near the eye and a brown tone far off; how much of a point they hide. */
vec4 fallen(vec2 at, float much, float px) {
	vec4 sum = vec4(uStrewnTone * 0.62, 0.0);
	for (int i = 0; i < 4; i++) {
		float many = 8.0 + 3.0 * float(i);
		vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * at * many + float(i) * 13.7, cell = floor(p);
		if (photoHash(cell + 5.9) > much) continue;
		float a = photoHash(cell + 1.3) * 6.2831853, luck = photoHash(cell + 6.1);
		vec2 q = fract(p) - 0.5 - 0.3 * (vec2(photoHash(cell + 0.3), photoHash(cell + 8.8)) - 0.5);
		q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
		// Widest a third of the way up, with a point at both ends; curled a little, each its own way.
		q.y += (luck - 0.5) * 0.5 * q.x * q.x;
		float shape = abs(q.y) - (0.15 + 0.08 * luck + 0.1 * q.x) * (1.0 - 5.6 * q.x * q.x);
		float one = smoothstep(0.01 + px * many, -0.01 - px * many, shape);
		float lit = (0.78 + 0.22 * smoothstep(0.0, 0.05, abs(q.y))) * (0.86 + 0.4 * q.y);
		vec3 tone = uStrewnTone * mix(vec3(0.42, 0.36, 0.34), vec3(1.3, 1.12, 0.8), luck) * lit;
		sum.rgb = mix(sum.rgb, sum.rgb * 0.55, smoothstep(0.09, -0.01, shape) * (1.0 - one));
		sum = mix(sum, vec4(tone, 1.0), one);
	}
	sum.a = mix(sum.a, min(much * 1.15, 0.94), smoothstep(0.02, 0.07, px));
	return sum;
}
`;

export const FLOOR_COLOUR = /* glsl */ `
{
	vec2 at = vCity.xz;
	float px = length(fwidth(at)) * 0.5;
	float rag = ragged(at), fine = cityNoise(at * 5.7) * 0.6 + cityNoise(at * 15.0) * 0.4;
	// Where the walk ends grass hangs over the kerb, here a hand more and there less.
	if (vHold.x < 0.36 + 0.16 * (fine - 0.5) || inWater(at)) discard;
	float aside = pathEdge(at);
	float wood = vFloor.y, damp = vFloor.w;
	CityPhoto loose = cityPhoto(${EARTH}, at / 1.7, ${JUMP});
	CityPhoto stones = cityPhoto(${GRAVEL}, at / 1.2, ${JUMP});
	vec3 grey = uMean[${GRAVEL}].rgb;

	// Black earth under the trees, with last year's leaves on it all summer long.
	vec3 earth = vec3(0.082, 0.062, 0.041) * mix(vec3(1.0), loose.tone, 1.4) * (0.66 + 0.68 * rag);
	earth = mix(earth, earth * 0.5 + grey * stones.tone * 0.2, smoothstep(0.6, 0.85, fine) * 0.6);
	float lie = clamp(uStrewn * (0.2 + 0.95 * smoothstep(0.1, 0.7, wood)) * (0.55 + 0.9 * rag), 0.0, 0.96);
	// They gather beside the path, where feet and the gardener's broom have pushed them.
	lie = clamp(lie * (1.0 + 0.7 * smoothstep(1.5, 0.3, aside)), 0.0, 0.97);
	vec4 leaves = fallen(at, lie, px);
	vec3 colour = mix(earth, leaves.rgb, leaves.a);
	vec2 lean = loose.lean * 0.9 + stones.lean * 0.25;
	float rough = 0.96;

	// Bare gravel with weeds in it, on the islands and where cars turn.
	float sandy = smoothstep(0.35, 0.65, vHold.y + (rag - 0.5) * 0.5);
	vec3 bare_ = grey * stones.tone * vec3(0.66, 0.65, 0.62) * (0.72 + 0.4 * rag);
	bare_ = mix(bare_, earth * 1.7, smoothstep(0.48, 0.72, fine * 0.5 + rag * 0.5) * 0.6);
	colour = mix(colour, mix(bare_, leaves.rgb, leaves.a * 0.55), sandy);
	lean = mix(lean, stones.lean, sandy);

	// The path: rolled sand and grit, pale where it is dry, its edge eaten by grass and earth.
	float edge = aside + (rag - 0.5) * 0.85 + (fine - 0.5) * 0.3;
	float onWay = smoothstep(0.16, -0.14, edge);
	if (aside < 1.4) {
		CityPhoto grit = cityPhoto(${GRAVEL}, mat2(0.8, 0.6, -0.6, 0.8) * at / 0.52, ${JUMP});
		CityPhoto tar = cityPhoto(${TAR}, at / ${lookOf('asphalt').metres.toFixed(2)}, ${JUMP});
		vec3 pale = vec3(0.296, 0.26, 0.2) * mix(vec3(1.0), grit.tone, 0.75);
		float broad = cityNoise(at * 0.37 + 8.0), spots = cityNoise(at * 1.9 + 3.0);
		pale *= 0.7 + 0.34 * broad + 0.2 * spots + 0.16 * (fine - 0.5);
		pale = mix(pale, pale * vec3(1.12, 1.0, 0.82), smoothstep(0.45, 0.75, cityNoise(at * 0.9 + 17.0)) * 0.6);
		// Trodden dark and smooth in the middle, loose and grey towards the edge.
		float mid = smoothstep(-0.35, -1.1, edge);
		pale = mix(pale * vec3(0.86, 0.85, 0.83), pale, 0.35 + 0.65 * mid);
		pale = mix(pale, earth * 1.9, smoothstep(-0.62, 0.05, edge) * (0.35 + 0.4 * rag));
		pale = mix(pale, pale * vec3(0.8, 0.77, 0.72), 0.55 * wood);
		pale = pebbles(at, pale, mix(0.42, 0.16, mid), px);
		vec3 hard = uMean[${TAR}].rgb * tar.tone * (0.84 + 0.3 * rag);
		hard = mix(hard, earth * 1.6, smoothstep(-0.4, 0.05, edge) * 0.6);
		vec3 way = mix(pale, hard, step(0.5, vFloor.z));
		// Leaves on the path are trodden away in the middle.
		vec4 few = fallen(at + 31.0, lie * (0.1 + 0.5 * smoothstep(-0.9, 0.0, edge)), px);
		way = mix(way, few.rgb * 0.9, few.a);
		// Rain stands in the hollows of a gravel path for a day.
		float hollow = smoothstep(0.6, 0.78, broad * 0.55 + spots * 0.45) * mid;
		walkFloor.pool = hollow * smoothstep(0.45, 0.95, uWet) * onWay * (1.0 - vFloor.z);
		colour = mix(colour, way, onWay);
		lean = mix(lean, mix(grit.lean * 0.55, tar.lean, vFloor.z), onWay);
		rough = mix(rough, 0.92, onWay);
	}
	colour = mix(colour, vec3(0.05, 0.045, 0.036), 0.6 * walkFloor.pool);
	// Under dense crowns less sky reaches the ground than the picture's own shade can know.
	colour *= 1.0 - 0.22 * wood * (1.0 - onWay);
	colour *= 1.0 - 0.35 * damp * smoothstep(0.8, 0.2, rag) * (1.0 - onWay);
	walkFloor.colour = colour;
	walkFloor.lean = lean * (1.0 - walkFloor.pool);
	walkFloor.rough = mix(rough, 0.05, walkFloor.pool);
	// The green the blades grow on, and in the woods the patches of herbs between bare leaves.
	Green grown = greenAt(at);
	float herbs = smoothstep(-0.35, 0.35, grown.edge + (fine - 0.5) * 0.5);
	walkGreen = (1.0 - onWay) * herbs * (1.0 - leaves.a * mix(0.35, 0.8, wood));
	diffuseColor.rgb = max(colour, vec3(0.002));
}
`;

export const FLOOR_ROUGH = /* glsl */ `
	roughnessFactor = clamp(walkFloor.rough, 0.04, 1.0);
`;
export const FLOOR_NORMAL = /* glsl */ `
	normal = cityLean(normal, walkFloor.lean, vCity.xz, -vViewPosition);
`;
