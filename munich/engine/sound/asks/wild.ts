// Birds of the town, and a dog. The engine does not draw them yet; they live in a grid of chance:
// each cell has its own, always at the same place, awake when their kind is.
import type { Layer } from '../../../film/types';
import { chance } from '../../people/random';
import type { Ask, Here } from './ask';

type Wild = {
	kind: 'sparrow' | 'pigeon' | 'swift' | 'dog';
	/** What must stand there for it to live there. */
	needs: Layer;
	/** Metres between two places, metres one hears them, share of places that have some. */
	grid: number;
	ear: number;
	share: number;
	height: number;
	awake(here: Here): number;
};
const between = (v: number, a: number, b: number) =>
	Math.min(Math.max((v - a) * 2, 0), 1) * Math.min(Math.max((b - v) * 2, 0), 1);
const dry = ({ air }: Here) => Math.max(1 - air.rain * 1.6 - air.snowfall, 0);

const WILD: readonly Wild[] = [
	{
		...{ kind: 'sparrow', needs: 'trees', grid: 34, ear: 40, share: 0.42, height: 2.4 },
		awake: (h) =>
			between(h.air.hour, 6, 19.5) *
			dry(h) *
			(h.air.season === 'winter' ? 0.35 : h.air.season === 'autumn' ? 0.6 : 1)
	},
	{
		...{ kind: 'pigeon', needs: 'blocks', grid: 46, ear: 45, share: 0.4, height: 1 },
		awake: (h) => between(h.air.hour, 7, 19) * dry(h)
	},
	{
		// They come in May and leave in August, and scream most in the evening.
		...{ kind: 'swift', needs: 'blocks', grid: 170, ear: 150, share: 0.6, height: 24 },
		awake: (h) =>
			h.air.season === 'summer'
				? dry(h) * Math.max(between(h.air.hour, 18.5, 21.7), 0.4 * between(h.air.hour, 6, 19))
				: 0
	},
	{
		...{ kind: 'dog', needs: 'people', grid: 260, ear: 230, share: 0.5, height: 0.6 },
		awake: (h) => 0.5 * between(h.air.hour, 6.5, 23)
	}
];

/** `walled` says whether a place is inside a house; `ground` how high the street is there. */
export function wildSounds(
	walled: (x: number, z: number) => boolean,
	ground: (x: number, z: number) => number
): Ask {
	const places = new Map<string, readonly [number, number, number] | null>();
	const placeOf = ({ kind, grid, share }: Wild, i: number, j: number, n: number) => {
		const key = `${kind}${i},${j}`;
		let at = places.get(key);
		if (at !== undefined) return at;
		at = null;
		const seed = (i * 7919 + j * 104729 + n * 31) % 999983;
		if (chance(seed, 91) < share)
			for (let go = 0; go < 5 && !at; go++) {
				const x = (i + chance(seed, 92 + go)) * grid;
				const z = (j + chance(seed, 192 + go)) * grid;
				if (kind === 'swift' || !walled(x, z)) at = [x, ground(x, z), z];
			}
		if (places.size > 4000) places.clear();
		places.set(key, at);
		return at;
	};
	return (here, say) => {
		if (here.below) return;
		WILD.forEach((wild, n) => {
			const up = here.shows(wild.needs) ? wild.awake(here) : 0;
			if (up < 0.05) return;
			const { kind, grid, ear, height } = wild;
			for (let i = Math.floor((here.x - ear) / grid); i * grid < here.x + ear; i++)
				for (let j = Math.floor((here.z - ear) / grid); j * grid < here.z + ear; j++) {
					const at = placeOf(wild, i, j, n);
					if (!at) continue;
					const id = (((i * 131 + j) % 9000) + 9000) % 9000;
					let [x, z] = [at[0], at[2]];
					if (kind === 'swift') {
						// They race round the block, now nearer, now farther.
						const turn = here.time * (0.42 + 0.2 * chance(id, 93)) + id;
						x += 45 * Math.cos(turn) + 12 * Math.sin(turn * 2.3);
						z += 38 * Math.sin(turn);
					}
					const many =
						kind === 'sparrow' ? 1 + Math.round(4 * chance(id, 94)) : kind === 'dog' ? 1 : 3;
					say({ kind, id, x, y: at[1] + height, z, a: many, louder: 9 * (up - 1) });
				}
		});
	};
}
