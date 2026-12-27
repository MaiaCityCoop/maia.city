// Trees, hedges, flowers and fallen leaves of the city through the four seasons.
import { Group } from 'three';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import type { Season } from '../../film/types';
import { Moulds } from '../mould';
import type { Frame, Part } from '../part';
import type { Indoors } from '../move/space';
import type { Build } from '../parts';
import { tooFar } from '../small';
import { yardTrees } from '../yards/court/trees';
import { Bedding } from './bedding';
import { crownsOf, overhead } from './crowns';
import { grow } from './grow';
import { hedgeMoulds } from './hedges';
import { drawLeaves } from './leaves';
import { Litter } from './litter';
import { buildModel, dress, type Model } from './model';
import { Pictures } from './pictures';
import { plants } from './shade';
import { chance, HABIT, SHAPE, SPECIES } from './species';
import { attributesOf, Stand, type Standing } from './stand';

/** Every model of every species; `first` is where a species' models begin. */
export function growAll(): { models: Model[]; first: number[] } {
	const first: number[] = [];
	const models: Model[] = [];
	for (const [i, species] of SPECIES.entries()) {
		first.push(models.length);
		for (let k = 0; k < HABIT[species].models; k++)
			models.push(buildModel(species, grow(HABIT[species], i * 7 + k + 1, SHAPE[species])));
	}
	return { models, first };
}

/** The mapped trees and shrubs, standing on the ground, each with a model of its kind. */
export function standing(arrays: Arrays, height: HeightAt, first: number[]): Standing[] {
	const out: Standing[] = [];
	const put = (x: number, z: number, sizes: ArrayLike<number>, i: number) => {
		const s = sizes[i * 3]!;
		const n = HABIT[SPECIES[s]!].models;
		out.push({
			x,
			// A trunk stands a hand deep in the ground, so no gap opens on a slope.
			y: height(x, z) - 0.12,
			z,
			turn: chance(x, z + 1) * Math.PI * 2,
			model: first[s]! + Math.floor(chance(z, x) * n),
			tall: sizes[i * 3 + 1]! / 10,
			wide: sizes[i * 3 + 2]! / 10
		});
	};
	const { at, trees, bushAt, bushes } = arrays as Record<string, ArrayLike<number>>;
	for (let i = 0; i < trees!.length / 3; i++)
		put(at![i * 3 + 1]! / 100, at![i * 3 + 2]! / 100, trees!, i);
	for (let i = 0; i < bushes!.length / 3; i++)
		put(bushAt![i * 2]! / 100, bushAt![i * 2 + 1]! / 100, bushes!, i);
	return out;
}

export const buildPlants: Build = ({
	baked,
	height,
	renderer,
	walls,
	small
}): Part & { indoors: Indoors } => {
	plants.uLeaves.value = drawLeaves(Math.min(renderer.capabilities.getMaxAnisotropy(), 4));
	const { models, first } = growAll();
	const attributes = models.map(attributesOf);
	const gone = tooFar(small);
	const trees = standing(baked.props.arrays, height, first).concat(
		yardTrees(baked.buildings.arrays, height, first).filter(({ x, z }) => !gone(x, z))
	);
	const stand = new Stand(trees, models, attributes);
	const litter = new Litter(trees, models, stand.cells, height);
	const bedding = new Bedding(baked.props.arrays, height);
	const hedges = new Moulds(hedgeMoulds(baked.props.arrays, height, walls), height);
	const pictures = new Pictures(renderer, models, attributes);
	const object = new Group();
	object.name = 'trees';
	object.add(stand.group, bedding.group, litter.group);
	const growing = [stand, litter, bedding];
	let worn: Season | null = null;
	const wear = (season: Season) => {
		worn = season;
		models.forEach((m, i) => {
			dress(m, season);
			// Colours and pictures of the cards are all a season changes.
			attributes[i]![3]!.needsUpdate = true;
			attributes[i]![4]!.needsUpdate = true;
		});
		plants.uLeafy.value = season === 'winter' ? 0.15 : 1;
		for (const part of growing) part.season(season);
		pictures.take();
	};
	return {
		layer: 'trees',
		object,
		indoors: {
			...overhead(() => crownsOf(trees, (i) => models[i]?.species)),
			solids: hedges.indoors.solids
		},
		update(frame: Frame) {
			if (worn !== frame.air.season) wear(frame.air.season);
			for (const part of growing) part.update(frame);
			hedges.near(frame);
		},
		dispose() {
			for (const part of growing) part.dispose();
			pictures.dispose();
			plants.uLeaves.value?.dispose();
		}
	};
};

/** The place the city still asks for trees without a renderer. buildPlants draws them all. */
export function buildTrees(_arrays: Arrays, _height: HeightAt): Group {
	return new Group();
}
