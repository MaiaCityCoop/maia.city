// The trees of the lake, drawn by the city's own plants: the mapped single trees, the woods and
// what grows wild on the islands.
import {
	Color,
	type DataArrayTexture,
	Group,
	type Mesh,
	type MeshStandardMaterial,
	type WebGLRenderer
} from 'three';
import type { Season } from '../../../film/types';
import type { Frame, Part } from '../../part';
import { growAll } from '../../plants';
import { drawLeaves } from '../../plants/leaves';
import { Litter } from '../../plants/litter';
import { dress, type Model } from '../../plants/model';
import { Pictures } from '../../plants/pictures';
import { plants } from '../../plants/shade';
import { chance, HABIT, SPECIES } from '../../plants/species';
import { attributesOf, Stand, type Standing } from '../../plants/stand';
import type { LakeKit } from '../parts';
import { groundAt, type LakeTree, TREES } from '../place';
import { treesHere } from '../seam';
import { dressWillow, weeps, willow, willowPicture } from './willow';

const WILLOWS = 2;

const standing = (all: readonly LakeTree[], first: number[], willows: number): Standing[] =>
	all
		.map((tree) => ({ ...tree, weeps: weeps(tree) }))
		.map(({ x, z, kind, tall, wide, weeps }) => ({
			x,
			// A trunk stands a hand deep in the ground, so no gap opens on a slope.
			y: groundAt(x, z) - 0.14,
			z,
			turn: chance(x, z + 1) * Math.PI * 2,
			model: weeps
				? willows + Math.floor(chance(z, x) * WILLOWS)
				: first[SPECIES.indexOf(kind)]! + Math.floor(chance(z, x) * HABIT[kind].models),
			tall: weeps ? Math.min(tall, 13) * 0.95 : tall,
			wide: weeps ? Math.min(Math.max(wide, tall * 0.7), 10.5) : wide
		}));

/** How old trees at the water wear the plants' greens, red green blue. In the lake's own photographs
 * a crown in July has 50 to 63 parts red and 35 to 42 blue to a hundred green; the street trees
 * have more red, and the low sun over the water would turn them brown. */
const OLD: Record<Season, [number, number, number]> = {
	spring: [0.72, 0.8, 1.05],
	summer: [0.8, 0.92, 1.2],
	autumn: [0.66, 0.68, 1.4],
	winter: [0.9, 0.9, 0.95]
};
const uOld = { value: new Color() };

/** Light finds its way into a real crown; without it every hollow is a black hole. The pictures of
 * far trees hold their own shade, so those are lit up as a whole. */
const OPEN = 'plantLight = 0.44 + 0.56 * plantLight;';

/** Whoever stands under a crown sees its leaves against the light: sun and sky come through one
 * leaf after the other and reach the eye as green and yellow, never as black. */
const THROUGH = /* glsl */ `
	reflectedLight.directSpecular *= plantLight;
	#if NUM_DIR_LIGHTS > 0
	{
		float over = normalize(vCity - cameraPosition).y;
		float deep = 0.3 + 0.7 * plantLight;
		vec3 behind = directionalLights[0].color * 0.055 + irradiance * 0.1;
		reflectedLight.indirectDiffuse += plantLeaf * material.diffuseColor * vec3(1.2, 1.15, 0.7)
			* behind * deep * (0.35 + 1.65 * smoothstep(-0.05, 0.6, over));
	}
	#endif`;

/** Gives the stand the lake's greens and lights. Models and pictures stay as the plants made them:
 * the whole city's far trees are drawn from the same pictures. */
function aged(stand: Stand): void {
	const materials = new Set(
		stand.group.children.map((o) => (o as Mesh).material as MeshStandardMaterial)
	);
	for (const material of materials) {
		const [inner, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
		const far = key.includes('far');
		material.onBeforeCompile = (shader, renderer) => {
			inner.call(material, shader, renderer);
			shader.uniforms.uOld = uOld;
			shader.fragmentShader = shader.fragmentShader
				.replace('#include <common>', '#include <common>\nuniform vec3 uOld;')
				.replace(
					'#include <lights_physical_fragment>',
					`diffuseColor.rgb *= mix(vec3(1.0), uOld, plantLeaf);
					${far ? 'diffuseColor.rgb *= 1.2;' : OPEN}
					#include <lights_physical_fragment>`
				)
				.replace('reflectedLight.directSpecular *= plantLight;', far ? '$&' : THROUGH);
		};
		material.customProgramCacheKey = () => `${key} lake`;
	}
}

/** Bark of planes and birches is pale, but an old trunk is no whitewashed post. */
function oldBark({ arrays: { tint }, cards, species }: Model): void {
	if (!['patched', 'white'].includes(HABIT[species].bark)) return;
	for (let v = 0; v < cards.first * 4; v++) tint[v] = Math.round(tint[v]! * 0.74);
}

/** The leaves the city's plants have drawn, if they have: drawing them takes most of a second. */
function leavesOf(renderer: WebGLRenderer): DataArrayTexture {
	const there = plants.uLeaves.value;
	if (there?.image.data) return there;
	const drawn = drawLeaves(Math.min(renderer.capabilities.getMaxAnisotropy(), 4));
	plants.uLeaves.value = drawn;
	return drawn;
}

export function buildTrees({ renderer, height, inCity }: LakeKit): Part {
	const leaves = leavesOf(renderer);
	const { models, first } = growAll();
	const willows = models.length;
	const layer = willowPicture(leaves);
	for (let i = 0; i < WILLOWS; i++) models.push(willow(i + 1, layer));
	const attributes = models.map(attributesOf);
	const trees = standing(inCity ? treesHere() : TREES, first, willows);
	const stand = new Stand(trees, models, attributes);
	aged(stand);
	const litter = new Litter(trees, models, stand.cells, height);
	// From here on every far tree of the city, too, is drawn from the lake's pictures.
	const unused = plants.uFar.value?.renderTarget;
	const pictures = new Pictures(renderer, models, attributes);
	const object = new Group();
	object.name = 'trees';
	object.add(stand.group, litter.group);
	litter.group.userData.unmirrored = true;
	let worn: Season | null = null;
	const wear = (season: Season) => {
		worn = season;
		models.forEach((m, i) => {
			if (i < willows) {
				dress(m, season);
				oldBark(m);
			} else dressWillow(m, season);
			// Colours and pictures of the cards are all a season changes.
			attributes[i]![3]!.needsUpdate = true;
			attributes[i]![4]!.needsUpdate = true;
		});
		uOld.value.setRGB(...OLD[season]);
		plants.uLeafy.value = season === 'winter' ? 0.15 : 1;
		stand.season(season);
		litter.season(season);
		pictures.take();
		unused?.dispose();
	};
	return {
		layer: 'trees',
		object,
		update(frame: Frame) {
			if (worn !== frame.air.season) wear(frame.air.season);
			stand.update(frame);
			litter.update(frame);
		},
		dispose() {
			stand.dispose();
			litter.dispose();
			pictures.dispose();
			plants.uLeaves.value?.dispose();
		}
	};
}
