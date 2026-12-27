// What lies behind the three gables of the Oberpollinger: the plain walls of the store around the
// block, its flat roofs with the glass dome of 1905, and the narrow houses it swallowed.
import type { Clay, V2 } from '../kit/clay';
import {
	box,
	cornice,
	gable,
	lathe,
	ledge,
	outward,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { COPPER, dim, LEAD, type Skin, skin } from '../kit/skins';
import { type Gate, type Hole, lid, mouthsOn, oblong, pierced, run } from './kit-neuhauser';

const RING: V2[] = [
	[-539.5, -283.1],
	[-536.7, -282.4],
	[-524.4, -297],
	[-490.6, -288.5],
	[-481.8, -286.3],
	[-514.3, -191],
	[-511.8, -190.1],
	[-526, -150.4],
	[-538.9, -155.3],
	[-523.2, -198.6],
	[-522.5, -200.3],
	[-527.4, -202.1],
	[-522.7, -214.4],
	[-538.8, -220.8],
	[-545.2, -203.4],
	[-541, -201.9],
	[-555.9, -161.3],
	[-611.2, -180.8],
	[-602.9, -203.9],
	[-599.9, -205.1],
	[-597.8, -204.3],
	[-592.7, -219],
	[-592.2, -218.8],
	[-571, -245.8]
];
const GATES: readonly Gate[] = [
	{
		from: [-509.6, -204.76],
		to: [-524.49, -209.83],
		wide: 2.65,
		high: 3.39,
		low: -0.22,
		far: -0.11,
		vault: false
	}
];
const PALE = skin('ashlar', 0xbdb3a0);
const CREAM = skin('plaster', 0xd8cdae);
const GREY = skin('plaster', 0xb3b29c);
const TRIM = skin('plain', 0xcfc6b0);
const GRAVEL = skin('plaster', 0x7b7a74);
const MOSS = skin('plaster', 0x6b6858);
const FELT = skin('plaster', 0xb9b8b2);
const ZINC = skin('plain', 0x8f9394);
const SLATE = skin('plaster', 0x4d5156);
const TILES = skin('tiles', 0x945c48);
const TOP = 19;

/** A side of the store: shop windows below, three floors of windows in threes, a plain cornice. */
function store(c: Clay, w: number, ways: Hole[]): void {
	// From afar the narrow streets behind hide most of it: fewer, wider bays.
	const n = Math.max(Math.round(w / (c.detail ? 7.4 : 15)), 1);
	const each = w / n;
	const holes = Array.from({ length: n }, (_, i) => (i + 0.5) * each).flatMap((x): Hole[] => [
		{ x, y: 0.4, w: each * 0.7, h: 3.5, head: 'flat', sash: { u: 1.5, v: 0.3, deep: 0.6 } },
		...[5.9, 10.3, 14.6].map(
			(y): Hole => ({ x, y, w: each * 0.62, h: 2.5, head: 'flat', sash: { u: 3, deep: 0.35 } })
		)
	]);
	const free = holes.filter(
		(o) => (c.detail || o.y > 5) && ways.every((g) => o.y > 5 || Math.abs(o.x - g.x) > o.w / 2 + 2)
	);
	pierced(c, oblong(0, -1.5, w, TOP), [...ways, ...free], PALE);
	run(c, 0, w, 4.6, ledge(0.2, 0.4), TRIM);
	run(c, 0, w, TOP - 0.6, cornice(0.5, 0.6), TRIM);
	if (c.detail)
		for (let i = 0; i <= n; i++)
			box(c, [i * each, 5, 0.09], [0.7, TOP - 5.6, 0.18], PALE, 'n down');
}

/** The house east of the church: plaster, narrow axes, a shop below. */
function townHouse(c: Clay, w: number, street: boolean): void {
	const parts = street ? [0, w * 0.44, w] : [0, w];
	parts.slice(1).forEach((x1, k) => {
		const x0 = parts[k]!;
		const n = Math.max(Math.round((x1 - x0) / (c.detail ? (street ? 2.1 : 3) : 5)), 1);
		const at = (i: number) => x0 + ((i + 0.5) * (x1 - x0)) / n;
		const wall = street && !k ? GREY : CREAM;
		const holes = Array.from({ length: n }, (_, i) => at(i)).flatMap((x) =>
			[5.3, 8.7, 12.1, 15.3].map((y): Hole => ({ x, y, w: 1.15, h: 1.9, head: 'flat' }))
		);
		const shop: Hole = {
			...{ x: (x0 + x1) / 2, y: 0.3, w: (x1 - x0) * 0.8, h: 3.3, head: 'flat' },
			sash: { u: 1.5, v: 0.3, deep: 0.7 }
		};
		pierced(c, oblong(x0, -1.5, x1, 18.2), [shop, ...holes], wall, { deep: 0.22, sill: TRIM });
		run(c, x0, x1, 4.3, ledge(0.16, 0.3), TRIM);
		run(c, x0, x1, 17.7, cornice(0.45, 0.5), TRIM);
	});
}

export function backWalls(c: Clay): void {
	const ring = outward(RING);
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % ring.length]!;
		const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
		c.along(a, b, 0, (w) => {
			// The street front has its own model, and party walls show nothing.
			if (w > 50 && mz > -180) return;
			if (mx > -533 && mz > -200) {
				if (w > 40 && mx < -525) return;
				return w < 5 ? pierced(c, oblong(0, -1.5, w, 18.2), [], CREAM) : townHouse(c, w, w < 20);
			}
			if (w > 40 && mx < -545 && mz > -200) return;
			if (w < 5) return pierced(c, oblong(0, -1.5, w, TOP), [], PALE);
			store(c, w, mouthsOn(GATES, a, b, 0.2));
		});
	});
	roofs(c, ring);
}

function roofs(c: Clay, ring: readonly V2[]): void {
	lid(c, ring, TOP - 0.02, GRAVEL);
	// The town house carries a tiled roof along its long side.
	c.along([-538.9, -155.3], [-526, -150.4], 0, (w) =>
		c.at(0, 18.2, 0, 0, () =>
			gable(c, [0, -10, w, 0.2], 0, 4.6, TILES, { hips: [0, 3], gables: CREAM, over: 0.3 })
		)
	);
	// Dark roofing right behind the gables, then a strip of copper, then gravel.
	c.along([-611.2, -180.8], [-555.9, -161.3], 0, (w) => {
		lid(c, rectangle(w - 6.5, 32, w / 2 + 1.5, -28.5), TOP + 0.04, SLATE);
		if (!c.detail) return;
		for (const [x, z, a] of [
			[34, -22, 5],
			[38, -30, 2],
			[43, -30, 2],
			[48, -31, 2],
			[12, -40, 6]
		] as const)
			box(c, [x, TOP, z], [a, 0.7, 1.6 + a * 0.3], TRIM, 'down', LEAD);
	});
	c.along([-514.3, -191], [-481.8, -286.3], 0, () =>
		box(c, [44, TOP - 0.1, -22], [3, 0.9, 40], GRAVEL, 'down', dim(COPPER, 0.9))
	);
	// A set-back top floor, and the machines that keep a store cool.
	c.along([-592.7, -219], [-571, -245.8], 0, (w) => {
		prism(c, rectangle(w - 6, 18, w / 2, 17), TOP - 0.1, TOP + 3.2, PALE, { top: GRAVEL });
	});
	c.along([-514.3, -191], [-481.8, -286.3], 0, () => {
		for (const [x, z, a, b, h] of [
			[30, 14, 20, 12, 3.4],
			[62, 18, 24, 16, 3],
			[34, 30, 7, 5, 2.2],
			[80, 36, 9, 6, 2.4]
		] as const)
			box(c, [x, TOP - 0.1, -z], [a, h, b], dim(PALE, 0.9), 'down', GRAVEL);
		if (c.detail) machines(c);
	});
}

/** What stands about on a flat roof this size: planted beds, bright felt, coolers, ducts, vents. */
function machines(c: Clay): void {
	const field = (x: number, z: number, a: number, b: number, s: Skin) =>
		box(c, [x, TOP - 0.06, -z], [a, 0.1, b], s, 'down');
	field(33, 42, 18, 11, MOSS);
	field(57, 36, 20, 14, MOSS);
	field(86, 22, 14, 34, FELT);
	for (let i = 0; i < 6; i++) box(c, [53 + i * 3.2, TOP + 2.9, -14], [2.2, 1.3, 2], FELT, 'down');
	for (let i = 0; i < 5; i++)
		box(c, [22 + i * 4, TOP + 3.3, -12], [2.6, 0.5, 5], FELT, 'down', LEAD);
	for (const [x, z, a, b] of [
		[45, 24, 22, 0.8],
		[74, 29, 0.9, 13],
		[66, 30, 16, 0.7]
	] as const)
		box(c, [x, TOP + 0.35, -z], [a, 0.7, b], ZINC, 'none');
	for (let i = 0; i < 16; i++) {
		const [u, v] = [(i * 0.618) % 1, (i * 0.414) % 1];
		const [x, z] = [26 + u * 64, 8 + v * 36];
		prism(c, polygon(8, 0.35 + v * 0.3, 0, x, -z), TOP - 0.1, TOP + 1 + u, ZINC);
	}
}

/** The dome of glass over the light well, behind the ridge of the front. */
export function storeTop(c: Clay, w: number): void {
	const sides = c.detail ? 24 : 8;
	c.at(w * 0.38, TOP, -32, 0, () => {
		prism(c, polygon(sides, 6.6), 0, 1.4, TRIM, { top: dim(COPPER, 0.6) });
		const shell: V2[] = [
			[6, 1.4],
			[5.4, 2.4],
			[4, 3.2],
			[2.2, 3.7],
			[0, 3.9]
		];
		lathe(c, shell, LEAD, { sides });
		lathe(
			c,
			[
				[0.7, 3.7],
				[0.7, 4.5],
				[0, 5]
			],
			COPPER,
			{ sides: 8 }
		);
	});
}
