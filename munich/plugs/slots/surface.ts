// The skins of the city as numbers alone: brick, plaster, setts and all the others grow from one row
// each, seed included. A stranger's row needs no trust, and a menu can turn it into sliders. The own
// rows are baked (bake/materials/grown); a chosen one is grown when somebody asks for it.
import { grow } from '../../engine/materials/grown';
import {
	BARK,
	DIRT,
	GOLD,
	LAWN,
	MARBLES,
	SHEETS,
	VELVET,
	WOODS
} from '../../engine/materials/grown/rows/crafted';
import { ASPHALTS, COATS, GRANITE, GRAVEL, TILES } from '../../engine/materials/grown/rows/ground';
import { STONES } from '../../engine/materials/grown/rows/stones';
import { cardBytes } from '../../engine/materials/arrays';
import { layerOf, type MaterialName, NAMES, SIDE } from '../../engine/materials/names';
import { block1, block4, halve, squeeze } from '../../engine/materials/squeeze';
import type { Limits } from '../limits';
import type { From, Slot } from '../slot';

const SHARE = [0, 1] as const;
const pair = (list: readonly [number, number]): Limits => ({ list, least: 2, most: 2 });
const some = (list: Limits, least: number, most = least): Limits => ({ list, least, most });
/** Shine: how much it changes, as a share of the whole scale, and how closely it follows lightness. */
const SHINE: Limits = pair([-1, 1]);
const SEED = [0, 99_999] as const;

/** All of one kind keep one set of limits. One layer of the texture arrays is all they may take. */
function kind<T extends { seed: number }>(
	says: string,
	own: Record<string, T>,
	limits: Limits
): Slot<T> {
	const mb = cardBytes('blocks') / NAMES.length / 1e6;
	return {
		name: 'surface',
		version: 1,
		says: `${says} In: sizes in metres, shares from 0 to 1, colours as a camera sees them. Out: a square that fits itself, of the size and brought to the average colour and shine that engine/materials/names.ts gives this surface.`,
		own,
		limits,
		most: { calls: 0, triangles: 0, mb: 3.2 },
		cost: () => ({ calls: 0, triangles: 0, mb })
	};
}

export const laidStones = kind(
	'Stones in courses or arcs, with what lies in their joints.',
	STONES,
	{
		seed: SEED,
		courses: [1, 80],
		long: pair([0.03, 2.6]),
		joint: pair([0, 0.05]),
		round: [0.0005, 0.03],
		crooked: [0, 0.03],
		ragged: [0, 0.02],
		arcs: [0, 6],
		steep: [0.2, 1.2],
		proud: [0, 0.03],
		belly: [0, 0.02],
		tilt: [0, 0.02],
		split: some([0, 6], 3),
		flaked: SHARE,
		shells: pair([0, 1]),
		holes: SHARE,
		stones: some('colour', 1, 8),
		tone: SHARE,
		clouds: some([0, 1], 2),
		grains: some([0, 1], 3),
		film: SHARE,
		filmed: 'colour',
		mortar: 'colour',
		sand: SHARE,
		smear: [0, 0.02],
		moss: SHARE,
		mossy: 'colour',
		shade: [0, 2],
		grit: [0, 0.005],
		shine: SHINE
	}
);

export const coats = kind('Lime and sand pulled flat by a trowel, painted and rained on.', COATS, {
	seed: SEED,
	sand: some([0, 0.3], 3),
	patchy: SHARE,
	pits: pair([0, 1]),
	trowel: some([0, 1], 3),
	paint: 'colour',
	second: 'colour',
	clouds: some([0, 20], 3),
	rain: SHARE,
	washed: [0.02, 3],
	dirt: 'colour',
	cracks: some([0, 40], 3),
	shine: SHINE
});

export const asphalts = kind('Chippings in bitumen, worn, mended and cracked.', ASPHALTS, {
	seed: SEED,
	chips: some([0.003, 0.04], 1),
	bare: SHARE,
	tall: [0, 0.01],
	bitumen: 'colour',
	stone: 'colour',
	tone: SHARE,
	white: SHARE,
	pits: SHARE,
	worn: some([0, 3], 2),
	blots: pair([0, 3]),
	patches: some([0, 60], 3),
	seams: SHARE,
	cracks: some([0, 60], 3),
	shine: SHINE
});

export const granites = kind(
	'Feldspar with quartz and mica between.',
	{ granite: GRANITE },
	{
		seed: SEED,
		grain: [0.001, 0.03],
		quartz: [0.02, 0.9],
		mica: [0.01, 0.6],
		feldspar: 'colour',
		grey: 'colour',
		black: 'colour',
		tone: SHARE,
		worn: [0, 0.002],
		shine: SHINE
	}
);

export const gravels = kind(
	'Loose round stones in heaps.',
	{ gravel: GRAVEL },
	{
		seed: SEED,
		stone: pair([0.003, 0.08]),
		tall: [0, 0.04],
		colours: some('colour', 1, 8),
		tone: SHARE,
		shade: [0, 2],
		shine: SHINE
	}
);

export const roofTiles = kind(
	'Plain tiles with round ends, laid double.',
	{ tiles: TILES },
	{
		seed: SEED,
		across: [2, 24],
		rows: [2, 30],
		arc: [0, 0.8],
		thick: [0, 0.04],
		gap: [0, 0.02],
		slip: [0, 0.2],
		askew: [0, 0.01],
		clay: some('colour', 1, 8),
		tone: SHARE,
		burnt: SHARE,
		pressed: SHARE,
		iron: SHARE,
		soot: SHARE,
		moss: SHARE,
		lichen: SHARE,
		shade: [0, 2],
		grit: [0, 0.003],
		shine: SHINE
	}
);

export const sheets = kind('Metal under years of running water.', SHEETS, {
	seed: SEED,
	metal: 'colour',
	bloom: 'colour',
	fresh: 'colour',
	washed: 'colour',
	years: SHARE,
	water: pair([0.005, 4]),
	run: SHARE,
	mottle: SHARE,
	dents: [0, 0.01],
	shine: SHINE
});

export const leaves = kind(
	'Leaves of gold laid over each other.',
	{ gold: GOLD },
	{
		seed: SEED,
		leaves: [1, 30],
		lap: [0, 0.4],
		gold: 'colour',
		bole: 'colour',
		thin: SHARE,
		bare: SHARE,
		tone: SHARE,
		creases: [0, 0.002],
		shine: SHINE
	}
);

export const woods = kind('A trunk cut lengthwise: rings, pores, knots.', WOODS, {
	seed: SEED,
	laid: { words: ['sheet', 'boards', 'herringbone'] },
	board: pair([0.02, 3]),
	gap: [0, 0.01],
	ring: [0.001, 0.04],
	stray: [0, 3],
	dark: SHARE,
	pore: pair([0.001, 0.1]),
	pores: SHARE,
	black: SHARE,
	knots: [0, 60],
	pale: 'colour',
	deep: 'colour',
	stain: 'colour',
	stained: SHARE,
	tone: SHARE,
	fibre: SHARE,
	grit: [0, 0.003],
	shine: SHINE
});

export const marbles = kind('Lime mud that broke and healed: clouds, lumps, veins.', MARBLES, {
	seed: SEED,
	ground: 'colour',
	cloud: 'colour',
	clouds: some([0, 2], 3),
	lumps: some([0, 1], 2),
	vein: 'colour',
	veins: some([0, 2], 3),
	hairs: some([0, 1], 2),
	flecks: SHARE,
	level: [0.3, 6],
	shine: SHINE
});

export const lawns = kind(
	'Blades of grass, each drawn by itself.',
	{ lawn: LAWN },
	{
		seed: SEED,
		blades: [500, 60_000],
		blade: pair([0.001, 0.2]),
		tall: [0, 0.1],
		greens: some('colour', 1, 8),
		straw: 'colour',
		dry: SHARE,
		earth: 'colour',
		tone: SHARE,
		shade: [0, 2],
		shine: SHINE
	}
);

export const barks = kind(
	'Plates of bark that tore as the trunk grew.',
	{ bark: BARK },
	{
		seed: SEED,
		plate: [0.008, 0.2],
		long: [1, 12],
		deep: [0, 0.05],
		lifted: SHARE,
		weave: [0, 0.05],
		bark: 'colour',
		pale: 'colour',
		crack: 'colour',
		tone: SHARE,
		shade: [0, 2],
		shine: SHINE
	}
);

export const velvets = kind(
	'Pile that a hand has stroked.',
	{ velvet: VELVET },
	{
		seed: SEED,
		cloth: 'colour',
		tuft: [0.0008, 0.01],
		tone: SHARE,
		tall: [0, 0.002],
		stroked: pair([0, 1]),
		shine: SHINE
	}
);

export const dirts = kind(
	'Dust, dried drops and runs on a pane.',
	{ glassDirt: DIRT },
	{
		seed: SEED,
		dust: 'colour',
		dark: 'colour',
		speck: pair([0, 1]),
		drops: some([0, 1], 3),
		run: pair([0, 2]),
		clouds: SHARE,
		shine: SHINE
	}
);

const SLOTS: Slot<any>[] = [
	laidStones,
	coats,
	asphalts,
	granites,
	gravels,
	roofTiles,
	sheets,
	leaves,
	woods,
	marbles,
	lawns,
	barks,
	velvets,
	dirts
];
/** The slot whose rows and limits a surface keeps. */
export const surfaceSlot = (name: MaterialName) => SLOTS.find((s) => Object.hasOwn(s.own, name))!;

/** The unit that grows a chosen surface and squeezes it for its layer: `from.make(...skin('brick'))`.
 * It takes some seconds, so call it where the picture may stand still, or in a worker. */
export const skin = (name: MaterialName) =>
	[
		`surface.${name}`,
		(from: From) => {
			const row = from.use(surfaceSlot(name), name) as { seed: number };
			const done = squeeze(grow(name, SIDE, row), { halve, block1, block4 });
			return { layer: layerOf(name), done, dispose() {} };
		}
	] as const;
