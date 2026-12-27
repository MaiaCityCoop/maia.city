// The ways a roof climbs from the eaves, over any outline the map gives.
import { type Cover, COVERS } from '../../engine/facades/styles';
import type { Family } from '../families';
import type { Limits } from '../limits';
import { ask, listOf, YES_NO } from './alone';
import { COVER, home, plotOf, shareOf } from './house';

export type RoofRow = {
	cover: string;
	/** Rise per metre inwards from the eaves; where it changes, and to what. */
	slope: number;
	bends: number[][];
	/** Metres from the eaves to the highest it may be, and how far it hangs over the wall. */
	most: number;
	eaves: number;
	/** Whether the walls across the longest one stand up to the ridge. */
	gables: string;
};

/** A dome in five straight steps, as bake/colours.ts cuts the city's. */
const dome = (deep: number): Pick<RoofRow, 'slope' | 'bends' | 'most'> => {
	const steps = [0, 0.12, 0.3, 0.5, 0.72, 1];
	const rise = (t: number) => Math.sqrt(1 - (1 - t) ** 2) * deep;
	const slope = (i: number) =>
		(rise(steps[i + 1]!) - rise(steps[i]!)) / ((steps[i + 1]! - steps[i]!) * deep);
	const round = (v: number) => Math.round(v * 1000) / 1000;
	return {
		slope: round(slope(0)),
		bends: steps.slice(1, 5).map((t, i) => [round(t * deep), round(slope(i + 1))]),
		most: deep
	};
};

const limits: Limits = {
	cover: { words: COVERS },
	slope: [0, 9],
	bends: listOf(listOf([0, 60], 2), 0, 8),
	most: [0, 30],
	eaves: [0, 1.5],
	gables: YES_NO
};

export const roofs: Family<RoofRow> = {
	name: 'facades.roof',
	version: 1,
	about: {
		family: 'roofs',
		grown: 'all',
		from: 'slope, bends, highest ridge, overhang, gables and what covers it (bake/roof.ts walks every wall inwards at its own speed); tone, dormers and chimneys from the seed',
		lacks:
			'which roof a house gets is decided in the bake (bake/colours.ts), so a plug changes the city only after a new bake'
	},
	says: 'In: rise per metre, metres, words. Out: whole planes over any outline, each with one exact pitch. A dome is a slope with several bends.',
	own: {
		flat: { cover: 'deck', slope: 0, bends: [], most: 0, eaves: 0, gables: 'no' },
		gabled: { cover: 'tile', slope: 0.93, bends: [], most: 8.6, eaves: 0.5, gables: 'yes' },
		hipped: { cover: 'tile', slope: 0.93, bends: [], most: 8.6, eaves: 0.5, gables: 'no' },
		mansard: {
			cover: 'slate',
			slope: 1.9,
			bends: [[1.7, 0.55]],
			most: 6.8,
			eaves: 0.5,
			gables: 'yes'
		},
		tent: { cover: 'slate', slope: 1.4, bends: [], most: 12, eaves: 0, gables: 'no' },
		dome: { cover: 'copper', ...dome(6), eaves: 0, gables: 'no' }
	},
	limits,
	wrong: ({ bends }) =>
		bends.every(([at], i) => !i || at! > bends[i - 1]![0]!) ? [] : ['the bends do not rise'],
	most: { calls: 2, triangles: 12_000, mb: 3 },
	cost: (row, key) => ask(roofs.show!(row, 1, key)),
	show({ cover, slope, bends, most, eaves, gables }, seed, key) {
		const tones = COVER[cover as Cover];
		// Tents and domes belong on towers and pavilions, whose outline is a square.
		const square = key === 'tent' || key === 'dome';
		return home(
			{
				...plotOf('plain', seed),
				...(square && { front: 12, deep: 12 }),
				...{ row: false, shops: false, cover: cover as Cover, gables: gables === 'yes' },
				roof: tones[Math.floor(shareOf(seed) * tones.length)]!,
				plan:
					slope > 0
						? {
								slope,
								maxHeight: most,
								eaves,
								bends: bends.map(([at, s]) => ({ at: at!, slope: s! }))
							}
						: undefined
			},
			seed
		);
	}
};
