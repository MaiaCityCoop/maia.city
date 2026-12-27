// The plan of the stadium on Grünwalder Straße against its sources: the open map (corners of the
// pitch, outlines of the stands, masts, fences between the blocks), the city's study of 2019 (how
// many people each stand holds) and the rules of the game. All other parts build on these numbers.
import { describe, expect, test } from 'bun:test';
import {
	at,
	BACK,
	BARRIER,
	barriers,
	BOARD,
	CENTRE,
	deepAt,
	dOf,
	EAST,
	everyPlace,
	EYES,
	FLATS,
	floor,
	FOOT,
	free,
	GATES,
	length,
	LONG,
	MAIN,
	MAST,
	MASTS,
	PITCH,
	place,
	ROOFS,
	rowsAt,
	SEAT,
	STANDS,
	standFloor,
	standOf,
	TEAMS,
	toCity,
	toStadium,
	TURN,
	walls,
	wayTo,
	wheelchairs,
	WEST,
	yOf
} from '../engine/stadium/plan';
import type { Pt } from '../city/geo';

/** Corners of the pitch in the map, in the city's metres. */
const CORNERS: Pt[] = [
	[-116.6, 2888.3],
	[-136.8, 2952.7],
	[-36.8, 2984],
	[-16.6, 2919.5]
];
/** Outlines of the stands in the map, corners only. */
const OUTLINES: Record<string, Pt[]> = {
	long: [
		[-104.4, 2856.4],
		[-111.1, 2877.3],
		[-8.2, 2909.9],
		[-1.6, 2889]
	],
	main: [
		[-64.3, 3005.2],
		[-57.7, 2984.8],
		[-105.4, 2969.6],
		[-112, 2990]
	],
	east: [
		[-6.2, 2918.2],
		[-28.7, 2990.4],
		[-21.6, 2992.6],
		[0.9, 2920.5]
	],
	corner: [
		[-56.4, 2988.3],
		[-58.4, 2994.9],
		[-34.3, 3002.5],
		[-32.2, 2995.9]
	]
};
/** Points of the west curve in the map: along the grass and along its outer edge. */
const INNER: Pt[] = [
	[-138.8, 2958.9],
	[-145, 2948.5],
	[-144, 2932.6],
	[-141.2, 2916.4],
	[-135.2, 2901.3],
	[-122.8, 2884.1],
	[-112.7, 2882.7]
];
const RIM: Pt[] = [
	[-112, 2990],
	[-144, 2979.3],
	[-158.6, 2972.6],
	[-168.9, 2960],
	[-173, 2941.9],
	[-170.8, 2926.3],
	[-166.3, 2908.2],
	[-156.8, 2884.7],
	[-143, 2865.3],
	[-125.8, 2856.9],
	[-105.1, 2858.4]
];
/** Fences between the blocks of the curve, from the grass outwards. */
const FENCES: [Pt, Pt][] = [
	[
		[-141.6, 2955.3],
		[-158.6, 2972.6]
	],
	[
		[-144, 2932.6],
		[-171.2, 2928.8]
	],
	[
		[-141.2, 2916.4],
		[-166.3, 2908.2]
	],
	[
		[-135.2, 2901.3],
		[-158.9, 2889.2]
	]
];
const nearest = (p: Pt, line: Pt[]) =>
	Math.min(...line.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
const west = (d: (s: number) => number) =>
	Array.from({ length: 645 }, (_, i): Pt => {
		const p = at(WEST.edge, i / 5, d(i / 5));
		return toCity(p.x, p.z);
	});

describe('the pitch', () => {
	test('lies where the map has it, turned the same way', () => {
		for (const [x, z] of CORNERS) {
			const [u, v] = toStadium(x, z);
			expect(Math.abs(Math.abs(u) - PITCH.long / 2)).toBeLessThan(0.4);
			expect(Math.abs(Math.abs(v) - PITCH.wide / 2)).toBeLessThan(0.4);
		}
		expect((TURN * 180) / Math.PI).toBeCloseTo(17.35, 1);
		const [x, z] = toCity(...toStadium(-50, 2900));
		expect(x).toBeCloseTo(-50, 6);
		expect(z).toBeCloseTo(2900, 6);
		expect(toCity(0, 0)).toEqual(CENTRE as Pt);
	});
	test('is 105 by 68 m with goals of 7.32 by 2.44 m', () => {
		expect([PITCH.long, PITCH.wide, PITCH.goal.wide, PITCH.goal.high]).toEqual([
			105, 68, 7.32, 2.44
		]);
	});
});

describe('the stands', () => {
	test('fill the outlines of the map', () => {
		for (const [name, ring] of Object.entries(OUTLINES)) {
			const stand = standOf(name as 'long');
			const mine: Pt[] = [
				[0, 0],
				[length(stand), 0],
				[0, deepAt(stand, 0)],
				[length(stand), deepAt(stand, length(stand))]
			].map(([s, d]) => {
				const p = at(stand.edge, s!, d!);
				return toCity(p.x, p.z);
			});
			for (const p of ring) expect(nearest(p, mine)).toBeLessThan(0.8);
		}
	});
	test('the west curve follows the map along the grass, along its rim and at its fences', () => {
		const [front, rim] = [west(() => 0), west((s) => deepAt(WEST, s))];
		for (const p of INNER) expect(nearest(p, front)).toBeLessThan(1.4);
		for (const p of RIM) expect(nearest(p, rim)).toBeLessThan(1.4);
		FENCES.forEach(([a, b], i) => {
			const s = WEST.screens![i]!;
			const [p, q] = [at(WEST.edge, s, 0), at(WEST.edge, s, deepAt(WEST, s))];
			expect(nearest(a, [toCity(p.x, p.z)])).toBeLessThan(1.6);
			expect(nearest(b, [toCity(q.x, q.z)])).toBeLessThan(1.6);
		});
	});
	test('have rows that stay inside, rise as steps people climb and see the pitch', () => {
		for (const stand of STANDS) {
			for (let s = 0; s <= length(stand); s += 1) {
				const n = rowsAt(stand, s);
				expect(n).toBeGreaterThan(8);
				expect(dOf(stand, n - 1) + stand.tread).toBeLessThanOrEqual(deepAt(stand, s) + 1e-6);
			}
			expect(stand.rise / stand.tread).toBeGreaterThan(0.2);
			expect(stand.rise / stand.tread).toBeLessThan(0.75);
		}
		expect(MAIN.rows).toBe(12);
	});
});

describe('the people', () => {
	const all = everyPlace();
	const of = (what: string) => all.filter((p) => p.stand === what || p.block === what).length;
	test('are as many as the study of the city counts in every stand', () => {
		expect(Math.abs(of('west') - 8800)).toBeLessThan(250);
		expect(Math.abs(of('P') - 1546)).toBeLessThan(80);
		expect(Math.abs(of('Q') - 500)).toBeLessThan(40);
		expect(Math.abs(of('long') - 4473)).toBeLessThan(100);
		expect(Math.abs(of('main') - 1245)).toBeLessThan(40);
		expect(all.length).toBeGreaterThan(15000);
		expect(all.length).toBeLessThan(16700);
	});
	test('sit in the long stand and the main stand and stand everywhere else', () => {
		for (const p of all) expect(p.kind === 'seat').toBe(p.stand === 'long' || p.stand === 'main');
	});
	test('stand on the floor of their row, apart from each other, and look at the pitch', () => {
		const grid = new Set<string>();
		for (const p of all) {
			const under = floor(p.x, p.z, p.y + 0.05);
			expect(under).not.toBeNull();
			expect(Math.abs(under! - p.y)).toBeLessThan(0.01);
			const [ux, uz] = [Math.sin(p.face), -Math.cos(p.face)];
			// Straight ahead of everybody lies the grass.
			const far = Math.hypot(p.x, p.z);
			expect((-p.x * ux - p.z * uz) / far).toBeGreaterThan(0.3);
			grid.add(`${Math.round(p.x * 5)} ${Math.round(p.z * 5)}`);
		}
		expect(grid.size).toBeGreaterThan(all.length * 0.99);
	});
	test('in rows 1 to 5 of the long stand look into the fence, from row 6 over it', () => {
		const line = LONG.edge.from[1] * -1 - PITCH.wide / 2;
		const over = (row: number) => {
			const d = dOf(LONG, row) + BACK.seat;
			return ((yOf(LONG, row) + EYES.seat) * line) / (line + d);
		};
		expect(over(4)).toBeLessThan(LONG.fence);
		expect(over(5)).toBeGreaterThan(LONG.fence - 0.02);
		// And the last row sees the near line over the heads in front, just.
		const last = LONG.rows - 1;
		const eye = yOf(LONG, last) + EYES.seat;
		const fall = (LONG.rise - 0.06) / LONG.tread;
		expect(eye - fall * (dOf(LONG, last) + BACK.seat + line)).toBeLessThan(0.2);
	});
	test('get the same place for the same numbers', () => {
		for (const p of all.filter((_, i) => i % 97 === 0))
			expect(place(standOf(p.stand), p.row, p.n)).toEqual(p);
		expect(place(LONG, -1, 0)).toBeNull();
		expect(place(LONG, 0, 100000)).toBeNull();
	});
	test('are red in the east and blue in the west', () => {
		expect(new Set(all.filter((p) => p.stand === 'west').map((p) => p.crowd))).toEqual(
			new Set(['blue'])
		);
		expect(new Set(all.filter((p) => p.stand === 'east').map((p) => p.crowd))).toEqual(
			new Set(['red'])
		);
	});
	test('see the near touchline over the heads in front from the middle of every seated stand', () => {
		for (const stand of [LONG, MAIN]) {
			const row = Math.floor(stand.rows / 2);
			const eye = yOf(stand, row) + EYES.seat;
			const head = yOf(stand, row - 1) + EYES.seat + 0.12;
			const away = dOf(stand, row) + Math.abs(stand.edge.from[1]) - PITCH.wide / 2;
			expect(eye - ((eye - head) / stand.tread) * away).toBeLessThan(1.5);
		}
	});
});

describe('rails and wheelchairs', () => {
	test('rails are as the rule asks: 1.1 m high, 5.5 m at most, clear of the stairs', () => {
		for (const stand of STANDS) {
			const all = barriers(stand);
			expect(all.length > 0).toBe(stand.kind === 'standing');
			for (const b of all) {
				const long = Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z);
				expect(long).toBeGreaterThan(1.2);
				expect(long).toBeLessThan(5.5);
				for (const a of stand.aisles) expect(a.s > b.s && a.s < b.e).toBe(false);
			}
		}
		expect(BARRIER.high).toBe(1.1);
	});
	test('35 places for wheelchairs lie in front of L, O and A', () => {
		expect(wheelchairs().length).toBe(35);
		for (const w of wheelchairs()) expect(floor(w.x, w.z, w.y)).toBeCloseTo(w.y, 6);
	});
});

describe('what stands round the pitch', () => {
	test('four masts of 52 m on the spots of the map, outside every stand', () => {
		const spots: Pt[] = [
			[8.3, 2897.9],
			[-21.4, 3013.1],
			[-149.6, 2976.7],
			[-108, 2856.4]
		];
		expect(MAST.high).toBe(52);
		for (const m of MASTS) expect(nearest(toCity(m.x, m.z), spots)).toBeLessThan(0.5);
		expect(MASTS.length * MAST.head.lamps).toBe(148);
		expect(MAST.head.rows * MAST.head.columns).toBeGreaterThanOrEqual(MAST.head.lamps);
	});
	test('a scoreboard of 6.3 by 3 m with a clock, with names from one place', () => {
		expect([BOARD.wide, BOARD.high]).toEqual([6.3, 3]);
		expect(Object.values(TEAMS)).toEqual(['LÖWEN', 'ROTE']);
	});
	test('roofs stand clear over the heads of the last row', () => {
		for (const roof of ROOFS) {
			const stand = standOf(roof.stand);
			for (let r = 0; r < stand.rows; r++) {
				const d = dOf(stand, r) + stand.tread;
				if (d < roof.front) continue;
				const u = (d - roof.front) / (roof.back - roof.front);
				const under = roof.low.front + (roof.low.back - roof.low.front) * u;
				expect(under - yOf(stand, r)).toBeGreaterThan(2.1);
			}
			expect(roof.back).toBeGreaterThanOrEqual(deepAt(stand, 1) - 0.5);
		}
	});
});

describe('a walker', () => {
	test('comes from the pavement through a gate and up the stairs to any place', () => {
		const some = STANDS.flatMap((stand) =>
			stand.blocks.flatMap((b) => {
				const own = everyPlace().filter((p) => p.stand === stand.name && p.block === b.name);
				return [own[0]!, own[own.length >> 1]!, own[own.length - 1]!];
			})
		);
		for (const p of some) {
			const legs = wayTo(p);
			expect(legs[0]!.what).toBe('pavement');
			let y = legs[0]!.y;
			for (let i = 1; i < legs.length; i++) {
				const [a, b] = [legs[i - 1]!, legs[i]!];
				const n = Math.max(Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1), 1);
				for (let k = 1; k <= n; k++) {
					const [x, z] = [a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n];
					const on = floor(x, z, y);
					const here = `${p.block} ${p.row} ${b.what} ${x.toFixed(1)} ${z.toFixed(1)}`;
					expect(on === null ? `${here}: no floor` : '').toBe('');
					expect(Math.abs(on! - y) > FOOT ? `${here}: step ${(on! - y).toFixed(2)}` : '').toBe('');
					y = on!;
					// Along a row people squeeze past the rail sideways.
					const body = b.what === 'row' || b.what === 'standing' ? 0.12 : 0.2;
					expect(free(x, y, z, body) ? '' : `${here}: wall`).toBe('');
				}
			}
			expect(Math.abs(y - p.y)).toBeLessThan(0.01);
		}
	});
	test('cannot leave through the walls or walk onto the grass', () => {
		for (const w of walls()) {
			expect(w.high).toBeGreaterThan(w.low);
			const [x, z] = [(w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2];
			expect(free(x, w.low, z)).toBe(false);
		}
		for (let s = 1; s < length(LONG); s += 3) {
			const p = at(LONG.edge, s, 0);
			expect(free(p.x, standFloor(LONG, s, 0.3), p.z)).toBe(false);
		}
	});
	test('finds an opening at every gate, wide enough for its turnstiles', () => {
		for (const g of GATES) {
			expect(g.wide).toBeGreaterThanOrEqual(g.stiles * 0.62);
			expect(floor(g.x, g.z, 0)).toBe(0);
			expect(g.to.length).toBeGreaterThan(0);
		}
		expect(FLATS.some((f) => f.paved === 'slabs')).toBe(true);
		expect(SEAT.high).toBeCloseTo(0.43, 2);
		expect(EAST.fence).toBeGreaterThanOrEqual(2.2);
	});
});
