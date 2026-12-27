// One bay of the Neues Rathaus, repeated round the whole block: an arcade, two tall floors with
// tracery, a low third one, and a parapet with a pinnacle on every pier.
import type { Clay } from '../kit/clay';
import { arches } from '../kit/gothic';
import { lamplit, type Opening, surround, wall } from '../kit/openings';
import { dormer, figure, lion, parapet, pinnacle } from '../kit/ornament';
import { box, cornice, lathe, ledge, moulding, polygon, prism } from '../kit/shapes';
import { DARK, dim, LEAD, PANES, skin, type Skin } from '../kit/skins';

export const LIME = skin('ashlar', 0xaba18d);
export const SMOOTH = skin('plain', 0xb0a691);
export const TRACERY = skin('carved', 0xb0a691);
export const RED = skin('brick', 0x9b5a47);
export const ROOF = skin('tiles', 0x87533f);
const FLOWERS = skin('flowers', 0xa8272b);
const SHOP = { ...PANES, tint: [0.95, 0.72, 0.42] as const };

/** Heights over the pavement, in metres: read from the building's proportions against its tower. */
export const FLOORS = { first: 6.6, second: 12.4, third: 17.7, top: 20.9, rail: 22.1, ridge: 31 };

export type Bay = {
	w: number;
	/** The wall between the stone parts: brick in the older, eastern half. */
	field: Skin;
	/** 2 on Marienplatz, 1 in the side streets. */
	rich: 1 | 2;
	balcony?: boolean;
	seed: number;
};

const pair = (w: number, y: number, h: number, wide: number, head: Opening['head']): Opening[] =>
	[0.29, 0.71].map((x) => ({ x: x * w, y, w: wide, h, head }));

function arcade(c: Clay, b: Bay): void {
	const arch: Opening = { x: b.w / 2, y: 0, w: b.w - 1.7, h: 5.5, head: 'point' };
	wall(
		c,
		[0, -1.5, b.w, FLOORS.first],
		[{ ...arch, y: 0, fill: { through: true, deep: 1.6 } }],
		LIME
	);
	const [a, e] = [0.6, b.w - 0.6];
	const n = Math.max(Math.round((e - a) / 1.6), 1);
	c.at(0, 0, -1.55, 0, () => {
		c.flat(
			[
				[a, -1.5, 0],
				[e, -1.5, 0],
				[e, 0.5, 0],
				[a, 0.5, 0]
			],
			SMOOTH
		);
		c.flat(
			[
				[a, 0.5, 0],
				[e, 0.5, 0],
				[e, 5.6, 0],
				[a, 5.6, 0]
			],
			lamplit(c, SHOP, { ...arch, x: 0 }),
			{
				uv: [
					[0, 0],
					[n, 0],
					[n, 1],
					[0, 1]
				]
			}
		);
		if (!c.detail) return;
		for (let i = 0; i <= n; i++)
			box(c, [a + (i * (e - a)) / n, 0.5, 0.06], [0.16, 5.1, 0.12], DARK, 'n up down');
		box(c, [b.w / 2, 3.3, 0.08], [e - a, 0.5, 0.16], SMOOTH, 'n');
	});
	if (c.detail && b.rich > 1) surround(c, arch, 0.28, 0.16, SMOOTH, false);
}

function floors(c: Clay, b: Bay): void {
	const { first, second, third, top } = FLOORS;
	const wide = Math.min(1.55, b.w * 0.3);
	const low = pair(b.w, first + 1.05, 3.5, wide, 'flat');
	const high = pair(b.w, second + 0.95, 3.7, wide, 'point');
	const small: Opening[] = [0.22, 0.5, 0.78].map((x) => ({
		x: x * b.w,
		y: third + 0.7,
		w: b.w * 0.17,
		h: 1.9,
		head: 'flat'
	}));
	const thin = b.rich < 2;
	const glass = { ...LEAD, tint: PANES.tint };
	wall(c, [0, first, b.w, second], low, b.field, {
		lights: 2,
		bars: [0.66],
		frame: SMOOTH,
		glass,
		thin,
		deep: 0.4
	});
	wall(c, [0, second, b.w, third], high, b.field, {
		lights: 2,
		tracery: true,
		frame: SMOOTH,
		glass,
		thin,
		deep: 0.4
	});
	wall(c, [0, third, b.w, top], small, b.field, { frame: SMOOTH, glass, deep: 0.3 });
	const framed = b.rich > 1 ? [...low, ...high] : b.field === RED ? high : [];
	for (const o of framed) surround(c, o, 0.24, 0.1, SMOOTH);
	if (!c.detail) return;
	for (const [y, out] of [
		[first, 0.45],
		[second, 0.35],
		[third, 0.35]
	] as const)
		c.at(0, 0, 0, 0, () =>
			moulding(
				c,
				[
					[0, 0],
					[b.w, 0]
				],
				y - 0.28,
				ledge(out, 0.56),
				SMOOTH,
				false
			)
		);
	if (b.rich > 1) arches(c, [0.5, b.w - 0.5], top - 0.95, 0.8, 0.22, 0.6, SMOOTH);
}

/** The pier between two bays: a shaft from the first floor up, saints in the second, a spire. */
function pier(c: Clay, b: Bay): void {
	const { first, second, rail } = FLOORS;
	box(c, [0, -1.5, 0.12], [1.1, first + 1.5, 0.55], LIME, 'n down');
	const shaft = polygon(c.detail ? 8 : 4, 0.52, Math.PI / 8, 0, 0.1);
	if (b.rich < 2) {
		box(c, [0, first, 0.1], [0.6, rail - first, 0.35], SMOOTH, 'n down');
		pinnacle(c, [0, rail - 0.4, 0], 0.62, 4.2, SMOOTH);
		return;
	}
	if (c.detail)
		lathe(
			c,
			[
				[0.1, first - 1.1],
				[0.52, first - 0.1]
			],
			SMOOTH,
			{ sides: 8 }
		);
	prism(c, shaft, first - 0.1, second + 0.7, SMOOTH);
	prism(c, polygon(c.detail ? 8 : 4, 0.4, Math.PI / 8, 0, 0), second + 0.7, rail, SMOOTH);
	pinnacle(c, [0, rail - 0.3, 0.05], 0.8, 5.4, SMOOTH);
	if (!c.detail) return;
	figure(
		c,
		[0, second + 0.75, 0.5],
		1.95,
		dim(SMOOTH, 0.8 + (b.seed % 3) * 0.08),
		-0.4 + (b.seed % 5) * 0.2
	);
	lathe(
		c,
		[
			[0.1, second + 0.2],
			[0.42, second + 0.7],
			[0, second + 0.72]
		],
		SMOOTH,
		{ sides: 8 }
	);
	c.at(0, second + 2.95, 0.42, 0, () => {
		lathe(
			c,
			[
				[0.42, 0],
				[0.42, 0.35],
				[0.12, 1.2],
				[0, 1.9]
			],
			SMOOTH,
			{ sides: 8, faces: true }
		);
	});
}

/** The long balcony of the first floor with its boxes of geraniums, red from May to October. */
function balcony(c: Clay, b: Bay): void {
	const y = FLOORS.first;
	c.at(0, 0, 1.15, 0, () => {
		if (c.detail) parapet(c, b.w, y, 0.95, SMOOTH, TRACERY);
		else box(c, [b.w / 2, y, -0.15], [b.w, 0.95, 0.3], SMOOTH);
	});
	box(c, [b.w / 2, y - 0.3, 0.55], [b.w, 0.32, 1.35], SMOOTH, 'n');
	if (!c.detail) {
		box(c, [b.w / 2, y + 0.75, 1.3], [b.w - 0.5, 0.45, 0.35], FLOWERS, 'down n');
		return;
	}
	for (const x of [0.14, 0.5, 0.86])
		box(c, [x * b.w, y - 0.85, 0.5], [0.24, 0.6, 0.9], SMOOTH, 'n');
	const n = 4;
	for (let i = 0; i < n; i++) {
		const x = ((i + 0.5) / n) * b.w;
		box(c, [x, y + 0.72, 1.33], [b.w / n - 0.16, 0.2, 0.26], dim(DARK, 2));
		const tall = 0.3 + ((b.seed * 7 + i * 5) % 4) * 0.04;
		box(c, [x, y + 0.86, 1.34], [b.w / n - 0.1, tall, 0.42], FLOWERS, 'down');
		box(c, [x + 0.05, y + 0.62, 1.52], [b.w / n - 0.3, 0.32, 0.16], FLOWERS, 'down n');
	}
}

/** The bay's front, its left pier, its parapet and the dormer in the roof behind. */
export function bay(c: Clay, b: Bay): void {
	arcade(c, b);
	floors(c, b);
	pier(c, b);
	if (b.balcony) balcony(c, b);
	const { top, rail, ridge } = FLOORS;
	if (c.detail)
		moulding(
			c,
			[
				[0, 0],
				[b.w, 0]
			],
			top - 0.15,
			cornice(0.42, 0.5),
			SMOOTH,
			false
		);
	c.at(0, 0, 0.12, 0, () => {
		if (c.detail) parapet(c, b.w, top + 0.3, rail - top - 0.3, SMOOTH, TRACERY);
		else box(c, [b.w / 2, top, -0.15], [b.w, rail - top + 0.1, 0.3], SMOOTH);
	});
	const pitch = (ridge - top) / 9;
	c.at(b.w / 2, top + 1.6, -1.6 / pitch, 0, () => dormer(c, 1.7, 1.5, pitch, SMOOTH, ROOF));
	if (c.detail && b.rich > 1 && b.seed % 2)
		c.at(b.w / 2, rail + 0.16, 0, 0, () => lion(c, [0, 0, 0], 0.7, Math.PI / 2, SMOOTH));
}
