// Where the bridges are and how high one stands on them. Whoever drives, rides or walks over the
// water asks bridged() instead of the bare land; whoever cuts the ground or draws the water may
// ask onDeck() what lies under a bridge.
//
//   const height = bridged(land);        // the land, its one steep hill, and on a bridge its pavement
//
// The two ends come from the map's own bridge outlines, which stop at the water's edge. A deck
// takes the height of the street it meets at both ends, so it follows any better terrain by
// itself. Carriageways lie a kerb lower than the pavement, as everywhere in the city.
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { hackerLand } from '../hacker/seam';
import { hillAt } from './hill';

export type Deck = {
	name: string;
	/** The middles of its two ends, in metres from Marienplatz. */
	from: Pt;
	to: Pt;
	wide: number;
	/** Metres its middle stands above the straight line between the ends. */
	hump: number;
	/**
	 * Real street height at both ends, measured in the open terrain tiles, metres from Marienplatz.
	 * Nobody has to use it; it is there for whoever corrects the land beside the river. Null where it
	 * has not been measured.
	 */
	street: [number, number] | null;
};

const deck = (
	name: string,
	from: Pt,
	to: Pt,
	wide: number,
	hump: number,
	street: [number, number] | null = null
): Deck => ({ name, from, to, wide, hump, street });

export const DECKS = [
	deck('Innere Ludwigsbrücke', [726.02, 579.27], [763.95, 604.56], 29.1, 0.35, [-1.5, -1.5]),
	deck('Äußere Ludwigsbrücke', [822.53, 629.26], [887.63, 648.48], 29.1, 0.3, [-3.1, -2.6]),
	deck('Maximiliansbrücke', [1073.06, 20.96], [1298.84, 86.15], 22.4, 0.3, [-4.6, -2.6]),
	deck('Innere Corneliusbrücke', [297.5, 921.81], [324.74, 956.74], 18.3, 0.35, [-2.2, -1.9]),
	deck('Corneliusbrücke', [339.35, 976.01], [389.73, 1040.38], 18.3, 0.35, [-1.9, -0.7]),
	deck('Reichenbachbrücke', [70.01, 1077.91], [130.51, 1144.55], 21.4, 1.5),
	deck('Wittelsbacherbrücke', [-587.01, 1602.66], [-534.48, 1668.91], 19, 1.5),
	deck('Braunauer Eisenbahnbrücke', [-1079.58, 2086.37], [-1022.58, 2127.02], 10.4, 0.2),
	deck('Braunauer Brücke am Stadtbach', [-1178.07, 2016.04], [-1152.05, 2034.68], 10.4, 0),
	deck('Brudermühlbrücke', [-1211.3, 2769], [-1073.5, 2742.2], 34.6, 2.4),
	deck('Boschbrücke', [528.64, 735.25], [557.98, 773.75], 9, 0.25, [-1.2, -1]),
	deck('Zenneckbrücke', [664.07, 838.3], [717.34, 878.33], 8.8, 0.3, [0.6, 0.6]),
	deck('Luitpoldbrücke', [1438.35, -487.8], [1500.5, -468.58], 17.5, 0.45, [-7.4, -7]),
	deck('Kabelsteg', [1003.12, 291.88], [1056.48, 353.18], 4.7, 2.3, [-6.4, -5.8]),
	deck('Wehrsteg', [893.9, 423.7], [963.3, 298.5], 3.4, 0, [-3.5, -8]),
	deck('Mariannenbrücke', [943.88, 254.04], [974.28, 269.66], 6, 0.5, [-5.9, -6.1]),
	deck('Praterwehrbrücke', [1054.4, 73.6], [1086, 95.4], 8.6, 0.1, [-7.6, -5]),
	deck('Max-Joseph-Brücke', [1686.65, -1329.43], [1755.7, -1282.73], 18.6, 0.5, [-10.2, -11.4])
] as const satisfies readonly Deck[];
export type DeckName = (typeof DECKS)[number]['name'];
export const deckOf = (name: DeckName): Deck => DECKS.find((d) => d.name === name)!;

/** A deck's own frame: metres along it from its first end, and across it to the right. */
export type Frame2 = { long: number; ux: number; uz: number };
export function frameOf({ from, to }: Pick<Deck, 'from' | 'to'>): Frame2 {
	const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
	return { long, ux: (to[0] - from[0]) / long, uz: (to[1] - from[1]) / long };
}
export const onMapAt = (d: Deck, along: number, across: number): Pt => {
	const { ux, uz } = frameOf(d);
	return [d.from[0] + ux * along - uz * across, d.from[1] + uz * along + ux * across];
};

/** Land is asked at so many places across each end, this far back from it and once more behind. */
const ASKED = 5;
const BACK = 1.5;

/** One deck laid on some land. */
export class Laid {
	readonly long: number;
	private readonly ux: number;
	private readonly uz: number;
	private readonly near: Float64Array;
	private readonly far: Float64Array;

	constructor(
		readonly deck: Deck,
		land: HeightAt
	) {
		const { long, ux, uz } = frameOf(deck);
		[this.long, this.ux, this.uz] = [long, ux, uz];
		// The street's own slope is carried on to the very end, so the two meet without a step.
		const reach = (end: number, way: number) =>
			Float64Array.from({ length: ASKED }, (_, i) => {
				const across = (i / (ASKED - 1) - 0.5) * deck.wide;
				const a = land(...onMapAt(deck, end - way * BACK, across));
				const b = land(...onMapAt(deck, end - way * 2 * BACK, across));
				return 2 * a - b;
			});
		this.near = reach(0, 1);
		this.far = reach(long, -1);
	}

	along(x: number, z: number): number {
		return (x - this.deck.from[0]) * this.ux + (z - this.deck.from[1]) * this.uz;
	}
	across(x: number, z: number): number {
		return (z - this.deck.from[1]) * this.ux - (x - this.deck.from[0]) * this.uz;
	}
	covers(x: number, z: number, more = 0): boolean {
		const s = this.along(x, z);
		return (
			s >= -more &&
			s <= this.long + more &&
			Math.abs(this.across(x, z)) <= this.deck.wide / 2 + more
		);
	}

	/** Height of the pavement at a place given in the deck's own frame. */
	level(along: number, across: number): number {
		const v = Math.min(Math.max(across / this.deck.wide + 0.5, 0), 1) * (ASKED - 1);
		const i = Math.min(Math.floor(v), ASKED - 2);
		const f = v - i;
		const a = this.near[i]! * (1 - f) + this.near[i + 1]! * f;
		const b = this.far[i]! * (1 - f) + this.far[i + 1]! * f;
		const t = Math.min(Math.max(along / this.long, 0), 1);
		// Level at both ends and at its highest in the middle, so nobody feels where it begins.
		const rise = Math.sin(t * Math.PI) ** 2;
		return a + (b - a) * t + this.deck.hump * rise;
	}
	at(x: number, z: number): number {
		return this.level(this.along(x, z), this.across(x, z));
	}
}

export const lay = (land: HeightAt): Laid[] => DECKS.map((d) => new Laid(d, land));

/** The deck under or over a place, if there is one. */
export const deckAt = (laid: readonly Laid[], x: number, z: number): Laid | null => {
	for (const one of laid) if (one.covers(x, z)) return one;
	return null;
};

/** The land with its bridges and the hill of the Monopteros: what everybody stands on. */
export function bridged(land: HeightAt): HeightAt {
	const laid = lay(land);
	const all = hackerLand((x, z) => deckAt(laid, x, z)?.at(x, z) ?? land(x, z) + hillAt(x, z));
	below.set(all, land);
	return all;
}
const below = new WeakMap<HeightAt, HeightAt>();
/** The bare land again, from whatever the city calls its height. */
export const bareOf = (height: HeightAt): HeightAt => below.get(height) ?? height;

const flat = lay(() => 0);
/** Whether a bridge covers a place, whatever the land; `more` widens it on every side. */
export const onDeck = (x: number, z: number, more = 0): boolean =>
	flat.some((one) => one.covers(x, z, more));
