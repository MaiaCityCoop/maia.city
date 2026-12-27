// The Staatstheater am Gärtnerplatz, 1864-1865 by Franz Michael Reiffenstuel, who had the
// Nationaltheater in mind: a wedge between two streets that shows its narrow end to the round
// square, with a temple front over three arches, a balcony, and Thalia on the point of the gable.
// Its frame: the middle of the porch, x to the west along the front, z out over the square.
import type { Clay, V2 } from '../kit/clay';
import { pediment, pilaster, urn } from '../kit/classic';
import type { Opening } from '../kit/openings';
import { balustrade, column, figure, limb } from '../kit/ornament';
import { box, cap, cornice, ledge } from '../kit/shapes';
import { BRONZE, OAK } from '../kit/skins';
import type { Famous } from '.';
import { body } from './gaertnerplatz-body';
import { trim, windowed } from './kit-churches';
import { frame } from './kit-gothic';
import {
	BASE,
	crown,
	EAST,
	FIELD,
	FIRST,
	FLOOR,
	GLASS,
	HALF,
	ORDER,
	OUT,
	SHEET,
	STEP,
	TOP,
	TRIM,
	WALL,
	WEST
} from './gaertnerplatz-parts';

const AXES = [-3.5, 0, 3.5];

/** The open porch: three arches to the square, one to each side, and the doors behind them. */
function porch(c: Clay): void {
	const n = c.detail ? 4 : 1;
	for (let i = 0; i < n; i++) {
		const d = 1.6 * (1 - i / n);
		const y = (FLOOR * (i + 1)) / n;
		box(c, [0, -1.5, d / 2 - 0.4], [2 * HALF + 1, 1.5 + y, d + 0.8], STEP, 'n down');
	}
	box(c, [0, -1.5, -OUT / 2 - 0.3], [2 * HALF, 1.5 + FLOOR, OUT], STEP, 'down');
	const arch = (x: number): Opening => ({ x, y: 0, w: 2.35, h: 4.95, head: 'round' });
	const through = { through: true, deep: 0.75 };
	c.at(0, 0, 0, 0, () => {
		windowed(
			c,
			[-HALF, FLOOR, HALF, FIRST],
			AXES.map((x) => ({ ...arch(x), y: FLOOR, h: 4.6, fill: through })),
			BASE
		);
		for (const x of AXES) {
			frame(c, { ...arch(x), y: FLOOR, h: 4.6 }, 0.3, 0.12, TRIM, false);
			box(c, [x, FLOOR + 4.4, 0.16], [0.45, 0.8, 0.32], TRIM, 'n');
		}
	});
	const sides: [V2, V2][] = [
		[
			[HALF, 0],
			[HALF, -OUT]
		],
		[
			[-HALF, -OUT],
			[-HALF, 0]
		]
	];
	for (const [a, b] of sides)
		c.along(a, b, 0, (w) => {
			const open: Opening = { ...arch(w / 2 + (a[0] > 0 ? -0.8 : 0.8)), y: FLOOR, h: 4.6 };
			windowed(c, [0, -1.5, w, FIRST], [{ ...open, fill: { through: true, deep: 0.55 } }], BASE);
			frame(c, open, 0.3, 0.12, TRIM, false);
			trim(c, run(0, w), FIRST - 0.6, ledge(0.3, 0.7), TRIM, false);
		});
	// The same walls from inside the porch.
	if (c.detail)
		for (const s of [1, -1]) {
			const x = s * (HALF - 0.55);
			c.along(s > 0 ? [x, -4.2] : [x, 0], s > 0 ? [x, 0] : [x, -4.2], 0, (w) => {
				const u = s > 0 ? 4.2 - OUT / 2 + 0.8 : OUT / 2 - 0.8;
				const hole = { ...arch(u), y: FLOOR, h: 4.6, fill: { through: true, deep: 0.01 } };
				windowed(c, [0, FLOOR, w, FIRST - 0.4], [hole], WALL);
			});
		}
	c.at(0, 0, -4.2, 0, () =>
		windowed(
			c,
			[-HALF, FLOOR, HALF, FIRST],
			AXES.map((x) => ({ ...arch(x), y: FLOOR, w: 2, h: 4, fill: { ...GLASS, frame: OAK } })),
			WALL
		)
	);
	cap(
		c,
		[
			[-HALF, 0],
			[HALF, 0],
			[HALF, -4.2],
			[-HALF, -4.2]
		],
		FIRST - 0.4,
		TRIM,
		true
	);
	if (!c.detail) return;
	for (const x of [-1.75, 1.75]) lamp(c, x);
}
const run = (x0: number, x1: number, z = 0): V2[] => [
	[x0, z],
	[x1, z]
];

/** A lantern on an iron arm, on the piers between the arches. */
function lamp(c: Clay, x: number): void {
	limb(c, [x, 4.4, 0], [x, 4.6, 0.7], 0.035, BRONZE);
	box(c, [x, 3.7, 0.7], [0.34, 0.62, 0.34], GLOW, 'none');
	box(c, [x, 4.32, 0.7], [0.44, 0.1, 0.44], BRONZE, 'none');
	box(c, [x, 3.62, 0.7], [0.3, 0.08, 0.3], BRONZE, 'none');
}
const GLOW = GLASS.glass!;

/** The temple front: four Corinthian columns before three tall windows, and the balcony. */
function temple(c: Clay): void {
	box(c, [0, FIRST - 0.35, 0.55], [2 * HALF + 0.8, 0.4, 2.1], TRIM, 'n');
	trim(
		c,
		[[-HALF - 0.1, 0], ...run(-HALF, HALF), [HALF + 0.1, 0]],
		FIRST - 1,
		cornice(0.5, 0.7),
		TRIM,
		false
	);
	if (c.detail)
		for (const x of [-5.1, -1.9, -1.6, 1.6, 1.9, 5.1])
			box(c, [x, FIRST - 1.2, 0.6], [0.3, 0.85, 1.3], TRIM, 'n');
	c.at(-HALF - 0.3, 0, 1.55, 0, () => balustrade(c, 2 * HALF + 0.6, FIRST + 0.05, 1, TRIM));
	for (const x of [-HALF - 0.15, -1.75, 1.75, HALF + 0.15])
		box(c, [x, FIRST, 1.4], [0.42, 1.15, 0.42], TRIM, 'down');
	for (const s of [-1, 1])
		c.along(
			s > 0 ? [HALF + 0.3, 1.5] : [-HALF - 0.3, 0.1],
			s > 0 ? [HALF + 0.3, 0.1] : [-HALF - 0.3, 1.5],
			0,
			(w) => balustrade(c, w, FIRST + 0.05, 1, TRIM)
		);
	c.at(0, 0, -0.75, 0, () => {
		const windows = AXES.map(
			(x): Opening => ({ x, y: FIRST + 0.35, w: 2.05, h: 5.9, head: 'round' })
		);
		windowed(c, [-HALF, FIRST - 0.2, HALF, ORDER + 0.1], windows, WALL, GLASS);
		for (const o of windows) frame(c, o, 0.28, 0.14, TRIM, false);
	});
	// The ceiling between the columns and the wall behind them.
	box(c, [0, ORDER - 0.02, -0.41], [2 * HALF, 0.4, 1.1], TRIM, 'n e w up');
	for (const x of [-5.05, -1.75, 1.75, 5.05])
		if (c.detail) column(c, [x, FIRST + 0.05, -0.2], 0.42, ORDER - FIRST - 0.05, TRIM, 'leafed');
		else box(c, [x, FIRST, -0.2], [0.8, ORDER - FIRST, 0.8], TRIM, 'n up down');
	for (const [a, b] of [
		[
			[HALF, 0.1],
			[HALF, -OUT]
		],
		[
			[-HALF, -OUT],
			[-HALF, 0.1]
		]
	] as [V2, V2][])
		c.along(a, b, 0, (w) => {
			const o: Opening = { x: w / 2, y: FIRST + 0.8, w: 1.7, h: 5, head: 'round' };
			windowed(c, [0, FIRST - 0.2, w, TOP], [o], WALL, GLASS);
			frame(c, o, 0.28, 0.14, TRIM);
			for (const x of c.detail ? [0.5, w - 0.5] : [])
				pilaster(c, x, FIRST, 0.85, ORDER - FIRST, 0.16, TRIM);
			crown(c, 0, w);
		});
	c.at(0, 0, 0.1, 0, () => {
		crown(c, -HALF, HALF);
		pediment(c, [-HALF - 0.1, HALF + 0.1], TOP + 0.1, 2.7, TRIM, {
			out: 0.65,
			field: FIELD,
			deep: 18,
			roof: SHEET
		});
		// The eaves of its roof along both sides, back to the hall.
		for (const x of [-HALF - 0.45, HALF + 0.45])
			box(c, [x, TOP - 0.05, -9], [0.95, 0.38, 18], TRIM, 'n s');
	});
	muses(c);
}

/** Thalia over the point of the gable, and small figures in its field: shapes, not portraits. */
function muses(c: Clay): void {
	const top = TOP + 3.3;
	box(c, [0, top - 0.6, 0.2], [1.3, 0.9, 1.1], TRIM, 'down');
	figure(c, [0, top + 0.3, 0.2], 2.7, TRIM);
	if (!c.detail) return;
	for (const s of [-1, 1]) {
		urn(c, [s * (HALF + 0.2), TOP + 0.9, 0.2], 1.3, TRIM);
		for (const [x, h] of [
			[0.75, 1.75],
			[1.75, 1.35],
			[2.7, 0.95]
		] as const)
			figure(c, [s * x, TOP + 0.2, 0.25], h, TRIM, s * 0.3);
	}
}

/** The two narrow wings beside the porch, one window wide, with a railing of stone on top. */
function wings(c: Clay): void {
	for (const [a, b] of [
		[EAST, [-HALF, -OUT]],
		[[HALF, -OUT], WEST]
	] as [V2, V2][])
		c.along(a, b, 0, (w) => {
			const x = w / 2;
			const door: Opening = { x, y: 0.1, w: 2, h: 4.6, head: 'round' };
			const tall: Opening = { x, y: FIRST + 1, w: 1.8, h: 4.7, head: 'round' };
			windowed(
				c,
				[0, -1.5, w, FIRST - 0.4],
				[{ ...door, fill: { glass: OAK, deep: 0.5 } }],
				BASE,
				GLASS
			);
			windowed(c, [0, FIRST - 0.4, w, TOP], [tall], WALL, GLASS);
			frame(c, tall, 0.3, 0.16, TRIM);
			frame(c, door, 0.26, 0.1, TRIM, false);
			trim(c, run(0, w), FIRST - 0.6, ledge(0.3, 0.7), TRIM, false);
			for (const u of c.detail ? [0.5, w - 0.5] : [])
				pilaster(c, u, FIRST, 0.85, ORDER - FIRST, 0.2, TRIM);
			crown(c, 0, w);
			c.at(0, 0, 0.2, 0, () => balustrade(c, w, TOP, 1.1, TRIM));
			if (c.detail) box(c, [x, tall.y - 0.55, 0.25], [2.6, 0.28, 0.5], TRIM, 'n');
		});
}

export const gaertnerplatz: Famous = {
	model: {
		name: 'Gärtnerplatztheater',
		at: [-11, 715],
		reach: 57,
		near: 90,
		make(c, ground) {
			const y = ground(24, 666);
			c.flood = { ground: y, reach: 30, level: 0.8 };
			c.at(20.4, y, 672.6, 0.4556 + Math.PI, () => {
				porch(c);
				temple(c);
				wings(c);
				body(c);
			});
		}
	},
	patch: {
		name: 'Gärtnerplatztheater',
		ring: [
			[-15, 711],
			[-8, 711],
			[-8, 719],
			[-15, 719]
		],
		least: 3000
	}
};
