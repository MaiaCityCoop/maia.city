// The Alte Pinakothek, 1826-1836: Klenze's gallery in brick, a hundred and fifty metres long, two
// cross wings with a long house between them. Its middle was bombed; since 1957 plain brick fills
// the gap, and one still sees where the old wall ends.
// Metres along the south front from west (x 0) to east (x 151.5), z out over the lawn.
import type { Clay, V2, V3 } from '../kit/clay';
import { onMap } from '../kit/fort';
import { box, gable } from '../kit/shapes';
import { dim, PANES, skin } from '../kit/skins';
import type { Famous } from './index';
import { EAVES, run, type Style, tear, TRIM, tubes } from './pinakothek-bays';

/** From the air the wings are nearly white and the long house is striped: grey sheet, dark panes on
 * both slopes, and a bright band of milky glass along the ridge. */
const PALE = { ...skin('copper', 0xc3cdd8), span: 5.2 };
const SHEET = { ...skin('copper', 0x949ba3), span: 5.2 };
const MILK = skin('plain', 0xd9dad4);
const RIB = skin('plain', 0x8f928e);
const SKYLIGHT = dim(PANES, 0.12);

const SOUTH: [V2, V2] = [
	[-492.1, -1215],
	[-352.1, -1157.1]
];
const WIDE = 151.45;
/** Where the long house begins and ends, and the depth of both parts. */
const LONG = { from: 15.95, to: 135.7, z0: -41, z1: -12.1 };
const WING = { wide: 15.95, deep: 53 };
const BAYS = 25;
/** The bays that were torn open: forty metres on the south side, somewhat less on the north. */
const TORN = { south: [8, 16], north: [9, 16] } as const;

/** A long front of 25 bays with its mended middle; `flip` counts them from the other end. */
function long(
	c: Clay,
	w: number,
	[a, b]: readonly [number, number],
	style: Style,
	door = false
): void {
	const bay = w / BAYS;
	run(c, [0, a * bay], a, style);
	run(c, [a * bay, b * bay], b - a, { old: false, doors: door ? [3] : [] });
	run(c, [b * bay, w], BAYS - b, style);
	tear(c, a * bay, -1);
	tear(c, b * bay, 1);
}

function wing(c: Clay, x: number, side: 1 | -1): void {
	const [a, b] = [x, x + WING.wide];
	const { deep } = WING;
	const old = { old: true, columns: true };
	c.along([a, 0], [b, 0], 0, (w) => run(c, [0, w], 3, old));
	c.along([b, -deep], [a, -deep], 0, (w) => run(c, [0, w], 3, old));
	const [out, inner] = side > 0 ? [b, a] : [a, b];
	const outer: [V2, V2] =
		side > 0
			? [
					[out, 0],
					[out, -deep]
				]
			: [
					[out, -deep],
					[out, 0]
				];
	c.along(...outer, 0, (w) => run(c, [0, w], 9, { ...old, doors: side > 0 ? [4] : [] }));
	for (const [z0, z1] of [
		[0, LONG.z1],
		[LONG.z0, -deep]
	] as const) {
		const back: [V2, V2] =
			side > 0
				? [
						[inner, z1],
						[inner, z0]
					]
				: [
						[inner, z0],
						[inner, z1]
					];
		c.along(...back, 0, (w) => run(c, [0, w], 2, { old: true }));
	}
	c.at(x + WING.wide / 2, 0, 0, Math.PI / 2, () =>
		gable(c, [-deep, -WING.wide / 2, 0, WING.wide / 2], EAVES, 3, PALE, { hips: [7, 7], over: 0.3 })
	);
}

/** Behind the eaves the halls take their light from above: panes in both slopes and a glass ridge. */
function roof(c: Clay): void {
	const { from, to, z0, z1 } = LONG;
	const [mid, half, rise] = [(z0 + z1) / 2, (z1 - z0) / 2, 4];
	gable(c, [from - 6, z0, to + 6, z1], EAVES, rise, SHEET, { over: 0.3 });
	c.at((from + to) / 2, EAVES + rise * 0.76, mid, 0, () => ridge(c, to - from - 1.5, 3.4));
	const n = c.detail ? 23 : 1;
	const [a, b] = [from + 2, to - 2];
	const step = (b - a) / n;
	for (const s of [1, -1]) {
		const at = (t: number, up: number) =>
			[EAVES + rise * (1 - t) + up, mid + s * half * t] as const;
		const [[y0, p], [y1, q]] = [at(0.62, 0.1), at(0.33, 0.1)];
		for (let i = 0; i < n; i++) {
			const [x0, x1] = [a + i * step + 0.12, a + (i + 1) * step - 0.12];
			const ring: V3[] = [
				[x0, y0, p],
				[x1, y0, p],
				[x1, y1, q],
				[x0, y1, q]
			];
			c.flat(s > 0 ? ring : ring.reverse(), SKYLIGHT);
			if (c.detail) box(c, [x0 - 0.12, y0 - 0.3, p], [0.2, 0.45, 0.2], RIB);
		}
	}
}

/** The glazed ridge: low sides of iron and a flat gable of milky panes. */
function ridge(c: Clay, long: number, half: number): void {
	const [low, top] = [0.55, 1.5];
	for (const turn of [0, Math.PI])
		c.at(0, 0, 0, turn, () => {
			c.flat(
				[
					[-long / 2, 0, half],
					[long / 2, 0, half],
					[long / 2, low, half],
					[-long / 2, low, half]
				],
				RIB
			);
			c.flat(
				[
					[-long / 2, low, half],
					[long / 2, low, half],
					[long / 2, top, 0],
					[-long / 2, top, 0]
				],
				MILK
			);
			if (!c.detail) return;
			const n = 46;
			for (let i = 0; i <= n; i++) {
				const x = -long / 2 + (i * long) / n;
				c.flat(
					[
						[x - 0.05, low + 0.03, half],
						[x + 0.05, low + 0.03, half],
						[x + 0.05, top + 0.03, 0],
						[x - 0.05, top + 0.03, 0]
					],
					RIB
				);
			}
		});
	for (const s of [1, -1]) {
		const end: V3[] = [
			[(s * long) / 2, 0, half],
			[(s * long) / 2, 0, -half],
			[(s * long) / 2, low, -half],
			[(s * long) / 2, top, 0],
			[(s * long) / 2, low, half]
		];
		c.flat(s > 0 ? end : end.reverse(), RIB);
	}
}

const make: Famous['model']['make'] = (c, ground) => {
	const y = ground(...onMap(SOUTH, WIDE / 2, -10));
	c.flood = { ground: y, reach: 30, level: 0.45 };
	c.along(...SOUTH, y, () => {
		const { from, to, z0, z1 } = LONG;
		const [a, b] = TORN.south;
		c.along([from, z1], [to, z1], 0, (w) => {
			long(c, w, TORN.south, { old: true, columns: true });
			tubes(
				c,
				Array.from({ length: 7 }, (_, i) => ((a + 1 + i) * w) / BAYS).filter(
					(x) => x < (b * w) / BAYS
				)
			);
		});
		c.along([to, z0], [from, z0], 0, (w) => long(c, w, TORN.north, { old: true }, true));
		wing(c, 0, -1);
		wing(c, WIDE - WING.wide, 1);
		roof(c);
		box(c, [WIDE / 2, EAVES - 0.1, (z0 + z1) / 2], [to - from, 0.1, 1], TRIM, 'down n s e w');
	});
};

export const pinakothek: Famous = {
	model: { name: 'Alte Pinakothek', at: onMap(SOUTH, WIDE / 2, -26.5), reach: 82, near: 80, make },
	patch: {
		name: 'Alte Pinakothek',
		ring: [
			onMap(SOUTH, 60, -10),
			onMap(SOUTH, 60, -44),
			onMap(SOUTH, 92, -44),
			onMap(SOUTH, 92, -10)
		],
		least: 3000
	}
};
