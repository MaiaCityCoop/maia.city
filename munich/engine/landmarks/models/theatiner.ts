// The Theatinerkirche, 1663-1768: the ochre church that brought the Roman baroque over the Alps.
// The dome is 71 m high, the towers 66 m. Metres along the front from south (x 0) to north (x 52),
// and z out over Odeonsplatz; the church lies behind it at negative z.
import type { Clay, V2, V3 } from '../kit/clay';
import { entablature, pediment, pilaster, urn, volute } from '../kit/classic';
import { type Opening, sheet, outline, surround, wall } from '../kit/openings';
import { clock, column, figure, finial, limb, lump } from '../kit/ornament';
import {
	box,
	cap,
	cornice,
	gable,
	lathe,
	ledge,
	moulding,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { COPPER, DARK, dim, LEAD, OAK, skin } from '../kit/skins';
import type { Model } from './model';

const OCHRE = skin('plaster', 0xd9b264);
const TRIM = skin('plain', 0xe1c282);
const MARBLE = skin('plain', 0xe6e0d2);
const ROOFS = skin('tiles', 0x87533f);
const DOMED = dim(COPPER, 0.82);
const [FROM, TO, AXIS] = [9.5, 41.2, 25.1];
const FIRST = 14.6;
const SECOND = 26.6;

function niche(c: Clay, x: number, y: number, h: number): void {
	const o: Opening = { x, y, w: h * 0.42, h, head: 'round' };
	surround(c, o, 0.3, 0.16, TRIM);
	c.at(0, 0, 0.03, 0, () => sheet(c, outline(o, c.detail), [], dim(OCHRE, 0.62)));
	box(c, [x, y - 0.4, 0.3], [h * 0.6, 0.4, 0.7], TRIM, 'n');
	figure(c, [x, y, 0.34], h * 0.74, MARBLE);
}

/** The front Cuvillies finished in 1768: two orders, a gable, scrolls, and saints in marble. */
function front(c: Clay): void {
	c.at(FROM, 0, 1.5, 0, () => {
		lower(c, TO - FROM, AXIS - FROM);
		upper(c, TO - FROM, AXIS - FROM);
	});
	flanks(c);
}

function lower(c: Clay, w: number, mid: number): void {
	const door: Opening = { x: mid, y: 0, w: 3.7, h: 7.2, head: 'round' };
	const sideDoors = [-9.6, 9.6].map(
		(d): Opening => ({ x: mid + d, y: 0, w: 2.3, h: 4.6, head: 'flat' })
	);
	wall(c, [0, -1.5, w, FIRST], [door, ...sideDoors], OCHRE, { glass: OAK, deep: 1 });
	for (const o of [door, ...sideDoors]) surround(c, o, 0.42, 0.24, TRIM, false);
	for (const x of [1.2, 6.9, 11.2, w - 11.2, w - 6.9, w - 1.2])
		pilaster(c, x, 0, 1.45, 12.1, 0.45, TRIM);
	for (const d of [-3.4, 3.4]) {
		column(c, [mid + d, 0, 1.2], 0.72, 12.1, TRIM);
		box(c, [mid + d, 12.1, 0.7], [1.9, 2.5, 1.9], TRIM, 'n');
	}
	pediment(c, [mid - 2.9, mid + 2.9], 8.3, 1.7, TRIM, { out: 0.6 });
	for (const d of [-9.6, 9.6]) niche(c, mid + d, 6.6, 4);
	entablature(c, [0, w], 12.1, 2.5, 1.15, TRIM, 0.45);
}

function upper(c: Clay, w: number, mid: number): void {
	const window: Opening = { x: mid, y: 16.4, w: 3.6, h: 7, head: 'round' };
	wall(c, [4.2, FIRST, w - 4.2, SECOND], [window], OCHRE, {
		lights: 3,
		bars: [0.35, 0.7],
		frame: TRIM,
		deep: 0.7
	});
	// It stands free over the aisles, so it has a back; flanks() makes its sides.
	box(c, [w / 2, FIRST, -0.75], [w - 8.4, SECOND - FIRST, 1.5], OCHRE, 's down e w');
	surround(c, window, 0.45, 0.28, TRIM);
	for (const x of [5.2, 8.1, 11.2, w - 11.2, w - 8.1, w - 5.2])
		pilaster(c, x, FIRST + 0.2, 1.2, 9.6, 0.4, TRIM);
	for (const d of [-6.4, 6.4]) niche(c, mid + d * 0.98, 17.4, 4.4);
	entablature(c, [4.2, w - 4.2], 24.4, 2.2, 1, TRIM, 0.4);
	for (const s of [1, -1])
		c.at(s > 0 ? w - 4.2 : 4.2, FIRST, -0.4, 0, () =>
			c.at(0, 0, 0, 0, () => volute(c, 4.2, 9.4, 1, TRIM), [s, 1, 1])
		);
	pediment(c, [mid - 10.4, mid + 10.4], SECOND, 6.6, TRIM, {
		out: 1,
		field: OCHRE,
		deep: 14,
		roof: ROOFS
	});
	arms(c, mid);
	for (const [d, y] of [
		[-10.6, SECOND + 0.6],
		[10.6, SECOND + 0.6]
	] as const)
		urn(c, [mid + d, y, 0.2], 2.6, MARBLE);
	finial(c, [mid, SECOND + 7.2, 0.3], 0.35, 1.9);
}

/** The front's own thickness, seen from the side, and the steps before it. */
function flanks(c: Clay): void {
	const back = 1.5;
	for (const [x, s] of [
		[FROM, 1],
		[TO, -1]
	] as const) {
		const side: V3[] = [
			[x, -1.5, 0],
			[x, -1.5, back],
			[x, FIRST, back],
			[x, FIRST, 0]
		];
		c.flat(s > 0 ? side : side.reverse(), OCHRE);
		// The upper storey is narrower; between it and the towers one sees the sky.
		const inner = x + s * 4.2;
		const high: V3[] = [
			[inner, FIRST, -1.5],
			[inner, FIRST, back],
			[inner, SECOND, back],
			[inner, SECOND, -1.5]
		];
		c.flat(s > 0 ? high : high.reverse(), OCHRE);
		box(c, [x + s * 2.1, FIRST - 0.2, 0], [4.2, 0.25, 3], TRIM, 'down');
	}
	for (let i = 0; i < 3; i++)
		box(
			c,
			[AXIS, -0.6 + i * 0.17, 3.2 - i * 0.35],
			[22 - i, 0.18, 3.6 - i * 0.7],
			MARBLE,
			'n down'
		);
}

/** The Elector's arms in the gable: a crowned shield held by two lions. */
function arms(c: Clay, x: number): void {
	const y = SECOND + 1.1;
	lump(c, [x, y + 1.7, 0.1], [1.25, 1.6, 0.45], MARBLE, 10);
	lump(c, [x, y + 3.5, 0.1], [0.7, 0.45, 0.4], MARBLE, 8);
	for (const s of [1, -1]) {
		lump(c, [x + s * 1.9, y + 1.1, 0.1], [0.65, 1, 0.4], MARBLE, 7);
		lump(c, [x + s * 1.7, y + 2.3, 0.2], [0.4, 0.42, 0.38], MARBLE, 7);
		lump(c, [x + s * 3.4, y + 0.6, 0.05], [1.1, 0.5, 0.3], MARBLE, 7);
	}
}

const TOWER = { size: 9.1, stages: [-1.5, FIRST, SECOND, 37.4, 47.6] };

function tower(c: Clay): void {
	const { size, stages } = TOWER;
	const ring = rectangle(size, size);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			for (let k = 0; k < 4; k++) {
				const [y0, y1] = [stages[k]!, stages[k + 1]!];
				const bell = k === 3;
				const h = [4.6, 4.6, 4.4, 6][k]!;
				const o: Opening = {
					x: w / 2,
					y: Math.max(y0, 0) + [5, 3.2, 2.6, 1.4][k]!,
					w: bell ? 2.7 : 1.9,
					h,
					head: k === 1 ? 'flat' : 'round'
				};
				wall(c, [0, y0, w, y1], [o], OCHRE, {
					glass: bell ? DARK : LEAD,
					deep: bell ? 1 : 0.5,
					lights: bell ? 1 : 2,
					frame: TRIM
				});
				surround(c, o, 0.32, 0.18, TRIM);
				if (k === 1)
					c.at(0, 0, 0, 0, () =>
						pediment(c, [w / 2 - 1.7, w / 2 + 1.7], o.y + h + 0.4, 0.9, TRIM, { out: 0.35 })
					);
				const high = Math.max(y0, 0);
				// The skyline needs the corners and one ledge for every storey.
				for (const x of c.detail ? [0.75, 2, w - 2, w - 0.75] : [0.75, w - 0.75])
					pilaster(c, x, high, 0.95, y1 - high - 1.9, 0.32, TRIM);
				if (c.detail) entablature(c, [0, w], y1 - 1.9, 1.9, 0.75, TRIM, 0.32);
				else box(c, [w / 2, y1 - 1.5, 0.3], [w + 1.2, 1.5, 0.6], TRIM, 'n');
			}
			clock(c, [w / 2, 35, 0.42], 1.15);
		})
	);
	hood(c, stages[4]!);
}

/** The towers' crowns: four snails that carry a lantern, a cap and the cross. */
function hood(c: Clay, y: number): void {
	const base = rectangle(TOWER.size - 0.6, TOWER.size - 0.6);
	moulding(c, base, y, ledge(0.5, 0.5), TRIM);
	cap(c, base, y + 0.4, DOMED);
	const core = polygon(8, 2.5, Math.PI / 8);
	core.forEach((a, i) =>
		c.along(a, core[(i + 1) % 8]!, 0, (w) => {
			const o: Opening = { x: w / 2, y: y + 5, w: w * 0.55, h: 4.5, head: 'round' };
			wall(c, [0, y, w, y + 11], i % 2 ? [o] : [], OCHRE, { glass: DARK, deep: 0.4 });
		})
	);
	for (let i = 0; i < 4; i++)
		c.at(0, y + 0.4, 0, Math.PI / 4 + (i * Math.PI) / 2, () =>
			c.at(2, 0, 0, 0, () => volute(c, 3.6, 7.2, 1.3, TRIM))
		);
	moulding(c, core, y + 10.4, cornice(0.7, 0.8), TRIM);
	const bulb: V2[] = [
		[3.1, 0],
		[3.15, 0.6],
		[2.9, 1.7],
		[2.2, 2.7],
		[1.2, 3.3],
		[0.8, 3.7],
		[0.85, 4.2],
		[0.35, 4.9]
	];
	lathe(
		c,
		bulb.map(([r, t]): V2 => [r, y + 11.1 + t]),
		DOMED,
		{ sides: c.detail ? 16 : 8 }
	);
	finial(c, [0, y + 15.9, 0], 0.42, 1.9);
}

/** The crossing dome: a drum with eight windows, ribs, a lantern, the cross at 71 m. */
function dome(c: Clay): void {
	const r = 9.8;
	const drum = polygon(16, r, Math.PI / 16);
	prism(c, polygon(8, r * 1.14, Math.PI / 8), 26, 33.4, OCHRE, { top: ROOFS });
	moulding(c, polygon(8, r * 1.14, Math.PI / 8), 32.8, cornice(0.6, 0.7), TRIM);
	drum.forEach((a, i) =>
		c.along(a, drum[(i + 1) % 16]!, 0, (w) => {
			const o: Opening = { x: w / 2, y: 36, w: 2.3, h: 6.2, head: 'round' };
			wall(c, [0, 33, w, 47], i % 2 ? [] : [o], OCHRE, {
				lights: 2,
				bars: [0.4],
				frame: TRIM,
				deep: 0.5
			});
			if (i % 2) {
				for (const x of [0.28, 0.72]) pilaster(c, x * w, 34.6, 0.8, 9.4, 0.4, TRIM);
			} else surround(c, o, 0.35, 0.2, TRIM);
		})
	);
	moulding(c, drum, 34, ledge(0.4, 0.6), TRIM);
	moulding(c, drum, 44.6, cornice(1.1, 1.7), TRIM);
	const shell: V2[] = [
		[10.1, 47],
		[10, 48.6],
		[9.5, 51],
		[8.4, 53.6],
		[6.7, 56],
		[4.6, 57.8],
		[2.6, 58.9]
	];
	lathe(c, [[10.6, 46.4], ...shell], DOMED, { sides: c.detail ? 40 : 14 });
	if (c.detail)
		for (let i = 0; i < 16; i++) {
			const a = (i / 16) * Math.PI * 2;
			for (let k = 0; k + 1 < shell.length; k++) {
				const at = ([q, y]: V2): V3 => [Math.cos(a) * q, y, Math.sin(a) * q];
				limb(c, at(shell[k]!), at(shell[k + 1]!), 0.2, DOMED, 1, 4);
			}
		}
	const lamp = polygon(8, 2.1, Math.PI / 8);
	lamp.forEach((a, i) =>
		c.along(a, lamp[(i + 1) % 8]!, 0, (w) =>
			wall(c, [0, 58.4, w, 64], [{ x: w / 2, y: 59.4, w: w * 0.5, h: 3.4, head: 'round' }], OCHRE, {
				glass: DARK,
				deep: 0.3
			})
		)
	);
	moulding(c, lamp, 63.4, cornice(0.5, 0.7), TRIM);
	lathe(
		c,
		[
			[2.6, 64],
			[2.5, 65],
			[1.7, 66.3],
			[0.7, 67.2],
			[0.3, 67.9]
		],
		DOMED,
		{ sides: 12 }
	);
	finial(c, [0, 67.7, 0], 0.45, 2.1);
}

/** A block of the church with tall round windows on its long sides. */
function vessel(
	c: Clay,
	[x0, z0, x1, z1]: readonly [number, number, number, number],
	y0: number,
	y1: number,
	windows: [y: number, h: number][]
): void {
	const ring = rectangle(x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const n = Math.max(Math.round(w / 7.6), 1);
			const holes = windows.flatMap(([y, h]) =>
				Array.from(
					{ length: n },
					(_, k): Opening => ({ x: ((k + 0.5) * w) / n, y, w: 2.2, h, head: 'round' })
				)
			);
			wall(c, [0, y0, w, y1], holes, OCHRE, { lights: 2, bars: [0.5], frame: TRIM, deep: 0.45 });
			for (let k = 0; k <= n; k++)
				box(c, [(k * w) / n, y0, 0.12], [1, y1 - y0, 0.24], TRIM, 'n down');
		})
	);
	moulding(c, ring, y1 - 0.8, cornice(0.7, 1), TRIM);
	cap(c, ring, y1 + 0.2, ROOFS);
}

function body(c: Clay): void {
	vessel(c, [8.9, -64, 41.1, 0], -1.5, 16, [[7.6, 5]]);
	vessel(c, [16.4, -64, 33.8, 0], 16, 26, [[18.6, 5]]);
	vessel(c, [5.3, -55, 45.3, -31.4], -1.5, 26, [
		[5, 6],
		[16.4, 6]
	]);
	for (const [a, b, x] of [
		[8.9, 16.4, 8.9],
		[41.1, 33.8, 41.1]
	] as const) {
		const roof: V3[] = [
			[x, 16, 0],
			[x, 16, -64],
			[b, 20.5, -64],
			[b, 20.5, 0]
		];
		c.flat(a > 20 ? roof : roof.reverse(), ROOFS);
	}
	c.at(AXIS, 0, 0, Math.PI / 2, () =>
		gable(c, [-64, -8.7, 0, 8.7], 26, 7.2, ROOFS, { gables: OCHRE, hips: [6, 0] })
	);
	gable(c, [5.3, -51.4, 45.3, -35], 26, 7.2, ROOFS, { gables: OCHRE, hips: [5, 5] });
	const round = { sides: c.detail ? 14 : 8, from: Math.PI, to: Math.PI * 2 };
	c.at(AXIS, 0, -64, 0, () => {
		lathe(
			c,
			[
				[10.6, -1.5],
				[10.6, 22]
			],
			OCHRE,
			round
		);
		lathe(
			c,
			[
				[10.6, 21.2],
				[11.3, 21.8],
				[11.3, 22.2],
				[0, 28]
			],
			ROOFS,
			round
		);
	});
}

export const theatiner: Model = {
	name: 'Theatinerkirche',
	at: [83, -518],
	reach: 50,
	near: 100,
	make(c, ground) {
		const y = ground(118, -512);
		c.flood = { ground: y, reach: 60, level: 0.8 };
		c.along([108.4, -487.2], [122, -537.6], y, () => {
			front(c);
			body(c);
			c.at(4.65, 0, -4.6, 0, () => tower(c));
			c.at(47.4, 0, -4.7, 0, () => tower(c));
			c.at(AXIS, 0, -43.2, 0, () => dome(c));
		});
	}
};
