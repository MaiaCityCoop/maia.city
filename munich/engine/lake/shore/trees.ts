// The trees of the lake, drawn by the city's own plants: the mapped single trees, the woods and
// what grows wild on the islands.
import { Group } from 'three';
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
import { groundAt, type LakeTree, toBank, TREES } from '../place';
import { dressWillow, willow, willowPicture } from './willow';

const WILLOWS = 2;
/** Not in the map: in photographs every fourth tree or so at the water is a weeping willow. */
const weeps = ({ x, z, kind, tall }: LakeTree): boolean => {
	const off = kind === 'bush' || tall < 9 ? 99 : toBank(x, z);
	return off < 7 && chance(x * 1.7, z * 1.3) < 0.3;
};

const standing = (first: number[], willows: number): Standing[] =>
	TREES.map((tree) => ({ ...tree, weeps: weeps(tree) })).map(
		({ x, z, kind, tall, wide, weeps }) => ({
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
		})
	);

/** How much of the plants' own leaf colour old trees at the water keep, red green blue. Held against
 * photographs: a sunlit crown there has a tenth of white's light and three parts blue to ten green;
 * the street trees' leaves came out twice as bright and nearly without blue. */
const OLD: Record<Season, [number, number, number]> = {
	spring: [0.72, 0.76, 1.1],
	summer: [0.7, 0.53, 1.35],
	autumn: [0.66, 0.68, 1.4],
	winter: [0.9, 0.9, 0.95]
};

function ripen({ arrays, cards, species }: Model, season: Season): void {
	const { tint } = arrays;
	// Bark of planes and birches is pale, but an old trunk is no whitewashed post.
	const pale = HABIT[species].bark === 'patched' || HABIT[species].bark === 'white';
	if (pale) for (let v = 0; v < cards.first * 4; v++) tint[v] = Math.round(tint[v]! * 0.74);
	// Tints are kept as square roots.
	const keep = OLD[season].map(Math.sqrt);
	for (let v = cards.first * 4; v < tint.length; v += 4)
		if (tint[v + 3]! > 0)
			for (let i = 0; i < 3; i++) tint[v + i] = Math.min(Math.round(tint[v + i]! * keep[i]!), 255);
}

/** Light finds its way into a real crown; without it every hollow is a black hole. */
function lighten({ arrays: { sway } }: Model): void {
	for (let i = 3; i < sway.length; i += 4) sway[i] = Math.round(112 + (sway[i]! / 255) * 143);
}

export function buildTrees({ renderer, height }: LakeKit): Part {
	const leaves = drawLeaves(Math.min(renderer.capabilities.getMaxAnisotropy(), 4));
	plants.uLeaves.value = leaves;
	const { models, first } = growAll();
	const willows = models.length;
	const layer = willowPicture(leaves);
	for (let i = 0; i < WILLOWS; i++) models.push(willow(i + 1, layer));
	models.forEach(lighten);
	const attributes = models.map(attributesOf);
	const trees = standing(first, willows);
	const stand = new Stand(trees, models, attributes);
	const litter = new Litter(trees, models, stand.cells, height);
	const pictures = new Pictures(renderer, models, attributes);
	const object = new Group();
	object.name = 'trees';
	object.add(stand.group, litter.group);
	litter.group.userData.unmirrored = true;
	let worn: Season | null = null;
	const wear = (season: Season) => {
		worn = season;
		models.forEach((m, i) => {
			if (i < willows) dress(m, season);
			else dressWillow(m, season);
			ripen(m, season);
			// Colours and pictures of the cards are all a season changes.
			attributes[i]![3]!.needsUpdate = true;
			attributes[i]![4]!.needsUpdate = true;
		});
		plants.uLeafy.value = season === 'winter' ? 0.15 : 1;
		stand.season(season);
		litter.season(season);
		pictures.take();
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
