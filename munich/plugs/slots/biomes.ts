// Pieces of the city's green as they grow together: which trees stand how close, what grows under
// them, and how the ground is kept. The trees are chosen by the census that plants the city.
import type { Species } from '../../engine/plants/species';
import { chance } from '../../engine/plants/species';
import { choose, grown, type Place, type Seat } from '../../engine/plants/census';
import type { Frame } from '../../engine/part';
import type { Green } from '../../engine/meadow';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { alone, ask } from './alone';
import { green, type Lay } from './green';
import { grove, type Planted } from './grove';

export type Biome = {
	/** The census keeps a mixture of trees for each of these places. */
	place: string;
	/** Trees on 1000 square metres, and bushes. */
	trees: number;
	bushes: number;
	/** Shares of the grasses; what is left is mown lawn. */
	meadow: number;
	flowers: number;
	bank: number;
	damp: number;
	/** How much the feet of visitors have left, and how dark it is under the crowns. */
	wear: number;
	shade: number;
};
const RADIUS = 9;
const AREA = Math.PI * RADIUS ** 2;
const PLACES: Record<Place, true> = {
	...{ garden: true, yard: true, street: true },
	...{ square: true, wood: true, river: true }
};

/** Spots that keep their distance from each other, in the order the seed throws them. */
function spots(count: number, apart: number, seed: number): [number, number][] {
	const out: [number, number][] = [];
	for (let i = 0; i < 400 && out.length < count; i++) {
		const [r, a] = [
			Math.sqrt(chance(seed * 131 + i, 1)) * RADIUS * 0.82,
			chance(seed * 131 + i, 2)
		];
		const spot: [number, number] = [r * Math.cos(a * 6.2832), r * Math.sin(a * 6.2832)];
		if (out.every(([x, z]) => Math.hypot(x - spot[0], z - spot[1]) > apart)) out.push(spot);
	}
	return out;
}

function plantsOf(row: Biome, seed: number): Planted[] {
	const count = Math.max(Math.round((row.trees * AREA) / 1000), row.trees > 0 ? 1 : 0);
	const apart = Math.min(Math.sqrt(AREA / Math.max(count, 1)) * 0.7, 6);
	let friend: Species | null = null;
	const trees = spots(count, apart, seed).map(([x, z]): Planted => {
		// The census reads the place itself, so every seed is another corner of the town.
		const at: [number, number] = [x + 3000 + seed * 211, z - 5000 - seed * 97];
		const seat: Seat = {
			...{ at, named: null, row: null, place: row.place as Place, room: apart * 1.6 },
			...{ wall: 20, girth: null, mappedTall: null }
		};
		const { species, tall, wide } = grown(seat, choose(seat, friend));
		friend = species;
		return { kind: species, x, z, tall, wide };
	});
	const under = spots(Math.round((row.bushes * AREA) / 1000), 1.4, seed + 5000).map(
		([x, z], i): Planted => {
			const tall = 0.9 + 1.3 * chance(seed, i + 40);
			return { kind: 'bush', x, z, tall, wide: tall * 1.1 };
		}
	);
	return [...trees, ...under];
}

/** Shade follows the crowns, and a border runs unevenly as grown ones do. */
const layOf =
	(row: Biome, plants: readonly Planted[], seed: number): Lay =>
	(x, z, out: Green) => {
		const a = Math.atan2(z, x) + seed;
		out.edge = RADIUS + 0.25 * Math.sin(a * 5) + 0.12 * Math.sin(a * 13) - Math.hypot(x, z);
		const { meadow, flowers, bank, damp, wear } = row;
		let near = 0;
		for (const p of plants)
			if (p.kind !== 'bush')
				near = Math.max(near, 1 - Math.hypot(p.x - x, p.z - z) / (p.wide * 0.6 + 0.1));
		const shade = Math.min(row.shade * (0.35 + near), 1);
		return Object.assign(out, { meadow, flowers, bank, damp, wear, shade });
	};

const row = (more: Partial<Biome>): Biome => ({
	...{ place: 'garden', trees: 4, bushes: 0, meadow: 0, flowers: 0, bank: 0 },
	...{ damp: 0, wear: 0.1, shade: 0.4 },
	...more
});
const share: Limits = [0, 1];

export const biomes: Family<Biome> = {
	name: 'plants.biome',
	version: 1,
	about: {
		family: 'biomes',
		grown: 'part',
		from: 'a mixture of trees for each of six places (engine/plants/census.ts), four mixtures of grass, shade under the crowns and wear (engine/meadow/)',
		lacks:
			'there is no biome as one thing in the city yet: trees come from the map and the census, grass from the ground, and nothing joins them. The mixtures of trees are read by asking the census, for MIX is not exported. No nettles, ivy, ferns, reeds or dead wood'
	},
	says: 'In: trees and bushes on 1000 square metres, shares of the grasses. Out: a round piece of it with real crowns, tufts and flowers. These five rows are a first proposal, not what a table in the city says.',
	own: {
		'city-lawn': row({ place: 'square', trees: 4 }),
		park: row({ trees: 8, meadow: 1 }),
		'river-bank': row({ place: 'river', trees: 12, bushes: 24, bank: 1, damp: 0.8, wear: 0 }),
		wood: row({ place: 'wood', trees: 32, bushes: 40, meadow: 0.6, wear: 0.35, shade: 1 }),
		wildflowers: row({ trees: 0, flowers: 1, wear: 0, shade: 0 })
	},
	limits: {
		place: { words: Object.keys(PLACES) },
		...{ trees: [0, 60], bushes: [0, 80] },
		...{ meadow: share, flowers: share, bank: share, damp: share, wear: share, shade: share }
	},
	// Dear because the eye stands in the grass here: the rings of blades around it are full.
	most: { calls: 32, triangles: 1_200_000, mb: 40 },
	cost: (thing, key) => ask(biomes.show!(thing, 1, key)),
	show(thing, seed) {
		const plants = plantsOf(thing, seed);
		const turf = green(layOf(thing, plants, seed), RADIUS);
		const trees = plants.length ? grove(plants, seed) : null;
		const parts = [turf, ...(trees ? [trees] : [])];
		return alone(
			parts,
			{
				update: (frame: Frame) => parts.forEach((part) => part.update!(frame)),
				dispose: () => parts.forEach((part) => part.dispose!())
			},
			[plants, thing]
		);
	}
};
