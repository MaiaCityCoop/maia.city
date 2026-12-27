// Heiliggeist, the church of the old hospital between Tal and Viktualienmarkt: a Gothic hall in
// baroque dress, its west front of 1888, and a slim tower behind the choir.
import type { Clay, V2, V3 } from '../kit/clay';
import { entablature, pilaster, row, urn } from '../kit/classic';
import { type Opening, shaped, sheet, surround, wall } from '../kit/openings';
import { clock, figure, finial } from '../kit/ornament';
import {
	box,
	cap,
	cornice,
	gable,
	lathe,
	ledge,
	moulding,
	outward,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { COPPER, DARK, OAK, skin } from '../kit/skins';
import type { Model } from './model';

const WALL = skin('plaster', 0xe2cf9d);
const TRIM = skin('plain', 0xe9e2cf);
const TILES = skin('tiles', 0x965f4a);

/** Metres along the west front from north (x), the church behind it at negative z. */
const [WIDE, EAVES, END] = [24.4, 17.5, -43.6];

/** The front's outline: two shoulders swept up to a narrow top storey under a round gable. */
function crown(c: Clay): V2[] {
	const n = c.detail ? 7 : 3;
	const side = Array.from({ length: n + 1 }, (_, i): V2 => {
		const t = i / n;
		return [WIDE / 2 - 1 - (WIDE / 2 - 6.2) * t ** 0.55, 18.6 + 7.6 * t ** 1.9];
	});
	const arc = Array.from({ length: n + 1 }, (_, i): V2 => {
		const a = (i / n) * (Math.PI / 2);
		return [5.2 * Math.cos(a), 27.4 + 4.6 * Math.sin(a)];
	});
	const right: V2[] = [[WIDE / 2, 0], [WIDE / 2, 18.6], ...side, ...arc];
	const mid = WIDE / 2;
	return [
		...right.map(([x, y]): V2 => [mid + x, y]),
		...right
			.slice(0, -1)
			.reverse()
			.map(([x, y]): V2 => [mid - x, y])
	];
}

function front(c: Clay): void {
	const mid = WIDE / 2;
	const edge = crown(c);
	const door: Opening = { x: mid, y: 0.3, w: 2.8, h: 5.4, head: 'round' };
	const sides = [-7.6, 7.6].map(
		(d): Opening => ({ x: mid + d, y: 0.3, w: 1.7, h: 3.4, head: 'flat' })
	);
	const window: Opening = { x: mid, y: 9.2, w: 3.2, h: 6.8, head: 'round' };
	const upper: Opening = { x: mid, y: 21, w: 2, h: 3.6, head: 'round' };
	const holes = [
		...[door, ...sides].map((o) => ({ ...o, fill: { glass: OAK, deep: 0.7 } })),
		window,
		upper,
		...[-7.6, 7.6].map((d): Opening => ({ x: mid + d, y: 10, w: 1.9, h: 4.8, head: 'round' }))
	];
	wall(c, [0, -1.5, WIDE, 0], [], TRIM);
	shaped(c, edge, holes, WALL, { lights: 2, bars: [0.5], frame: TRIM, deep: 0.5 });
	const behind = edge.map(([x, y]): V2 => [WIDE - x, y]).reverse();
	c.at(WIDE, 0, -1.2, Math.PI, () => sheet(c, behind, [], WALL));
	for (let i = 1; i + 1 < edge.length; i++) {
		const [a, b] = [edge[i]!, edge[i + 1]!];
		c.flat(
			[
				[a[0], a[1], 0.35],
				[a[0], a[1], -1.3],
				[b[0], b[1], -1.3],
				[b[0], b[1], 0.35]
			],
			TRIM
		);
	}
	for (const o of holes) surround(c, o, 0.35, 0.16, TRIM);
	for (const x of [0.8, 2.3, 7.5, WIDE - 7.5, WIDE - 2.3, WIDE - 0.8])
		pilaster(c, x, 0, 1.1, 16, 0.35, TRIM);
	for (const d of [-3.4, 3.4]) pilaster(c, mid + d, 18.8, 0.9, 7, 0.3, TRIM);
	entablature(c, [0, WIDE], 16, 2.4, 0.9, TRIM, 0.35);
	entablature(c, [mid - 4.6, mid + 4.6], 25.6, 1.5, 0.6, TRIM, 0.3);
	for (const d of [-10.8, 10.8]) urn(c, [mid + d, 18.6, 0], 2, TRIM);
	figure(c, [mid, 27.4, 0.4], 2.8, TRIM);
	finial(c, [mid, 32, -0.4], 0.3, 1.4);
}

function nave(c: Clay): void {
	const apse: V2[] = [
		[WIDE, END],
		[19.6, -51.4],
		[14.6, -55],
		[9.8, -55],
		[4.8, -51.4],
		[0, END]
	];
	const line: V2[] = [[WIDE, -1.2], ...apse, [0, -1.2]];
	for (let i = 0; i + 1 < line.length; i++)
		c.along(line[i]!, line[i + 1]!, 0, (w) => {
			const n = w > 20 ? 7 : 1;
			const holes = w > 5.5 ? row(n, w, { y: 7.4, w: 1.9, h: 7.2, head: 'round' }) : [];
			wall(c, [0, -1.5, w, EAVES], holes, WALL, {
				lights: 2,
				bars: [0.33, 0.66],
				frame: TRIM,
				deep: 0.45
			});
			for (const o of holes) surround(c, o, 0.25, 0.1, TRIM);
			for (let k = 0; k <= n; k++)
				box(c, [(k * w) / n, -1.5, 0.2], [0.9, EAVES, 0.4], TRIM, 'n down');
		});
	moulding(c, line, EAVES - 0.7, cornice(0.5, 0.8), TRIM, false);
	c.at(0, 0, 0, Math.PI / 2, () =>
		gable(c, [END, -WIDE, -1.2, 0], EAVES, 9.6, TILES, { over: 0.4, gables: WALL })
	);
	const peak: V3 = [WIDE / 2, EAVES + 9.6, END];
	for (let i = 0; i + 1 < apse.length; i++) {
		const [a, b] = [apse[i]!, apse[i + 1]!];
		c.flat([[a[0], EAVES, a[1]], [b[0], EAVES, b[1]], peak], TILES);
	}
	// The low rooms along the market side.
	const low: V2[] = [
		[WIDE, -2],
		[WIDE + 4.2, -2],
		[WIDE + 4.2, -40],
		[WIDE, -40]
	];
	c.along(low[1]!, low[2]!, 0, (w) =>
		wall(c, [0, -1.5, w, 4.6], row(7, w, { y: 1.3, w: 1.2, h: 2.2, head: 'low' }), WALL)
	);
	c.along(low[2]!, low[3]!, 0, (w) => wall(c, [0, -1.5, w, 4.6], [], WALL));
	c.along(low[0]!, low[1]!, 0, (w) => wall(c, [0, -1.5, w, 4.6], [], WALL));
	c.flat(
		[
			[WIDE + 4.5, 4.5, -2],
			[WIDE + 4.5, 4.5, -40],
			[WIDE, 6.4, -40],
			[WIDE, 6.4, -2]
		],
		TILES
	);
}

function tower(c: Clay): void {
	const ring = rectangle(5.9, 5.9);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const slit = [19.4, 24].map((y): Opening => ({ x: w / 2, y, w: 0.9, h: 2.2, head: 'low' }));
			const bell: Opening = { x: w / 2, y: 29, w: 1.9, h: 4.6, head: 'round' };
			wall(c, [0, -1.5, w, 37], [...slit, { ...bell, fill: { glass: DARK, deep: 0.8 } }], WALL);
			surround(c, bell, 0.25, 0.12, TRIM);
			for (const x of [0.45, w - 0.45]) pilaster(c, x, 18.6, 0.7, 17, 0.18, TRIM);
			clock(c, [w / 2, 35.4, 0.15], 0.95);
		})
	);
	for (const y of [18, 27.4]) moulding(c, ring, y, ledge(0.3, 0.5), TRIM);
	moulding(c, ring, 36.6, cornice(0.6, 0.9), TRIM);
	const eight = polygon(8, 2.8, Math.PI / 8);
	eight.forEach((a, i) =>
		c.along(a, eight[(i + 1) % 8]!, 0, (w) =>
			wall(c, [0, 37, w, 44.6], [{ x: w / 2, y: 38.6, w: 1, h: 3.8, head: 'round' }], WALL, {
				glass: DARK
			})
		)
	);
	moulding(c, eight, 44, cornice(0.4, 0.7), TRIM);
	const bulb: V2[] = [
		[3.2, 44.6],
		[3.1, 45.4],
		[2.3, 46.6],
		[1.3, 47.4],
		[1.15, 48]
	];
	lathe(c, bulb, COPPER, { sides: c.detail ? 16 : 8 });
	prism(c, polygon(8, 1.05, Math.PI / 8), 48, 50, WALL);
	lathe(
		c,
		[
			[1.4, 50],
			[1.2, 50.8],
			[0.5, 51.6],
			[0.14, 52.6]
		],
		COPPER,
		{ sides: 10 }
	);
	finial(c, [0, 52.4, 0], 0.28, 1.2);
}

/** The sacristies round the choir: low rooms, by their corners on the map. */
const LOW: V2[][] = [
	[
		[141.6, 147.4],
		[150.2, 152.2],
		[159.6, 151.3],
		[162.3, 149],
		[167.8, 152.3],
		[163.3, 156.6],
		[160.9, 157.4],
		[154.9, 158.4],
		[149, 158.3],
		[139.6, 150.7]
	],
	[
		[162.9, 131.3],
		[167.5, 134],
		[169.7, 135.8],
		[170.8, 138.1],
		[171.1, 139.7],
		[170.6, 142.1],
		[173.1, 143.7],
		[171.2, 146.8],
		[165.7, 143.5],
		[166.6, 139.8]
	]
];

function sacristies(c: Clay): void {
	for (const plan of LOW) {
		const ring = outward(plan);
		ring.forEach((a, i) =>
			c.along(a, ring[(i + 1) % ring.length]!, 0, (w) =>
				wall(
					c,
					[0, -1.5, w, 5],
					w > 3 ? row(Math.round(w / 3.2), w, { y: 1.5, w: 1.1, h: 2.1, head: 'low' }) : [],
					WALL
				)
			)
		);
		moulding(c, ring, 4.7, cornice(0.25, 0.4), TRIM);
		cap(c, ring, 5.1, COPPER);
	}
}

export const heiliggeist: Model = {
	name: 'Heiliggeistkirche',
	at: [139, 132],
	reach: 38,
	make(c, ground) {
		const y = ground(116, 117);
		c.flood = { ground: y, reach: 36, level: 0.7 };
		c.at(0, y, 0, 0, () => sacristies(c));
		c.along([122.8, 107.5], [110.2, 128.3], y, () => {
			front(c);
			nave(c);
			c.at(11.7, 0, -58.5, 0, () => tower(c));
		});
	}
};
