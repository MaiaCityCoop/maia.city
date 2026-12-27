// Which plug stands in which slot. Choices are flat rows, '<where>/<slot>': name, as in
//
//   'all/trees.species.lime': 'fine-3b9f0c2a77de'         the whole world
//   '100232022/blocks': 'plain'                           Munich, the tile its map lies in
//   '10023202221112112:winter/trees': 'balls'             one tile, one season
import type { Season } from '../film/types';

export type Choices = Readonly<Record<string, string>>;
export type Spot = { tile?: string; season?: Season };

/** Hands a slot back to the wider tile, and asks for the city's own. */
const ABOVE = 'above';
const NEWEST = 'newest';

/**
 * The name of the plug, or null for the city's own. A later table lies over the earlier ones, as a
 * shot over its world. Within a table the longest tile wins, and there a season wins over the year.
 */
export function stands(layers: readonly Choices[], slot: string, spot: Spot): string | null {
	const { tile = '', season } = spot;
	for (const table of layers.toReversed())
		for (let n = tile.length; n >= 0; n--) {
			const where = tile.slice(0, n) || 'all';
			for (const row of [`${where}:${season}/${slot}`, `${where}/${slot}`]) {
				const name = table[row];
				if (name && name !== ABOVE) return name === NEWEST ? null : name;
			}
		}
	return null;
}

/** What a shot shows: names by slot. */
export type Mix = Readonly<Record<string, string | undefined>>;

/** A shot's mix as choices for the whole world. */
export const everywhere = (mix: Mix): Choices =>
	Object.fromEntries(
		Object.entries(mix).flatMap(([slot, name]) => {
			if (slot.includes('/'))
				throw new Error(
					`${slot}: a mix names only the slot; a place belongs to the world's choices`
				);
			return name ? [[`all/${slot}`, name]] : [];
		})
	);

/** Every slot that somebody chose something for. */
export const slotsIn = (layers: readonly Choices[]): string[] => [
	...new Set(layers.flatMap((table) => Object.keys(table).map((row) => row.split('/')[1]!)))
];
