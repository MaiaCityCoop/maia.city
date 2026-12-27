// The ears of a whole city, put together from what stands in it. The page and the tool for films
// both call this; what moves (traffic, people, trains, boats, birds) is added by its own part.
import type { HeightAt } from '../../../city/height';
import { PROPS } from '../../../city/layers';
import { Ears } from '../ears';
import { Crowns, Place, type Standing } from '../place';
import { thunderSounds } from './sky';
import { fountainSounds, shoreSounds, waveSound } from './water';
import { wildSounds } from './wild';

type Arrays = Record<string, ArrayLike<number>>;
export type Town = {
	walls: Standing;
	height: HeightAt;
	/** The baked trees, shrubs and spots: engine/parts.ts Baked.props.arrays. */
	props: Arrays;
};

/** Centimetres in threes: what it is, then where. */
function* spots({ at }: Arrays): Generator<readonly [number, number, number]> {
	for (let i = 0; i < at!.length; i += 3)
		yield [at![i]!, at![i + 1]! / 100, at![i + 2]! / 100] as const;
}

export function earsOf({ walls, height, props }: Town): Ears {
	const trees: [number, number][] = [];
	const fountains: { x: number; z: number }[] = [];
	const [tree, fountain] = [PROPS.indexOf('tree'), PROPS.indexOf('fountain')];
	for (const [kind, x, z] of spots(props)) {
		if (kind === tree) trees.push([x, z]);
		else if (kind === fountain) fountains.push({ x, z });
	}
	const ground = (x: number, z: number) => height(x, z);
	return (
		new Ears(new Place(walls, ground), new Crowns(trees))
			.add(wildSounds((x, z) => walls.roof(x, z) !== null, ground))
			.add(fountainSounds(fountains, ground), 'people')
			.add(shoreSounds)
			.add(waveSound)
			// The same sum as in engine/sky/index.ts, or it would thunder without lightning.
			.add(
				thunderSounds(({ air }) => Math.max(air.rain - 0.7, 0) / 0.3),
				'weather'
			)
	);
}
