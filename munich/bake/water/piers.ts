// The piers that stand in the river: the water parts before each and turns back behind it. Their
// places are the ones the bridges are built with (engine/riverside), so stone and current agree.
import type { Pt } from '../../city/geo';
import { BRIDGES } from '../../engine/riverside/bridges';
import { deckOf, frameOf, onMapAt } from '../../engine/riverside/decks';
import type { Pier } from './flow';

/** Metres a pier's nose stands out from under the deck on either side. */
const NOSE = 1;

export const piersOf = (): Pier[] =>
	BRIDGES.flatMap(({ name, piers }) => {
		const deck = deckOf(name);
		const { ux, uz } = frameOf(deck);
		// The Isar runs north-east under every one of them: a pier lies along the stream.
		const along: Pt = ux > 0 ? [uz, -ux] : [-uz, ux];
		return piers.map(({ from, to }) => ({
			at: onMapAt(deck, (from + to) / 2, 0),
			along,
			half: (to - from) / 2,
			long: deck.wide + 2 * NOSE
		}));
	});
