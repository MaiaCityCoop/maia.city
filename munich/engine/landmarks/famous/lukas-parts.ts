// What the parts of St. Lukas share: its brick and yellow stone, and a wall as Albert Schmidt
// drew it, with flat strips at its ends, a frieze of round arches on top and windows in pairs.
import type { Clay, V2 } from '../kit/clay';
import { type Opening, surround, wall } from '../kit/openings';
import { box, cornice, moulding } from '../kit/shapes';
import { skin } from '../kit/skins';
import { roundArches } from './kit-churches';
import { churchWall } from './kit-yonder';

export const BRICK = skin('brick', 0xb48c6b);
export const STONE = skin('plain', 0xd6c09c);
export const ASHLAR = skin('ashlar', 0xbfa988);
/** Copper as the river sees it: a grey green, and nearly black on the hoods of the two towers. */
export const GREEN = skin('copper', 0x95a896);
export const BROWN = skin('copper', 0x55504a);
/** Stone around the bigger windows, wide enough to show from across the river. */
export const RIM = { skin: STONE, wide: 0.3 };
export const LIGHTS = {
	lights: 2,
	bars: [0.5],
	tracery: true,
	frame: STONE,
	deep: 0.6,
	bar: 0.14,
	thin: true
};

/** One wall from a to b on the plan with its strips, frieze, cornice and framed windows. */
export function side(
	c: Clay,
	a: V2,
	b: V2,
	[y0, y1]: readonly [number, number],
	holes: (w: number) => Opening[],
	{ strips = 0.8, frieze = true, plinth = false } = {}
): void {
	c.along(a, b, 0, (w) => {
		const open = holes(w);
		if (!c.detail) {
			churchWall(c, [0, y0, w, y1 - 0.5], open, BRICK, LIGHTS, RIM);
			wall(c, [0, y1 - 0.5, w, y1], [], STONE);
			return;
		}
		wall(c, [0, y0, w, y1], open, BRICK, LIGHTS);
		for (const o of open) surround(c, o, 0.2, 0.12, STONE);
		if (strips)
			for (const x of [strips / 2, w - strips / 2])
				box(c, [x, y0, 0.12], [strips, y1 - y0 - 0.4, 0.24], BRICK, 'n down');
		if (frieze) roundArches(c, [strips, w - strips], y1 - 1.5, 0.7, 0.2, 1, STONE);
		const foot: V2[] = [
			[0, 0],
			[w, 0]
		];
		moulding(c, foot, y1 - 0.65, cornice(0.45, 0.6), STONE, false);
		if (plinth) moulding(c, foot, 0, PLINTH, ASHLAR, false);
	});
}
const PLINTH: V2[] = [
	[0.3, -4],
	[0.3, 1.4],
	[0, 1.7]
];

/** `n` round-headed windows spread over a wall. */
export const windows =
	(n: number, y: number, w: number, h: number) =>
	(length: number): Opening[] =>
		Array.from(
			{ length: n },
			(_, i): Opening => ({ x: ((i + 0.5) * length) / n, y, w, h, head: 'round' })
		);
