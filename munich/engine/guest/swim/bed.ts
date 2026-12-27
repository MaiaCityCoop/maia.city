// What feet and swimming bodies find under them at the water: gravel, the bed, the lawn, or the deck
// of a bridge for whoever is on it and not below it. The city's own height runs on over a river at
// the level of its banks, so whoever goes down to the water asks here instead.
import type { HeightAt } from '../../../city/height';
import { bedAt, inPlace } from '../../eisbach/plan';
import { inLake } from '../../lake/seam';
import { bareOf, onDeck } from '../../riverside/decks';
import type { Sheet } from '../../water/sheet';

/** Metres under a deck from which on somebody is below the bridge and not on it. */
const UNDER = 1.6;

export class Bed {
	private readonly land: HeightAt;

	constructor(
		/** The city with its bridges. */
		readonly over: HeightAt,
		readonly sheet: Sheet | null
	) {
		this.land = bareOf(over);
	}

	/** Whether somebody whose feet are at `y` stands on a bridge. */
	carried(x: number, y: number, z: number): boolean {
		return onDeck(x, z) && y > this.over(x, z) - UNDER;
	}

	/** Whether the river's own ground lies here, wet or dry: gravel, stones and the bed. */
	mine(x: number, z: number): boolean {
		if (inLake(x, z)) return false;
		if (inPlace(x, z)) return true;
		return !!this.sheet?.read(x, z) && this.sheet.here.edge > 0;
	}

	/** The ground without any bridge. */
	ground(x: number, z: number): number {
		if (inPlace(x, z)) return bedAt(x, z);
		if (inLake(x, z) || !this.mine(x, z)) return this.land(x, z);
		const { level, bed } = this.sheet!.here;
		return level + bed;
	}

	/** What somebody stands on who comes from `y`. */
	floor(x: number, y: number, z: number): number {
		if (this.carried(x, y, z)) return this.over(x, z);
		// Off the water everything is as the city says, hills and all.
		return this.mine(x, z) || onDeck(x, z) ? this.ground(x, z) : this.over(x, z);
	}
}

/**
 * The ground one stands on under the open sky: the city's height runs on over a river at the level
 * of its banks and over a bridge at that of its deck, and somebody in the water is under both.
 * `parts` are those of the city; the one with the river comes when the water is let in.
 */
export function dugOut(over: HeightAt, parts: readonly object[]): HeightAt {
	let bed: Bed | null = null;
	return (x, z) => {
		const high = over(x, z);
		const water = bed ? null : (parts.find((p) => 'sheet' in p) as { sheet: Sheet } | undefined);
		if (water) bed = new Bed(over, water.sheet);
		return bed ? Math.min(high, bed.ground(x, z)) : high;
	};
}
