// The walls and railings of the bridges for whoever moves: a body cannot go through them, a ball
// bounces off them. One low block along each side of a deck, piece by piece, as the street climbs.
import type { Ring } from '../../city/outlines';
import type { HeightAt } from '../../city/height';
import { viaductSolids } from '../giesing/solids';
import { hackerSolids } from '../hacker/seam';
import type { Block } from '../move/solids';
import { lay, onMapAt } from './decks';

/** Metres one piece is long, how thick the edge is, and how high above the pavement it reaches. */
const [PIECE, THICK, HIGH] = [6, 0.45, 1.05];

/** Those of the decks over the river alone. */
export const railsOf = (land: HeightAt): Block[] =>
	lay(land).flatMap((laid) => {
		const { deck, long } = laid;
		const n = Math.max(Math.round(long / PIECE), 1);
		return [-1, 1].flatMap((side) =>
			Array.from({ length: n }, (_, i): Block => {
				const [a, b] = [(i * long) / n, ((i + 1) * long) / n];
				const [out, inner] = [(side * deck.wide) / 2, side * (deck.wide / 2 - THICK)];
				const ring: Ring = [
					onMapAt(deck, a, out),
					onMapAt(deck, b, out),
					onMapAt(deck, b, inner),
					onMapAt(deck, a, inner)
				];
				const levels = [laid.level(a, out), laid.level(b, out)];
				return {
					rings: [ring],
					low: Math.min(...levels) - 0.5,
					high: Math.max(...levels) + HIGH
				};
			})
		);
	});

/** The same with the bridge over the tracks and the viaduct in Giesing. */
export const solidsOf = (land: HeightAt): Block[] =>
	railsOf(land).concat(hackerSolids(), viaductSolids(land));
