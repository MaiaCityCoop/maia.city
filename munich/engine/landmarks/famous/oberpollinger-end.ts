// Where the Oberpollinger comes down to its neighbours in the east: a house of the same stone a floor
// lower, a scroll that leads down to it, and a narrow plastered house beside the church.
import type { Clay, V3 } from '../kit/clay';
import { balustrade } from '../kit/ornament';
import { box, cornice, ledge } from '../kit/shapes';
import { COPPER, dim, skin } from '../kit/skins';
import { frame, type Hole, oblong, pier, pierced, run } from './kit-neuhauser';
import { pipe } from './kit-neuhauser-fit';
import { gridded } from './oberpollinger-dress';
import { BACK, LIME, SMOOTH, TILES, UP } from './oberpollinger-tips';

type Span = { from: number; to: number };
const FAINT = skin('plaster', 0xc9b8ab);
const PALE = skin('plain', 0xc4bbad);

/** The last house is a floor lower and leads over to its small neighbour. */
export function end(c: Clay, { from, to }: Span): void {
	const w = to - from;
	const eaves = 16.2;
	const holes = [-0.78, 0.78].flatMap((d): Hole[] => [
		{ x: from + w / 2 + d, y: UP.first + 0.5, w: 1.2, h: 2.6, head: 'flat' },
		{ x: from + w / 2 + d, y: UP.first + 4, w: 1.2, h: 1.3, head: 'flat' }
	]);
	gridded(c, oblong(from, UP.first, to, eaves), holes, LIME, SMOOTH);
	for (const x of [from + 0.4, to - 0.4])
		pier(c, x, UP.first + 0.1, 0.7, eaves - UP.first - 0.5, 0.18, SMOOTH);
	run(c, from, to, eaves - 0.4, cornice(0.5, 0.5), SMOOTH, 0.1);
	c.at(from + 0.8, 0, 0.75, 0, () => balustrade(c, w - 1.6, UP.first + 0.05, 0.9, SMOOTH));
	box(c, [from + w / 2, UP.first - 0.25, 0.4], [w - 1.2, 0.3, 0.8], SMOOTH, 'n');
	c.flat(
		[
			[from, eaves, 0.4],
			[to, eaves, 0.4],
			[to, eaves + 6, -6],
			[from, eaves + 6, -6]
		],
		TILES
	);
	const side: V3[] = [
		[from, UP.first, 0],
		[from, UP.first, -BACK],
		[from, eaves, -BACK],
		[from, eaves, 0]
	];
	c.flat(side, LIME);
	c.flat(
		[
			[to, eaves, 0.3],
			[to, eaves, -12],
			[to, eaves + 6, -6]
		],
		LIME
	);
	// Where the high neighbour looks over the low roof.
	c.along([from, 0], [from, -14], 0, (l) =>
		pierced(c, oblong(BACK, eaves - 0.5, l, UP.eaves + 0.4), [], LIME)
	);
}

/** The narrow house: one window on every floor, plaster of a faint rose, a dark gutter. */
export function slim(c: Clay, { from, to }: Span): void {
	const [w, mid, eaves] = [to - from, (from + to) / 2, 15.1];
	const holes: Hole[] = [
		{ x: mid, y: -0.4, w: w - 1, h: 4, head: 'flat', sash: { u: 1.5, v: 0.4, deep: 0.8 } },
		...[5.6, 8.9, 12.1].map((y): Hole => ({ x: mid, y, w: 1.15, h: 1.95, head: 'flat' }))
	];
	pierced(c, oblong(from, -1.5, to, eaves), holes, FAINT, { deep: 0.25, blinds: 20 });
	for (const o of holes.slice(1)) frame(c, o, 0.16, 0.05, PALE);
	run(c, from, to, 4.3, ledge(0.16, 0.3), PALE);
	run(c, from, to, eaves - 0.35, cornice(0.4, 0.35), dim(COPPER, 0.4));
	pipe(c, to - 0.2, 0.4, eaves - 0.3);
	const high = eaves + 5.4;
	c.flat(
		[
			[from, eaves, 0.4],
			[to, eaves, 0.4],
			[to, high, -6],
			[from, high, -6]
		],
		TILES
	);
	c.flat(
		[
			[from, eaves, 0],
			[from, eaves, -6],
			[from, high, -6]
		].reverse() as V3[],
		FAINT
	);
}
