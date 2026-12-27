// How the undergrowth is lit and moved. Every plant is told its place, size and tint; leaves take
// light from both sides, glow against the sun and lie in the shade of their own plant below.
import { Color, DoubleSide, MeshDepthMaterial, MeshStandardMaterial, Vector3 } from 'three';
import type { Season } from '../../../film/types';
import { shared, weathered } from '../../surface';

/** Hazel, elder and young ash carry their leaves in pairs along a twig, ground elder by threes; stems
 * of a shrub are grey brown, the stalks of herbs green. */
const BUILD = {
	shrub: { pairs: 3, wood: 0x7a6a55 },
	herb: { pairs: 1, wood: 0x5d6e35 }
} as const;

type Dress = { leaf: number; other: number; share: number; full: number; bloom: number };
/** Colour of the leaves, of some of them, how many those are, how large the leaves are by then,
 * and the share that are white flowers. */
export const DRESS: Record<'shrub' | 'herb', Record<Season, Dress>> = {
	shrub: {
		spring: { leaf: 0x7f9a43, other: 0xa9b65c, share: 0.35, full: 0.72, bloom: 0.05 },
		summer: { leaf: 0x4c622c, other: 0x72833d, share: 0.25, full: 1, bloom: 0 },
		autumn: { leaf: 0xa88b33, other: 0xa7622a, share: 0.35, full: 0.8, bloom: 0 },
		winter: { leaf: 0x6b5836, other: 0x7c5a34, share: 0.5, full: 0, bloom: 0 }
	},
	herb: {
		spring: { leaf: 0x5f8a32, other: 0x86a348, share: 0.3, full: 0.85, bloom: 0.09 },
		summer: { leaf: 0x4a6a2a, other: 0x728a3c, share: 0.25, full: 1, bloom: 0.012 },
		autumn: { leaf: 0x66702f, other: 0x9d7f38, share: 0.4, full: 0.8, bloom: 0 },
		winter: { leaf: 0x2e4224, other: 0x52502c, share: 0.3, full: 0.42, bloom: 0 }
	}
};

const own = () => ({
	uLeafOne: { value: new Color() },
	uLeafOther: { value: new Color() },
	/** Share of the other colour, size of the leaves, share of flowers. */
	uLeafYear: { value: new Vector3() },
	/** Pairs of leaflets on a spray, and the colour of the wood or the stalk that carries it. */
	uPairs: { value: 3 },
	uWood: { value: new Color() }
});
type Own = ReturnType<typeof own>;

const HEAD = /* glsl */ `
attribute vec3 aLeaf;
attribute vec3 aRoot;
attribute vec2 aCut;
varying vec2 vCut;
attribute vec4 iPlace;
attribute vec4 iShape;
varying vec3 vLeaf;
varying vec3 vTint;
uniform vec3 uLeafYear;
uniform float uTime, uSnow, uPairs;
uniform vec2 uWind;
vec3 undergrowth(vec3 at, vec3 root, vec3 leaf) {
	// Bare in winter: every leaf shrinks into its stalk, and only the twigs are left. A tall shrub has
	// more room between its leaves, not leaves as large as plates.
	float s = sin(iPlace.w), c = cos(iPlace.w);
	mat3 turned = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
	// A clear winter's day has a quarter of the deepest snow, and that is enough to bury a herb.
	float pressed = uPairs < 1.5 ? smoothstep(0.03, 0.2, uSnow) : 0.0;
	vec3 p = turned * ((leaf.z > 0.5 ? at : root) * iShape.xyx);
	if (leaf.z > 0.5 && leaf.y > 0.14) p.y *= 1.0 - pressed;
	// Leaf and twig move as one: what they do follows from the place where they meet.
	float gust = sin(uTime * 1.6 + iPlace.x * 0.31 + iPlace.z * 0.23) + 0.6 * sin(uTime * 4.1 + iPlace.x + dot(p, vec3(1.9, 1.1, 1.6)));
	vec2 bend = vec2(0.006, 0.0045) * gust * min(length(uWind), 12.0) * leaf.x * leaf.x * iShape.y * 0.6;
	if (leaf.z < 0.5) {
		// Who walks through a shrub bends the twigs aside: no leaf hangs right before the eye.
		float free = smoothstep(0.45, 1.3, distance(p + iPlace.xyz, cameraPosition));
		// Snow lies on herbs and presses them flat; what looks out of it is stalks.
		float snowed = 1.0 - pressed;
		// Flowers are small beside the leaves they stand over.
		float bloom = step(1.0 - uLeafYear.z, leaf.y) * step(0.55, leaf.x);
		p += turned * (at - root) * uLeafYear.y * free * snowed * pow(iShape.x, 0.3) * (1.0 - 0.6 * bloom);
	}
	p.xz += bend;
	return p + iPlace.xyz;
}
`;
const NORMAL = /* glsl */ `
	#include <beginnormal_vertex>
	objectNormal = vec3(cos(iPlace.w) * objectNormal.x + sin(iPlace.w) * objectNormal.z, objectNormal.y,
		cos(iPlace.w) * objectNormal.z - sin(iPlace.w) * objectNormal.x);`;
const PLACE = /* glsl */ `
	#include <begin_vertex>
	transformed = undergrowth(position, aRoot, aLeaf);
	vLeaf = aLeaf;
	vCut = aCut;
	vTint = vec3(iShape.z, iShape.w, 0.0);`;

/** Light from behind passes a thin leaf and comes out greener than it went in. */
const LIGHT = /* glsl */ `
#undef RE_Direct
void RE_Direct_Under(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir,
		geometryClearcoatNormal, material, reflectedLight);
	float facing = dot(geometryNormal, directLight.direction);
	float against = pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.0);
	reflectedLight.directDiffuse += (1.0 - vLeaf.z) * directLight.color * RECIPROCAL_PI
		* material.diffuseColor * vec3(1.15, 1.2, 0.55) * (0.28 + 1.3 * against) * saturate(0.75 - 0.45 * facing);
}
#define RE_Direct RE_Direct_Under
`;

const CUT = /* glsl */ `
/** Metres of a spray, in lengths of it, by which a point lies inside one of its leaflets (above 0) or
 * outside of all (below); then how near it is to that leaflet's rib. \`cut\` runs from the stalk to the
 * side and to the tip. */
vec2 sprayed(vec2 cut, float pairs, float slim) {
	float x = cut.x * 0.5, y = cut.y + 0.42 * cut.x;
	vec2 best = vec2(0.0045 - x - step(0.8, y), 1.0);
	// The one at the tip, then pair after pair down the twig, each pointing forward. Three leaflets
	// alone share one point on their stalk.
	for (int i = 0; i < 4; i++) {
		if (float(i) > pairs) break;
		float from = i > 0 ? 0.64 - 0.54 * float(i) / pairs : pairs < 1.5 ? 0.16 : 0.6;
		vec2 way = i == 0 ? vec2(0.0, 1.0) : vec2(0.79, 0.61);
		vec2 q = vec2(x, y - from);
		float reach = i == 0 ? 0.98 - from : min(0.45, 0.62 * (1.0 - from));
		float a = dot(q, way) / reach, b = abs(q.x * way.y - q.y * way.x) / reach;
		// Widest before its middle, drawn out into a point, its edge a little toothed.
		float wide = 0.85 * slim * a * pow(max(1.0 - a, 0.0), 0.75) + 0.008 * sin(a * 60.0);
		float inside = (a > 0.0 && a < 1.0 ? wide - b : -1.0) * reach;
		if (inside > best.x) best = vec2(inside, b / 0.25);
	}
	return best;
}
`;

const COLOUR = /* glsl */ `
	float veins = 0.0;
	if (vLeaf.z < 0.5) {
		// Near the eye leaflets on a twig; far off, where they are finer than a point of the picture,
		// one bow round all of them, or a wood would flicker.
		float px = fwidth(vCut.y) + fwidth(vCut.x) * 0.3;
		vec2 spray = sprayed(vCut, uPairs, vTint.y > 1.5 ? 0.42 : 1.0);
		// A willow's sprays are slender.
		float broad = vCut.x * (vTint.y > 1.5 ? 1.9 : 1.0);
		float bow = (4.0 * (1.0 - broad - vCut.y) * vCut.y - broad * broad) * 0.2 + 0.02;
		if (mix(spray.x, bow, smoothstep(0.07, 0.2, px)) < 0.0 && px < 0.45) discard;
		veins = smoothstep(0.12, 0.0, spray.y) * smoothstep(0.06, 0.02, px);
	}
	float pick = fract(vLeaf.y * 7.31 + vTint.x * 3.7);
	vec3 leafy = mix(uLeafOne, uLeafOther, step(1.0 - uLeafYear.x, fract(vLeaf.y * 3.17 + vTint.x)));
	leafy *= mix(vec3(0.72, 0.8, 0.9), vec3(1.25, 1.14, 0.92), pick) * mix(0.82, 1.16, vTint.x);
	// Ivy among the herbs: darker, bluer, and it keeps its leaves.
	float ivy = step(0.5, vTint.y) * step(vTint.y, 1.5), willow = step(1.5, vTint.y);
	leafy = mix(leafy, vec3(0.028, 0.052, 0.021) * (0.7 + 0.8 * pick), ivy);
	// Willow leaves are grey below, and in the wind one sees both sides.
	leafy = mix(leafy, leafy * vec3(1.25, 1.15, 1.5) + vec3(0.028, 0.034, 0.024), willow);
	leafy = mix(leafy, vec3(0.75, 0.76, 0.66), step(1.0 - uLeafYear.z, vLeaf.y) * step(0.55, vLeaf.x) * (1.0 - ivy));
	float deep = mix(0.34, 1.08, smoothstep(0.02, 0.75, vLeaf.x));
	leafy *= 1.0 + 0.22 * veins;
	// Young wood at the ends of the twigs is lighter and warmer than the stems.
	vec3 wood = uWood * (0.7 + 0.5 * vLeaf.y) * mix(vec3(0.72, 0.72, 0.75), vec3(1.15, 1.0, 0.85), smoothstep(0.1, 0.8, vLeaf.x));
	diffuseColor.rgb = mix(leafy * deep, wood, vLeaf.z);`;

export type Leafage = {
	material: MeshStandardMaterial;
	depth: MeshDepthMaterial;
	dress(season: Season): void;
};

/** What the leaves take from the weather. */
const blown = { uTime: shared.uTime, uWind: shared.uWind, uSnow: shared.uSnow };

export function leafage(kind: keyof typeof DRESS): Leafage {
	const uniforms: Own = own();
	uniforms.uPairs.value = BUILD[kind].pairs;
	uniforms.uWood.value.set(BUILD[kind].wood);
	const material = weathered(new MeshStandardMaterial({ roughness: 0.62, side: DoubleSide }), {
		...{ soak: 0.22, film: 0.35, colour: COLOUR },
		head: `varying vec3 vLeaf;\nvarying vec2 vCut;\nvarying vec3 vTint;\nuniform vec3 uLeafOne, uLeafOther, uLeafYear, uWood;\nuniform float uPairs;\n${CUT}`
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms, blown);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${HEAD}`)
			.replace('#include <beginnormal_vertex>', NORMAL)
			.replace('#include <begin_vertex>', PLACE);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <lights_physical_pars_fragment>',
				`#include <lights_physical_pars_fragment>\n${LIGHT}`
			)
			// Both sides of a leaf are lit alike: the light shines through.
			.replace(
				'#include <normal_fragment_begin>',
				'#include <normal_fragment_begin>\nnormal = normalize(vNormal);'
			)
			.replace(
				'#include <lights_fragment_end>',
				`#include <lights_fragment_end>
				reflectedLight.indirectDiffuse *= mix(0.5, 1.0, smoothstep(0.1, 0.8, vLeaf.x));`
			);
	};
	material.customProgramCacheKey = () => 'isar-walk-leaves';
	const depth = new MeshDepthMaterial({ side: DoubleSide });
	depth.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniforms, blown);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${HEAD}`)
			.replace('#include <begin_vertex>', PLACE)
			// A hand and a half behind the leaf, seen from the sun: a leaf throws no shadow on itself.
			.replace(
				'#include <project_vertex>',
				'#include <project_vertex>\nmvPosition.z -= 0.3;\ngl_Position = projectionMatrix * mvPosition;'
			);
	};
	depth.customProgramCacheKey = () => 'isar-walk-leaves-depth';
	return {
		material,
		depth,
		dress(season) {
			const { leaf, other, share, full, bloom } = DRESS[kind][season];
			uniforms.uLeafOne.value.set(leaf);
			uniforms.uLeafOther.value.set(other);
			uniforms.uLeafYear.value.set(share, full, bloom);
		}
	};
}
