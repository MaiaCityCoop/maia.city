// Where the beer is drawn: a counter of steel on painted boards, taps on brass pillars, rows of
// litre glasses waiting, a wooden barrel that is only for show, shelves of clean glasses behind.
import { type Counter, COUNTER, FLOOR, GALLERY, type Hall, luck } from '../plan';
import { Loam, type V3 } from './clay';
import { bulb } from './hanging';
import { nameOf, signPane } from './signs';
import { at, type Stock } from './stock';

/** A litre glass, 19.5 cm high: `fill` is how full, 0 an empty clean one. */
export function mug(fill: number, sides: number): Loam {
	const c = new Loam();
	const [r, high] = [0.052, 0.195];
	if (fill > 0) {
		const top = high * (0.2 + 0.62 * fill);
		c.of(0xe08a1a, 'mug').turned(
			[0, 0, 0],
			[
				[0.02, 0.001],
				[r, 0.004],
				[r * 1.02, 0.02],
				[r * 0.985, 0.06],
				[r, 0.1],
				[r, top]
			],
			sides
		);
		c.of(0xf6efdc, 'mug').turned(
			[0, 0, 0],
			[
				[r, top],
				[r * 1.01, high - 0.004],
				[r * 0.9, high + 0.012],
				[r * 0.45, high + 0.022],
				[0.001, high + 0.02]
			],
			sides
		);
	} else
		c.of(0x9fb0b2, 'steel').turned(
			[0, 0, 0],
			[
				[0.001, 0.012],
				[r, 0.004],
				[r * 1.02, 0.02],
				[r, high],
				[r - 0.004, high],
				[r - 0.006, 0.03]
			],
			sides
		);
	const bow: V3[] = Array.from({ length: 7 }, (_, i): V3 => {
		const a = (i / 6) * Math.PI;
		return [r + Math.sin(a) ** 0.6 * 0.042, 0.095 + Math.cos(a) * 0.06, 0];
	});
	return c.of(fill > 0 ? 0xc8b080 : 0x9fb0b2, 'steel').tube(bow, 0.0075, 4);
}

/** Taps for one pillar: a brass column with three cocks and black handles; it looks along +z. */
function pillar(fine: boolean): Loam {
	const c = new Loam();
	const sides = fine ? 12 : 6;
	c.of(0xc9973a, 'brass').turned(
		[0, 0, 0],
		[
			[0.11, 0],
			[0.09, 0.03],
			[0.055, 0.06],
			[0.055, 0.42],
			[0.075, 0.46],
			[0.05, 0.54],
			[0.02, 0.58]
		],
		sides
	);
	c.tube(
		[
			[-0.24, 0.4, 0.02],
			[0.24, 0.4, 0.02]
		],
		0.028,
		sides
	);
	for (const x of [-0.2, 0, 0.2]) {
		c.of(0xc4c8ca, 'steel').tube(
			[
				[x, 0.4, 0.04],
				[x, 0.4, 0.13],
				[x, 0.33, 0.15]
			],
			0.013,
			6
		);
		c.of(0x191613).beam([x, 0.42, 0.09], [x, 0.56, 0.05], 0.03, 0.03);
	}
	return c;
}

function counter(h: Hall, c: Loam, bar: Counter): void {
	const { look } = h;
	const s = bar.x0 > 0 ? 1 : -1;
	const [front, back] = s > 0 ? [bar.x0, bar.x1] : [bar.x1, bar.x0];
	const [z0, z1] = [bar.z0, bar.z1];
	const top = FLOOR + COUNTER.high;
	const mid = (z0 + z1) / 2;
	const long = z1 - z0;
	const x = (front + back) / 2;
	const deep = Math.abs(back - front);
	c.of(look.wood, 'boards').box([x, top / 2, mid], [deep - 0.1, top - 0.06, long]);
	c.of(look.paint, 'ornament').pane(
		...([
			[front - s * -0.04, FLOOR + 0.12, s > 0 ? z0 : z1],
			[front - s * -0.04, FLOOR + 0.12, s > 0 ? z1 : z0],
			[front - s * -0.04, FLOOR + 1, s > 0 ? z1 : z0],
			[front - s * -0.04, FLOOR + 1, s > 0 ? z0 : z1]
		] as const),
		[0, 0.16],
		[long, 0.88]
	);
	c.of(0xb9bdbe, 'steel').box([x, top - 0.02, mid], [deep, 0.045, long + 0.06]);
	c.box([back - s * 0.2, top + 0.012, mid], [0.3, 0.02, long * 0.96]);
	c.of(0x9a6d35, 'brass').tube(
		[
			[front - s * 0.08, FLOOR + 0.16, z0],
			[front - s * 0.08, FLOOR + 0.16, z1]
		],
		0.025,
		8
	);
	// Boards at both ends, up to the balcony, painted.
	const under = GALLERY.y - GALLERY.thick;
	for (const z of [z0 - 0.3, z1 + 0.3]) {
		const [a, b] = [s * (h.edge + 0.25), s * h.half];
		c.of(look.wood, 'boards').box([(a + b) / 2, under / 2, z], [Math.abs(b - a), under, 0.09]);
		c.of(look.paint).box([a, under / 2, z], [0.12, under, 0.15]);
	}
	// A valance over the opening, with the word on it and bulbs along its edge.
	const face = s * (h.edge + 0.3);
	c.of(look.paint, 'boards').box([face, under - 0.28, mid], [0.06, 0.52, long + 0.6]);
	for (let z = z0; z < z1; z += 0.42) bulb(c, [face - s * 0.05, under - 0.56, z], 0.024);
	for (const k of [0.25, 0.75])
		signPane(
			c,
			nameOf('Ausschank'),
			[face - s * 0.035, under - 0.28, z0 + long * k],
			0.4,
			(-s * Math.PI) / 2,
			1
		);
}

/** Shelves of glasses along the wall and a great barrel among them. */
function behind(h: Hall, c: Loam, bar: Counter): void {
	const s = bar.x0 > 0 ? 1 : -1;
	const wall = s * (h.half - 0.05);
	const [z0, z1] = [bar.z0 + 0.2, bar.z1 - 0.2];
	const mid = (z0 + z1) / 2;
	const long = z1 - z0;
	c.of(h.look.wood, 'boards').box([wall - s * 0.02, 1.25, mid], [0.05, 2.4, long]);
	for (const y of [0.95, 1.4, 1.85, 2.3])
		c.of(h.look.wood, 'timber').box([wall - s * 0.32, y, mid], [0.5, 0.04, long]);
	c.of(0x8a9092, 'steel').box([wall - s * 0.45, 0.48, mid], [0.8, 0.9, long]);
	const barrel = (z: number) => {
		const line: V3[] = [-0.62, -0.4, 0, 0.4, 0.62].map((x): V3 => [wall - s * (0.95 + x), 1.62, z]);
		c.of(0x8a5a2c, 'boards').tube(line, [0.52, 0.6, 0.66, 0.6, 0.52], 20);
		for (const x of [-0.55, -0.3, 0.3, 0.55])
			c.of(0x2b2b2d, 'steel').tube(
				[
					[wall - s * (0.95 + x - 0.03), 1.62, z],
					[wall - s * (0.95 + x + 0.03), 1.62, z]
				],
				0.655 - Math.abs(x) * 0.17,
				20
			);
		const face = wall - s * 1.565;
		const n = 20;
		c.of(0xa8733c, 'timber');
		for (let i = 0; i < n; i++) {
			const [a, b] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832];
			c.tri(
				[face, 1.62, z],
				[face, 1.62 + Math.sin(a) * 0.5, z + Math.cos(a) * 0.5],
				[face, 1.62 + Math.sin(b) * 0.5, z + Math.cos(b) * 0.5]
			);
		}
		c.of(0xd0a23c, 'brass').tube(
			[
				[face, 1.3, z],
				[face - s * 0.2, 1.3, z],
				[face - s * 0.22, 1.2, z]
			],
			0.024,
			8
		);
		c.of(0x5a3a1e, 'timber').box([wall - s * 0.95, 0.96, z], [1.1, 0.14, 0.9]);
	};
	barrel(mid);
}

export function* bars(h: Hall, stock: Stock): Generator<void> {
	const c = new Loam();
	for (const bar of h.counters) {
		counter(h, c, bar);
		behind(h, c, bar);
	}
	stock.set(c);
	yield;
	const tap = stock.kind({ shape: pillar(true), until: 14 }, { shape: pillar(false), until: 60 });
	const full = [1, 0.96].map((f) =>
		stock.kind({ shape: mug(f, 14), until: 8 }, { shape: mug(f, 7), until: 34 })
	);
	const empty = stock.kind({ shape: mug(0, 12), until: 8 }, { shape: mug(0, 6), until: 26 });
	for (const [b, bar] of h.counters.entries()) {
		const s = bar.x0 > 0 ? 1 : -1;
		const top = FLOOR + COUNTER.high + 0.004;
		for (const [x, z] of bar.taps) stock.put(tap, at(x + s * 0.16, top, z, (s * Math.PI) / 2));
		const n = Math.floor((bar.z1 - bar.z0 - 0.2) / 0.125);
		for (let i = 0; i < n; i++)
			for (let k = 0; k < 2; k++) {
				const [own, z] = [luck(i, k, b + 41), bar.z0 + 0.14 + i * 0.125];
				// Trays go out and come back: in every few hands' breadths a gap.
				if (luck(Math.floor(i / 7), k, b + 7) < 0.3) continue;
				const x = (s > 0 ? bar.x0 : bar.x1) + s * (0.09 + k * 0.125);
				stock.put(full[own < 0.5 ? 0 : 1]!, at(x, top, z + own * 0.01, own * 6.28));
			}
		const wall = s * (h.half - 0.05);
		for (const y of [0.97, 1.42, 1.87])
			for (let i = 0; i < n; i += 1) {
				const z = bar.z0 + 0.3 + i * 0.125;
				if (Math.abs(z - (bar.z0 + bar.z1) / 2) < 0.75 || z > bar.z1 - 0.3) continue;
				stock.put(empty, at(wall - s * 0.22, y, z, s * 1.6 + luck(i, 3) * 0.5));
			}
	}
}
