// How the fronts of the Justizpalast are put together: nine axes between a middle of five and the
// corners, which have one great window between half columns, statues and stone needles.
import type { Clay, V2 } from '../kit/clay';
import { column } from '../kit/ornament';
import { box, cornice, moulding, prism } from '../kit/shapes';
import { evenly, front, type Front, LEVEL, type Post, RUSTIC, STONE, TRIM } from './justiz-fronts';
import { bentGable, obelisk, run, shield, trio } from './kit-justiz';
import { type Gate, rail } from './kit-storey';

type Piece = (c: Clay, w: number) => void;
const strips = (n: number, w: number, edge = 0): Post[] =>
	Array.from({ length: n + 1 }, (_, i) => ({
		x: Math.min(Math.max(edge + (i * (w - 2 * edge)) / n, 0.45), w - 0.45),
		kind: 'strip'
	}));

/** A quiet stretch: `n` axes with strips of stone between them. */
export const wing =
	(n: number, gate?: Gate): Piece =>
	(c, w) =>
		front(c, w, { axes: evenly(n, w), posts: strips(n, w), gate, quiet: true });

/** The side of a corner that steps forward: `end` says where its pilaster and needle stand. */
export const flank =
	(end: 0 | 1): Piece =>
	(c, w) => {
		const x = end ? w - 0.75 : 0.75;
		const axes = evenly(2, w - 1.8).map((a) => a + (end ? 0.2 : 1.6));
		front(c, w, { axes, wide: 1.6, posts: [{ x, kind: 'pilaster' }] });
	};

/** A corner seen from its broad side: the middle axis stands before the others. */
export const corner: Piece = (c, w) => {
	const [a, b] = [w / 2 - 4.2, w / 2 + 4.2];
	const side = (x0: number, x1: number, outer: number) =>
		c.at(x0, 0, 0, 0, () =>
			front(c, x1 - x0, {
				axes: [(x1 - x0) / 2 + (outer ? -0.45 : 0.45)],
				wide: 1.15,
				hoods: ['bent'],
				posts: [{ x: outer ? x1 - x0 - 0.7 : 0.7, kind: 'pilaster', on: 'needle' }]
			})
		);
	side(0, a, 0);
	side(b, w, 1);
	c.at(a, 0, 0.75, 0, () =>
		front(c, b - a, {
			axes: [4.2],
			wide: 2.5,
			hoods: ['bent'],
			proud: 0.75,
			posts: [0.9, 2.2, 6.2, 7.5].map((x, i) => ({
				x,
				kind: 'column',
				on: i % 3 ? undefined : 'figure'
			}))
		})
	);
};

/** A block over the eaves, `h` metres high, that carries the arms or a gable. */
function attic(c: Clay, [x0, x1]: V2, deep: number, h: number): void {
	const ring: V2[] = [
		[x0, 0],
		[x1, 0],
		[x1, -deep],
		[x0, -deep]
	];
	const y = LEVEL.eaves;
	prism(c, ring, y, y + h, STONE, { top: TRIM });
	if (c.detail) moulding(c, ring, y + h - 0.7, cornice(0.5, 0.8), TRIM);
	else
		moulding(
			c,
			ring,
			y + h - 0.5,
			[
				[0, 0],
				[0.45, 0.2],
				[0.45, 0.6]
			],
			TRIM
		);
}

const middle = (n: number, w: number, kind: Post['kind'], on?: Post['on']): Front => ({
	axes: evenly(n, w, 0.9),
	wide: 2.1,
	hoods: ['bent', 'point', 'bent', 'point', 'bent'],
	posts: Array.from({ length: n + 1 }, (_, i) => ({ x: 0.95 + (i * (w - 1.9)) / n, kind, on }))
});

/** The north side towards the old botanical garden: six columns, statues, and the king's arms. */
export const north: Piece = (c, w) => {
	const f = middle(5, w, 'column', 'figure');
	front(c, w, { ...f, doors: [2], sill: 0.15, pavement: -0.46 });
	c.at(0, 0, -1.4, 0, () => {
		attic(c, [1.4, w - 1.4], 6, 3);
		const y = LEVEL.eaves + 3;
		shield(c, [w / 2, y - 0.4, 0.2], 4.4, TRIM);
		for (const s of [1, -1]) obelisk(c, [w / 2 + s * (w / 2 - 2.4), y, -1], 0.8, 4.6, TRIM);
	});
};

/** The south side: pilasters, a bent gable with the arms, Justice on it, a porch for carriages. */
export const south: Piece = (c, w) => {
	front(c, w, { ...middle(5, w, 'pilaster'), doors: [1, 2, 3], sill: 1, pavement: 0.66 });
	const [a, b] = [w / 2 - 9.4, w / 2 + 9.4];
	c.at(0, 0, 0.1, 0, () => {
		bentGable(c, [a, b], LEVEL.eaves + 0.5, 4.4, TRIM, { out: 0.8, field: STONE, back: true });
		box(c, [w / 2, LEVEL.eaves, -0.4], [b - a, 0.6, 1.2], TRIM, 'down');
		shield(c, [w / 2, LEVEL.eaves + 0.9, 0.2], 3.2, TRIM);
		trio(c, [w / 2, LEVEL.eaves + 4.9, -0.2], 4.6, TRIM);
	});
	for (const x of [1.6, w - 1.6]) obelisk(c, [x, LEVEL.rail, -0.6], 0.8, 5.2, TRIM);
	porch(c, w / 2);
};

/** Three open arches wide, with the balcony of the first floor on top. */
function porch(c: Clay, x: number): void {
	const [half, out, y] = [8.6, 2.6, 5.7];
	if (!c.detail) {
		box(c, [x, y, out / 2], [half * 2 + 1.2, 2, out], TRIM, 'n down');
		return;
	}
	for (const s of [-1, -0.36, 0.36, 1]) {
		box(c, [x + s * half, LEVEL.bed, out - 0.55], [1.2, 1.5 - LEVEL.bed, 1.2], RUSTIC, 'down');
		column(c, [x + s * half, 1.5, out - 0.55], 0.4, y - 1.5, TRIM);
	}
	box(c, [x, y, out / 2], [half * 2 + 1.2, 0.9, out], TRIM, 'n');
	c.at(x - half - 0.6, 0, out, 0, () => {
		run(c, [0, half * 2 + 1.2], y + 0.5, cornice(0.3, 0.5), TRIM);
		rail(c, half * 2 + 1.2, y + 1, 1.1, TRIM);
	});
}

/** The back towards the newer courthouse: flat, with pilasters on its middle alone. */
export const west: Piece = (c, w) => {
	const [a, b] = [w / 2 - 14, w / 2 + 14];
	for (const [x0, x1] of [
		[0, a],
		[b, w]
	] as const)
		c.at(x0, 0, 0, 0, () => wing(6)(c, x1 - x0));
	c.at(a, 0, 0.4, 0, () =>
		front(c, b - a, { ...middle(5, b - a, 'pilaster'), proud: 0.4, quiet: true })
	);
};

/** Six axes beside the bow, with a needle over the pilaster at the corner of the house. */
export const beside =
	(end: 0 | 1): Piece =>
	(c, w) => {
		const x = end ? w - 0.8 : 0.8;
		const axes = evenly(6, w - 1.6).map((a) => a + (end ? 0 : 1.6));
		const between = strips(6, w - 1.6).map((p) => ({ ...p, x: p.x + (end ? 0 : 1.6) }));
		front(c, w, { axes, posts: [...between, { x, kind: 'pilaster', on: 'needle' }] });
	};
