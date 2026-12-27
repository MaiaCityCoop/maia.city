// Which tree stands where, and how big it may be. The map names the kind of only a few hundred
// trees; the rest follow from their neighbours, from the place they stand in and from a hash.
import type { Pt } from '../../city/geo';
import { chance, HABIT, type Species } from './species';

export type Place = 'garden' | 'yard' | 'street' | 'square' | 'wood' | 'river';
/** A tree before it is sized: what the map says about it and about its surroundings. */
export type Seat = {
	at: Pt;
	named: Species | null;
	/** Trees of one planted row share a key and with it a kind. */
	row: number | null;
	place: Place;
	/** Metres to the nearest trunk and to the nearest wall. */
	room: number;
	wall: number;
	/** Metres around the trunk, where someone measured. */
	girth: number | null;
	mappedTall: number | null;
};
export type Tree = { at: Pt; species: Species; tall: number; wide: number };

const GENUS: [RegExp, Species][] = [
	[/tilia|linde/i, 'lime'],
	[/aesculus|castanea|kastanie/i, 'chestnut'],
	[/platan/i, 'plane'],
	[/robinia|gleditsia|sophora|cladrastis|ginkgo/i, 'robinia'],
	[/prunus|cherry|kirsch|malus|davidia/i, 'cherry'],
	[/acer|ahorn|quercus|juglans|walnut|celtis/i, 'maple'],
	[/carpinus|fagus|ulmus|buche/i, 'hornbeam'],
	[/populus|pappel/i, 'poplar'],
	[/betula|birke|salix/i, 'birch'],
	[/picea|abies|fichte|pinus/i, 'spruce']
];

/** The kind the map's own tags name, if they name one. */
export function named(tags: Record<string, string> | null | undefined): Species | null {
	if (!tags) return null;
	const words = ['genus', 'species', 'genus:de', 'species:de', 'taxon'].map((k) => tags[k] ?? '');
	const hit = GENUS.find(([like]) => words.some((w) => like.test(w)));
	if (hit) return hit[1];
	return tags.leaf_type === 'needleleaved' ? 'spruce' : null;
}

type Mix = Partial<Record<Species, number>>;
const MIX: Record<Place, Mix> = {
	garden: { lime: 30, chestnut: 26, maple: 24, plane: 10, hornbeam: 10 },
	yard: {
		maple: 24,
		birch: 13,
		cherry: 14,
		hornbeam: 12,
		lime: 13,
		spruce: 10,
		robinia: 9,
		chestnut: 5
	},
	street: { lime: 36, maple: 28, robinia: 13, plane: 7, chestnut: 9, hornbeam: 7 },
	square: { chestnut: 30, lime: 25, maple: 18, plane: 15, robinia: 12 },
	wood: {
		maple: 30,
		hornbeam: 24,
		lime: 15,
		birch: 8,
		robinia: 8,
		chestnut: 6,
		spruce: 6,
		poplar: 3
	},
	// Broad crowns line the quays in photographs; a column is one tree in thirty.
	river: {
		maple: 32,
		lime: 22,
		hornbeam: 16,
		chestnut: 10,
		robinia: 9,
		birch: 5,
		poplar: 3,
		plane: 3
	}
};

function draw(mix: Mix, dice: number): Species {
	const list = Object.entries(mix) as [Species, number][];
	let left = dice * list.reduce((n, [, share]) => n + share, 0);
	for (const [species, share] of list) if ((left -= share) <= 0) return species;
	return list.at(-1)![0];
}

/** Beer gardens and squares everyone in Munich knows by their trees: x, z, radius. */
const KNOWN: [number, number, number, Species][] = [
	// The beer garden of the Viktualienmarkt sits under chestnuts.
	[62, 250, 42, 'chestnut']
];

const PATCH = 70;

/** Neighbours are often alike: each patch of town has a leading kind, most of its trees follow. */
function leading([x, z]: Pt, mix: Mix): Species {
	const i = Math.floor(x / PATCH + chance(Math.floor(z / PATCH), 7));
	const j = Math.floor(z / PATCH);
	return draw(mix, chance(i, j));
}

export function choose(seat: Seat, friend: Species | null): Species {
	const [x, z] = seat.at;
	if (seat.named) return seat.named;
	const known = KNOWN.find(([a, b, r]) => Math.hypot(x - a, z - b) < r);
	if (known) return known[3];
	const mix = MIX[seat.place];
	// A column stands alone among broad crowns; it never makes a whole avenue or a whole patch.
	const { poplar: _, ...broad } = mix;
	if (seat.row !== null) return draw(broad, chance(seat.row, 3));
	const dice = chance(x, z);
	if (friend && friend !== 'poplar' && dice < 0.7) return friend;
	return dice < 0.8 && seat.place !== 'wood' && seat.place !== 'yard'
		? leading(seat.at, broad)
		: draw(mix, chance(z, x));
}

/**
 * Height and crown for a tree of a kind. Neighbours and walls hold a crown back, and a tree held
 * back stays lower; young trees are among the old ones.
 */
export function grown(seat: Seat, species: Species): Tree {
	const { tall, wide } = HABIT[species];
	const [x, z] = seat.at;
	const old = 0.3 + 0.7 * chance(x + 3, z) ** 0.7;
	const age = seat.girth ? Math.min(Math.max(seat.girth / 2.2, 0.05), 1) : old;
	let height = seat.mappedTall ?? tall[0] + (tall[1] - tall[0]) * age * 0.94;
	height = Math.min(Math.max(height, tall[0]), tall[1]);
	const ratio = wide[0] + (wide[1] - wide[0]) * chance(z, x + 5);
	const most = Math.min(seat.room * 1.5 + 2.5, Math.max(seat.wall, 0.6) * 2 + 2.2);
	const width = Math.min(height * ratio, most);
	// A crown squeezed to less than its kind can live with means a lower tree.
	height = Math.max(Math.min(height, width / (wide[0] * 0.8)), tall[0]);
	return {
		at: seat.at,
		species,
		tall: height,
		wide: Math.min(Math.max(width, height * wide[0] * 0.55), height * wide[1])
	};
}
