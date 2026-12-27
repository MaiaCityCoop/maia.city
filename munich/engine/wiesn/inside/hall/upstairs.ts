// Balconies on both sides and the gallery over the kitchens: slabs of boards on beams, fronts of
// sawn balusters with hearts, garlands and shields along them, four flights of stairs.
import { type Area, FLOOR, GALLERY, type Hall, type Stair, STAIR } from '../plan';
import { Loam, type V2, type V3 } from './clay';
import { garland, hanging } from './green';
import { bulb } from './hanging';
import { plate } from './shell';
import { at, type Stock } from './stock';

const { y: TOP, thick: THICK, rail: RAIL } = GALLERY;

function slab(h: Hall, c: Loam, a: Area): void {
	const { look } = h;
	const under = TOP - THICK;
	const n = Math.max(Math.round((a.z1 - a.z0) / 5), 1);
	for (let i = 0; i < n; i++) {
		const [z0, z1] = [i, i + 1].map((k) => a.z0 + ((a.z1 - a.z0) * k) / n) as [number, number];
		c.of(0x8a7355, 'floor').quad(
			[a.x0, TOP, z1],
			[a.x1, TOP, z1],
			[a.x1, TOP, z0],
			[a.x0, TOP, z0]
		);
		c.of(0xc9b083, 'boards').pane(
			[a.x0, under, z0],
			[a.x1, under, z0],
			[a.x1, under, z1],
			[a.x0, under, z1],
			[a.x0, z0],
			[a.x1 - a.x0, z1 - z0]
		);
	}
	// Joists across, under the boards.
	c.of(look.wood, 'timber');
	const wide = a.x1 - a.x0;
	if (wide < 12)
		for (let z = a.z0 + 1.25; z < a.z1 - 0.3; z += 1.25)
			c.beam([a.x0, under + 0.02, z], [a.x1, under + 0.02, z], 0.1, 0.14);
	else
		for (let x = a.x0 + 1.4; x < a.x1; x += 1.4)
			c.beam([x, under + 0.02, a.z0], [x, under + 0.02, a.z1], 0.1, 0.14);
}

/** One sawn baluster: a board with a waist, a heart cut into it. */
function baluster(c: Loam, x: number, y0: number, y1: number, z: number, heart: boolean): void {
	const h = y1 - y0;
	const half: V2[] = [
		[0.062, 0],
		[0.062, 0.1],
		[0.034, 0.2],
		[0.05, 0.33],
		[0.066, 0.5],
		[0.05, 0.67],
		[0.034, 0.8],
		[0.062, 0.9],
		[0.062, 1]
	];
	const line = [...half, ...half.map(([u, v]): V2 => [-u, v]).reverse()];
	const ring = line.map(([u, v]): V2 => [x + u, y0 + v * h]);
	const m = y0 + h * 0.5;
	const hole: V2[] = [
		[0, -0.045],
		[0.028, -0.002],
		[0.024, 0.026],
		[0.01, 0.028],
		[0, 0.016],
		[-0.01, 0.028],
		[-0.024, 0.026],
		[-0.028, -0.002]
	].map(([u, v]) => [x + u!, m + v!]);
	plate(c, ring, z, heart ? [hole] : []);
}

/** A stretch of railing along x that looks to +z, `long` metres; fascia below, garland on it. */
function railing(h: Hall, long: number, fine: 0 | 1 | 2, green: boolean): Loam {
	const c = new Loam();
	const { look } = h;
	const foot = TOP - THICK - 0.08;
	c.of(look.paint).box([long / 2, (foot + TOP) / 2 + 0.02, 0], [long, TOP - foot + 0.06, 0.09]);
	c.of(look.wood, 'timber').box([long / 2, TOP + RAIL - 0.03, 0], [long, 0.07, 0.15]);
	c.box([long / 2, TOP + 0.14, 0], [long, 0.06, 0.08]);
	for (const x of [0.06, long / 2, long - 0.06]) c.box([x, TOP + RAIL / 2, 0], [0.12, RAIL, 0.12]);
	c.of(look.paint);
	const n = Math.round(long / 0.148);
	for (let i = 0; i < n; i++) {
		const x = ((i + 0.5) / n) * long;
		if (fine) baluster(c, x, TOP + 0.16, TOP + RAIL - 0.06, 0.02, fine === 2);
		else
			c.quad(
				[x - 0.05, TOP + 0.16, 0.02],
				[x + 0.05, TOP + 0.16, 0.02],
				[x + 0.05, TOP + RAIL - 0.06, 0.02],
				[x - 0.05, TOP + RAIL - 0.06, 0.02]
			);
	}
	if (!green) return c;
	// A string of bulbs along the edge of the balcony.
	for (let x = 0.2; x < long; x += 0.4) bulb(c, [x, foot - 0.03, 0.03], 0.024);
	const kind = look.drape === 'hops' ? 'hops' : 'fir';
	for (const k of [0, 1]) {
		const [a, b] = [(k * long) / 2, ((k + 1) * long) / 2];
		garland(
			c,
			kind,
			hanging([a, TOP - 0.02, 0.13], [b, TOP - 0.02, 0.13], 0.42, fine ? 8 : 5),
			0.085,
			fine
		);
		c.of(k ? 0xf0ead8 : 0xd8b23a, 'ribbon');
		for (const s of [-1, 1]) {
			c.tri([a, TOP + 0.02, 0.2], [a + s * 0.17, TOP + 0.1, 0.19], [a + s * 0.15, TOP - 0.1, 0.19]);
			c.quad(
				[a + s * 0.02, TOP, 0.2],
				[a + s * 0.07, TOP, 0.2],
				[a + s * 0.12, TOP - 0.36, 0.2],
				[a + s * 0.05, TOP - 0.34, 0.2]
			);
		}
	}
	return c;
}

/** Steps, their two cheeks and handrails. */
function flight(h: Hall, c: Loam, s: Stair): void {
	const { look } = h;
	const n = STAIR.steps;
	const way = Math.sign(s.head - s.foot);
	const run = Math.abs(s.head - s.foot) / n;
	const rise = (s.y1 - s.y0) / n;
	const mid = (s.x0 + s.x1) / 2;
	const wide = s.x1 - s.x0;
	for (let i = 0; i < n; i++) {
		const z = s.foot + way * run * (i + 0.5);
		const y = s.y0 + rise * (i + 1);
		c.of(0xa98a5e, 'timber').box([mid, y - 0.022, z - way * 0.015], [wide, 0.044, run + 0.03]);
		c.of(0x6f5434, 'boards').box(
			[mid, y - rise / 2 - 0.02, z + way * (run / 2 - 0.01)],
			[wide, rise - 0.03, 0.02]
		);
	}
	for (const x of [s.x0 - 0.02, s.x1 + 0.02]) {
		const [a, b]: V3[] = [
			[x, s.y0 + 0.02, s.foot],
			[x, s.y1 - 0.1, s.head]
		];
		c.of(look.wood, 'boards').beam(a!, b!, 0.05, 0.34);
		c.of(look.wood, 'timber').beam([x, s.y0 + 0.95, s.foot], [x, s.y1 + 0.95, s.head], 0.06, 0.08);
		c.of(look.paint);
		for (let i = 0; i <= 6; i++) {
			const [z, y] = [s.foot + ((s.head - s.foot) * i) / 6, s.y0 + ((s.y1 - s.y0) * i) / 6];
			c.box([x, y + 0.48, z], [0.05, 0.95, 0.05]);
		}
	}
	// The room under the stairs is closed with boards.
	for (const x of [s.x0, s.x1])
		c.of(look.wood, 'boards').tri([x, 0, s.foot], [x, 0, s.head], [x, s.y1 - 0.2, s.head]);
	c.quad([s.x0, 0, s.head], [s.x1, 0, s.head], [s.x1, s.y1, s.head], [s.x0, s.y1, s.head]);
}

export function* upstairs(h: Hall, stock: Stock): Generator<void> {
	const c = new Loam();
	for (const a of h.balconies) slab(h, c, a);
	for (const s of h.stairs) flight(h, c, s);
	closed(h, c);
	stock.set(c);
	yield;
	const bay = 2.5;
	const kinds = [true, false].map((green) =>
		stock.kind(
			{ shape: railing(h, bay, 2, green), until: 9 },
			{ shape: railing(h, bay, 1, green), until: 26 },
			{ shape: railing(h, bay, 0, green), until: 1e6 }
		)
	);
	const { edge, room, stairs } = h;
	const [front, back] = [stairs[0]!.head, room.z0];
	const n = Math.ceil((front - back) / bay);
	for (let i = 0; i < n; i++) {
		// The last stretch overlaps the one before it by what is left over.
		const z = Math.max(front - (i + 1) * bay, back);
		stock.put(kinds[0]!, at(edge + 0.05, 0, z, -Math.PI / 2));
		stock.put(kinds[0]!, at(-edge - 0.05, 0, z + bay, Math.PI / 2));
	}
	const m = Math.ceil((2 * edge) / bay);
	for (let i = 0; i < m; i++)
		stock.put(kinds[0]!, at(Math.min(-edge + i * bay, edge - bay), 0, back - 0.05));
	yield;
	void kinds[1];
}

/** Short rails beside the heads of the front stairs, and the boards that close what is under them:
 * the cloakrooms, and the rooms beside the kitchens. */
function closed(h: Hall, c: Loam): void {
	const under = TOP - THICK;
	const { look } = h;
	for (const s of h.solids) {
		if (s.what === 'rail' && s.z1 - s.z0 < 0.12 && s.x1 - s.x0 > 0.06 && s.z0 > h.room.z0 + 1) {
			const [w, mid] = [s.x1 - s.x0, (s.x0 + s.x1) / 2];
			c.of(look.wood, 'timber').box([mid, TOP + RAIL - 0.03, s.z0 + 0.05], [w, 0.07, 0.12]);
			c.of(look.paint, 'boards').box([mid, TOP + 0.52, s.z0 + 0.05], [w, 0.78, 0.04]);
		}
		if (s.what !== 'room' || s.z1 > h.room.z1 - 0.2 || s.y1 > under + 0.01) continue;
		// Only the faces one can see: towards the hall.
		const back = s.z1 <= h.room.z0 + 0.01;
		if (back) {
			c.of(look.wood, 'boards').quad(
				[s.x0, 0, s.z1],
				[s.x1, 0, s.z1],
				[s.x1, under, s.z1],
				[s.x0, under, s.z1]
			);
			for (const x of [s.x0 + 0.005, s.x1 - 0.005])
				c.of(look.wood, 'boards').quad(
					[x, 0, s.z0],
					[x, 0, s.z1],
					[x, under, s.z1],
					[x, under, s.z0]
				);
			const mid = (s.x0 + s.x1) / 2;
			if (s.x1 - s.x0 < 1.4) continue;
			c.of(look.paint).box([mid, 1.03, s.z1 + 0.02], [0.98, 2.06, 0.05]);
			c.of(look.wood, 'boards').box([mid, 1, s.z1 + 0.04], [0.86, 1.98, 0.05]);
			c.of(0xd8b45a, 'brass').box([mid + 0.33, 1.02, s.z1 + 0.09], [0.13, 0.03, 0.04]);
			continue;
		}
		c.of(look.wood, 'boards').quad(
			[s.x0, 0, s.z1],
			[s.x1, 0, s.z1],
			[s.x1, under, s.z1],
			[s.x0, under, s.z1]
		);
		const x = s.x0 > 0 ? s.x0 : s.x1;
		c.quad([x, 0, s.z0], [x, 0, s.z1], [x, under, s.z1], [x, under, s.z0]);
		c.quad([s.x0, 0, s.z0], [s.x1, 0, s.z0], [s.x1, under, s.z0], [s.x0, under, s.z0]);
	}
	void FLOOR;
}
