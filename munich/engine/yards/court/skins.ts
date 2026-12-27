// The three materials of all yards: solid things of whatever stuff, leaves and cloth that move in
// the wind, and the paving. Each is one program, however many yards are near.
import { DoubleSide, MeshStandardMaterial, type WebGLRenderer } from 'three';
import type { Season } from '../../../film/types';
import { layerOf, lookOf, loadPhotos, NAMES, photos } from '../../materials';
import { PHOTO_GLSL } from '../../materials/shader';
import { weathered, type Weathering } from '../../surface';
import { MIRROR, PANES } from './panes.glsl';
import { PAVE } from './pave.glsl';

/** What the year does to a yard, the same for all three. */
export const year = {
	/** 1 while what sheds its leaves has them, and how red they are. */
	uLeafy: { value: 1 },
	uRed: { value: 0 },
	/** Leaves lying about, 0 to 1. */
	uFallen: { value: 0 },
	/** Snow as deep as it lies where the sun does not come. */
	uYardSnow: { value: 0 }
};
const YEAR: Record<Season, readonly [leafy: number, red: number, fallen: number]> = {
	spring: [0.75, 0, 0.05],
	summer: [1, 0, 0.03],
	autumn: [0.85, 1, 1],
	winter: [0, 1, 0.3]
};
/** Snow stays in a yard when the street beside it is wet already. */
export const lies = (snow: number) => (snow > 0 ? Math.min(snow ** 0.5 * 1.1, 1) : 0);
export function turnYear(season: Season, snow: number): void {
	const [leafy, red, fallen] = YEAR[season];
	year.uLeafy.value = leafy;
	year.uRed.value = red;
	year.uFallen.value = fallen;
	year.uYardSnow.value = lies(snow);
}

const JUMP = NAMES.map((n) => lookOf(n).jump ?? [1, 1]);
const n2 = (v: number) => v.toFixed(5);
export const JUMPS = `const vec2 yardJump[${NAMES.length}] = vec2[${NAMES.length}](${JUMP.map(([a, b]) => `vec2(${n2(a)}, ${n2(b)})`).join(', ')});`;

const NAMES_OF = {
	vertex: (names: string) => names.replaceAll('varying', 'out'),
	fragment: (names: string) => names.replaceAll('varying', 'in')
};
type Code = {
	/** Declared in both shaders. */
	names: string;
	attributes: string;
	/** After begin_vertex. */
	vertex: string;
	weather: Weathering;
	/** After the normal is known, and after the light is. */
	normal?: string;
	light?: string;
};

/** A weathered material with attributes of its own and the city's pictures at hand. */
function made(m: MeshStandardMaterial, key: string, code: Code): MeshStandardMaterial {
	weathered(m, code.weather);
	const before = m.onBeforeCompile;
	m.onBeforeCompile = (shader, renderer: WebGLRenderer | undefined) => {
		before.call(m, shader, renderer as WebGLRenderer);
		Object.assign(shader.uniforms, photos, year, { uSnow: year.uYardSnow });
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>\nuniform float uTime, uLeafy, uSnow;\nuniform vec2 uWind;\n${code.attributes}\n${NAMES_OF.vertex(code.names)}`
			)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${code.vertex}`);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>\nuniform float uLeafy, uRed, uFallen;\n${NAMES_OF.fragment(code.names)}\n${PHOTO_GLSL}\n${JUMPS}`
			)
			.replace(
				'#include <normal_fragment_maps>',
				`#include <normal_fragment_maps>\n${code.normal ?? ''}`
			)
			.replace(
				'#include <lights_fragment_end>',
				`#include <lights_fragment_end>\n${code.light ?? ''}`
			);
		if (renderer) void loadPhotos(renderer);
	};
	m.customProgramCacheKey = () => `yard ${key}`;
	return m;
}

/** Wood, iron, paint, glass, snow: the corner's own numbers say which (heap.ts). */
export const solidSkin = (): MeshStandardMaterial =>
	made(new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), 'solid', {
		names: 'varying vec2 vYardAt;\nvarying vec4 vSkin;',
		attributes: 'attribute vec4 aSkin;',
		// Snow is built as thick as it gets, and sinks to what has fallen.
		vertex: `vYardAt = uv;
			vSkin = aSkin;
			if (aSkin.x < -1.5 && aSkin.x > -2.5)
				transformed.y -= uv.y * (1.0 - clamp(uSnow * 1.25, 0.0, 1.0));`,
		weather: {
			...{ soak: 0.25, film: 0.18 },
			head: PANES,
			colour: /* glsl */ `
				CityPhoto photo = CityPhoto(vec3(1.0), 1.0, vec2(0.0));
				int stuff = int(floor(vSkin.x + 0.5));
				bool snows = stuff == -2, pane = stuff < -2;
				if (snows && uSnow < 0.03) discard;
				if (stuff >= 0) photo = cityPhoto(stuff, vYardAt / photoMetres[stuff], yardJump[stuff]);
				diffuseColor.rgb *= photo.tone;
				// Dust in the lee, and rust or dirt that rain has brought down.
				float worn = cityNoise(vCity.xz * 2.3 + vCity.y * 1.7) * 0.6 + cityNoise(vCity.xz * 11.0 + vCity.y * 7.0) * 0.4;
				diffuseColor.rgb *= 0.82 + 0.3 * worn;
				diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(-0.6, 0.4, normalize(vUpward).y));
				if (stuff == -3) diffuseColor.rgb = yardShaft(vYardAt, vSkin.y, vSkin.w);
				if (snows) diffuseColor.rgb = vec3(0.8, 0.84, 0.9) * (0.93 + 0.1 * worn);`,
			rough:
				'roughnessFactor = pane ? 0.05 : clamp(vSkin.y * photo.rough + 0.12 * (worn - 0.5), 0.04, 1.0);',
			glow: `totalEmissiveRadiance += pane ? yardLit * 0.16 * uNight
				: vColor.rgb * vSkin.z * (0.012 + smoothstep(0.1, 0.4, uNight));`
		},
		normal: `metalnessFactor = pane ? 0.0 : vSkin.w;
			if (stuff >= 0) normal = cityLean(normal, photo.lean, vYardAt, -vViewPosition);
			if (pane) normal = yardHung(normal);
			if (snows) normal = normalize(normal + 0.1 * (vec3(cityNoise(vCity.xz * 19.0), 0.5, cityNoise(vCity.zx * 17.0)) - 0.5));`,
		light: MIRROR
	});

/** Shapes cut out of a card; `p` runs from -1 to 1. Each gives how far inside a point lies. */
const LEAVES = /* glsl */ `
float leafHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 24634.63); }
/** A pointed oval, its stalk at the foot. */
float leafOval(vec2 p, float wide) {
	float t = clamp(p.y * 0.5 + 0.5, 0.0, 1.0);
	return wide * sin(3.1416 * pow(t, 0.75)) - abs(p.x);
}
/** Ivy and wild wine: lobes round the stalk. */
float leafLobes(vec2 p, float lobes, float deep) {
	p.y += 0.25;
	float a = atan(p.x, p.y), r = length(p);
	float lobe = pow(abs(cos(a * lobes * 0.5)), 0.8);
	return (0.52 + deep * lobe) * (0.75 + 0.35 * cos(a)) - r;
}
/** Nine leaves on one card. Gives the mask in x, the tone of the leaf in y, its midrib in z. */
vec3 leafMany(vec2 uv, float kind, float seed, float gone) {
	vec2 q = (uv * 0.5 + 0.5) * 3.0, id = floor(q);
	vec3 best = vec3(-1.0, 0.0, 0.0);
	for (int k = 0; k < 4; k++) {
		vec2 cell = id + vec2(k % 2 == 0 ? 0.0 : (fract(q.x) > 0.5 ? 1.0 : -1.0), k < 2 ? 0.0 : (fract(q.y) > 0.5 ? 1.0 : -1.0));
		if (cell.x < 0.0 || cell.y < 0.0 || cell.x > 2.0 || cell.y > 2.0) continue;
		float own = leafHash(cell + seed * 17.0);
		if (own < gone) continue;
		vec2 middle = cell + 0.5 + (vec2(leafHash(cell + 3.0 + seed), leafHash(cell + 5.0 + seed)) - 0.5) * 0.4;
		float a = (leafHash(cell + 9.0 + seed) - 0.5) * (kind > 2.5 ? 5.0 : 2.2) + (kind < 1.5 ? 3.1416 : 0.0);
		vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * (q - middle) * (1.5 + 0.7 * leafHash(cell + 1.0));
		float in_ = kind < 0.5 ? leafLobes(p, 5.0, 0.3) : kind < 1.5 ? leafLobes(p, 3.0, 0.42) : leafOval(p, kind > 3.5 ? 0.42 : 0.24);
		if (in_ > best.x) best = vec3(in_, own, smoothstep(0.07, 0.0, abs(p.x)));
	}
	return best;
}
/** The ground of old plants: twenty-five leaves that lie over each other, the lower ones darker. */
vec3 leafGround(vec2 uv, float lobes, float seed) {
	vec3 best = vec3(-1.0, 0.0, 0.0);
	for (int layer = 0; layer < 2; layer++) {
		vec2 q = (uv * 0.5 + 0.5) * 5.0 + float(layer) * 0.5, id = floor(q);
		for (int k = 0; k < 4; k++) {
			vec2 cell = id + vec2(k % 2 == 0 ? 0.0 : (fract(q.x) > 0.5 ? 1.0 : -1.0), k < 2 ? 0.0 : (fract(q.y) > 0.5 ? 1.0 : -1.0));
			vec2 from_center = cell + 0.5 - 2.5 - float(layer) * 0.5;
			float own = leafHash(cell + seed * 23.0 + float(layer) * 7.0);
			// Its border is as ragged as the leaves that end there.
			if (max(abs(from_center.x), abs(from_center.y)) > 1.6 + 0.6 * own) continue;
			vec2 middle = cell + 0.5 + (vec2(leafHash(cell + 3.0 + seed), leafHash(cell + 5.0 + seed)) - 0.5) * 0.5;
			float a = (leafHash(cell + 9.0 + seed) - 0.5) * 2.6 + 3.1416;
			vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * (q - middle) * (0.95 + 0.35 * own);
			float in_ = leafLobes(p, lobes, 0.32);
			if (in_ <= 0.0) continue;
			float over = in_ + (layer == 0 ? 0.0 : 0.25);
			if (over > best.x) best = vec3(over, own * (layer == 0 ? 0.35 : 1.0), smoothstep(0.08, 0.0, abs(p.x)) * 0.6);
		}
	}
	return best;
}
/** One fern frond, leaflets left and right that grow shorter to the tip. */
float leafFern(vec2 uv) {
	float t = uv.y * 0.5 + 0.5, half_ = 0.95 * sin(3.1416 * pow(clamp(t, 0.0, 1.0), 0.6)) + 0.03;
	float row = fract(t * 15.0 - abs(uv.x) * 1.6) - 0.5;
	float leaflet = 0.36 * (1.0 - abs(uv.x) / half_) + 0.08 - abs(row);
	return max(min(leaflet, half_ - abs(uv.x)), 0.025 - abs(uv.x));
}`;

/** What a card shows. The grounds lie close to a wall under the leaves of ivy and wild wine. */
export const LEAF = {
	...{ ivy: 0, wine: 1, fern: 2, shrub: 3, bloom: 4, fallen: 5, cloth: 6 },
	...{ ground: 7, wineGround: 8 }
} as const;
export const leafSkin = (): MeshStandardMaterial =>
	made(
		new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: DoubleSide }),
		'leaves',
		{
			names: 'varying vec2 vYardAt;\nvarying vec3 vLeaf;',
			attributes: 'attribute vec3 aLeaf;',
			vertex: /* glsl */ `
				vYardAt = uv;
				vLeaf = aLeaf;
				float gust = sin(uTime * 1.7 + position.x * 1.3 + position.z * 0.9) * 0.6
					+ sin(uTime * 3.1 + position.x * 2.7 - position.y * 2.0) * 0.4;
				transformed.xz += uWind * gust * aLeaf.y * 0.02 + vec2(gust) * aLeaf.y * 0.008;`,
			weather: {
				...{ soak: 0.2, film: 0.3 },
				head: LEAVES,
				colour: /* glsl */ `
					float kind = floor(vLeaf.x + 0.5);
					bool sheds = kind == 1.0 || kind == 8.0;
					if (sheds && uLeafy < 0.05) discard;
					if (kind == 5.0 && fract(vLeaf.z * 7.3) > uFallen) discard;
					if (kind == 4.0 && (uLeafy < 0.7 || uRed > 0.5)) discard;
					vec3 leaf = vec3(1.0, 0.5, 0.0);
					if (kind < 1.5 || kind == 3.0 || kind == 4.0)
						leaf = leafMany(vYardAt, kind, vLeaf.z, sheds ? 1.0 - uLeafy : 0.04);
					else if (kind == 2.0) leaf = vec3(leafFern(vYardAt), 0.5, 0.0);
					else if (kind > 6.5) leaf = leafGround(vYardAt, kind > 7.5 ? 3.0 : 5.0, vLeaf.z);
					else if (kind == 5.0) leaf = vec3(leafLobes(vYardAt, 5.0, 0.35), vLeaf.z, smoothstep(0.06, 0.0, abs(vYardAt.x)));
					float leafPx = max(fwidth(vYardAt.x), fwidth(vYardAt.y));
					if (leaf.x < -0.5 * smoothstep(0.03, 0.25, leafPx)) discard;
					if (kind != 6.0) {
						if (sheds) {
							vec3 red = mix(vec3(0.33, 0.035, 0.02), vec3(0.42, 0.13, 0.025), leaf.y * leaf.y);
							diffuseColor.rgb = mix(diffuseColor.rgb, red, uRed * smoothstep(0.05, 0.35, leaf.y + 0.2));
						}
						if (kind == 2.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.035), uRed * 0.75);
						diffuseColor.rgb *= 0.62 + 0.75 * leaf.y;
						diffuseColor.rgb *= 1.0 + 0.3 * leaf.z;
					} else {
						diffuseColor.rgb *= 0.94 + 0.1 * cityNoise(vYardAt * 9.0);
					}`,
				rough: 'if (kind == 6.0) roughnessFactor = 0.95;'
			},
			// A leaf's normal is the wall's or the bush's, from whichever side it is seen.
			normal: 'normal *= faceDirection;'
		}
	);

export const PAVINGS = {
	setts: layerOf('setts'),
	fan: layerOf('settsFan'),
	slabs: layerOf('slabs'),
	gravel: layerOf('gravel'),
	patched: layerOf('asphaltPatched'),
	asphalt: layerOf('asphalt'),
	soil: 100,
	pavers: 101
} as const;
export type Paving = keyof typeof PAVINGS;

export const floorSkin = (): MeshStandardMaterial => {
	const m = made(new MeshStandardMaterial({ roughness: 0.9 }), 'floor', {
		names: 'varying vec2 vYardAt;\nvarying vec4 vPave;\nvarying vec4 vOwn;\nvarying vec3 vTrod;',
		attributes: 'attribute vec4 aPave;\nattribute vec4 aOwn;\nattribute vec3 aTrod;',
		vertex: 'vYardAt = uv;\nvPave = aPave;\nvOwn = aOwn;\nvTrod = aTrod;',
		weather: {
			soak: 0.42,
			film: 0.14,
			head: PAVE,
			colour:
				'if (vTrod.y < 0.55) discard;\nYardFloor yard = yardFloor(vYardAt, vPave, vOwn);\ndiffuseColor.rgb = yard.colour * (1.0 - 0.5 * vTrod.z);',
			rough:
				'roughnessFactor = yard.rough;\nyardTrod(yard, diffuseColor.rgb, roughnessFactor, vYardAt, cityLying, vTrod.x);'
		},
		normal: `normal = cityLean(normal, yard.lean, vYardAt, -vViewPosition);
			metalnessFactor = yard.metal;`
	});
	m.metalness = 1;
	// It lies a finger's breadth over the map's own ground.
	m.polygonOffset = true;
	m.polygonOffsetFactor = -1;
	m.polygonOffsetUnits = -2;
	return m;
};
