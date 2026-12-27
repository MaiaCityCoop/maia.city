// The kitchens at the far end: a tiled wall with hatches, behind it on the left rows of chickens
// that turn before a fire, on the right stoves with pans; plates, lamps and bills over the pass.
import { Color } from 'three';
import { FLOOR, GALLERY, type Hall, type Kitchen, luck } from '../plan';
import { Loam, type V2, type V3 } from './clay';
import { bulb } from './hanging';
import { plate } from './shell';
import { nameOf, signPane } from './signs';
import { at, type Stock } from './stock';

/** Five chickens on a spit of 2.3 m that lies along x. */
function spit(fine: boolean): Loam {
	const c = new Loam();
	c.of(0xb8bcc0, 'steel').tube(
		[
			[-1.2, 0, 0],
			[1.2, 0, 0]
		],
		0.009,
		5
	);
	for (let k = 0; k < 7; k++) {
		const x = -0.93 + k * 0.31;
		c.of(0xa04a14, 'roast');
		const body: V3[] = [-0.115, -0.09, -0.03, 0.04, 0.09, 0.115].map((u): V3 => [x + u, 0.012, 0]);
		c.tube(body, [0.02, 0.062, 0.085, 0.082, 0.055, 0.015], fine ? 10 : 6);
		if (!fine) continue;
		for (const s of [-1, 1]) {
			c.tube(
				[
					[x - 0.05, 0.03, s * 0.06],
					[x - 0.09, 0.068, s * 0.075],
					[x - 0.13, 0.05, s * 0.05]
				],
				[0.036, 0.034, 0.014],
				7
			);
			c.tube(
				[
					[x + 0.06, 0.02, s * 0.07],
					[x + 0.02, 0.0, s * 0.1]
				],
				[0.02, 0.012],
				5
			);
		}
	}
	return c;
}

function grill(c: Loam, x0: number, x1: number, z0: number, z1: number, high: number): void {
	const [mid, wide] = [(x0 + x1) / 2, x1 - x0];
	const steel = (at_: V3, size: V3) => c.of(0xaeb2b4, 'steel').box(at_, size);
	steel([mid, 0.24, (z0 + z1) / 2], [wide, 0.4, z1 - z0]);
	steel([mid, high, (z0 + z1) / 2], [wide, 0.16, z1 - z0]);
	for (const x of [x0 + 0.03, x1 - 0.03])
		steel([x, high / 2, (z0 + z1) / 2], [0.06, high, z1 - z0]);
	const back = z0 + 0.12;
	for (let k = 0; k < 4; k++) {
		const y = 0.5 + k * 0.38;
		c.of(0xff8030, 'fire').pane(
			[x0 + 0.06, y, back],
			[x1 - 0.06, y, back],
			[x1 - 0.06, y + 0.34, back],
			[x0 + 0.06, y + 0.34, back],
			[k * 3.1, 0],
			[wide, 1]
		);
		c.of(0x202020, 'steel').box([mid, y + 0.36, back + 0.04], [wide - 0.1, 0.03, 0.08]);
	}
	steel([mid, 0.45, z1 - 0.12], [wide - 0.1, 0.03, 0.24]);
}

function stove(c: Loam, x0: number, x1: number, z0: number, z1: number, n: number): void {
	const [mid, wide, z] = [(x0 + x1) / 2, x1 - x0, (z0 + z1) / 2];
	c.of(0xb6babc, 'steel').box([mid, 0.45, z], [wide, 0.9, z1 - z0]);
	c.of(0x1c1c1d).box([mid, 0.925, z], [wide - 0.1, 0.03, z1 - z0 - 0.1]);
	for (let k = 0; k < 4; k++) {
		const x = x0 + ((k + 0.5) / 4) * wide;
		const big = luck(n, k, 2) < 0.5;
		c.of(big ? 0xb0b4b6 : 0x2a2a2c, 'steel').turned(
			[x, 0.94, z],
			big
				? [
						[0.2, 0],
						[0.21, 0.3],
						[0.19, 0.3],
						[0.19, 0.24],
						[0.001, 0.24]
					]
				: [
						[0.17, 0],
						[0.22, 0.06],
						[0.2, 0.06],
						[0.17, 0.02],
						[0.001, 0.02]
					],
			14
		);
		c.of(big ? 0xb8552a : 0xc48a3c, 'meat').turned(
			[x, 0.94, z],
			[
				[big ? 0.19 : 0.16, big ? 0.25 : 0.03],
				[0.001, big ? 0.26 : 0.045]
			],
			12
		);
		c.of(0x33291f, 'steel').tube(
			[
				[x, 0.99, z + 0.2],
				[x, 1.03, z + 0.44]
			],
			0.014,
			5
		);
	}
}

function room(h: Hall, c: Loam, k: Kitchen, n: number): void {
	const under = GALLERY.y - GALLERY.thick;
	const { x0, x1, z0, z1 } = k;
	const { look } = h;
	const wall: V2[] = [
		[x0, 0],
		[x1, 0],
		[x1, under],
		[x0, under]
	];
	const holes = k.hatches.map((w): V2[] => [
		[w.x0, w.low],
		[w.x1, w.low],
		[w.x1, w.high],
		[w.x0, w.high]
	]);
	plate(c.of(look.wood, 'boards'), wall, z1, holes);
	plate(c.of(0xd9dcd8), wall, z1 - 0.12, holes);
	c.of(0xe4e6e0);
	for (const x of [x0 + 0.01, x1 - 0.01])
		c.quad([x, 0, z0], [x, 0, z1], [x, under, z1], [x, under, z0]);
	c.quad([x0, 0, z0 + 0.03], [x1, 0, z0 + 0.03], [x1, under, z0 + 0.03], [x0, under, z0 + 0.03]);
	c.of(0xf6f8ff, 'lamp');
	for (let x = x0 + 1.6; x < x1 - 1; x += 3.2)
		c.box([x, under - 0.05, (z0 + z1) / 2 + 1], [1.5, 0.06, 0.22]);
	// The pass: a steel shelf in front, frames round the hatches, warm lamps over the plates.
	c.of(0xb9bdbe, 'steel').box(
		[(x0 + x1) / 2, FLOOR + 0.99, z1 + 0.22],
		[x1 - x0 - 0.4, 0.05, 0.45]
	);
	c.of(look.wood, 'boards').box(
		[(x0 + x1) / 2, FLOOR + 0.48, z1 + 0.18],
		[x1 - x0 - 0.5, 0.94, 0.3]
	);
	hatches(h, c, k, n);
	k.fires.forEach((f, i) => {
		if (n) stove(c, f.x0, f.x1, f.z0, f.z1, i);
		else grill(c, f.x0, f.x1, f.z0, f.z1, f.y1);
		c.of(0xa8acae, 'steel').box(
			[(f.x0 + f.x1) / 2, under - 0.2, (f.z0 + f.z1) / 2],
			[f.x1 - f.x0, 0.34, 1.1]
		);
	});
}

/** Frames, lamps, plates that wait to be fetched, and between the hatches what there is to eat. */
function hatches({ look }: Hall, c: Loam, k: Kitchen, n: number): void {
	const { z1 } = k;
	for (const w of k.hatches) {
		const [mid, wide] = [(w.x0 + w.x1) / 2, w.x1 - w.x0];
		c.of(look.paint);
		for (const x of [w.x0, w.x1])
			c.box([x, (w.low + w.high) / 2, z1], [0.1, w.high - w.low + 0.1, 0.18]);
		c.box([mid, w.high, z1], [wide + 0.1, 0.1, 0.2]);
		for (const s of [-0.7, 0, 0.7]) bulb(c, [mid + s, w.high - 0.14, z1 + 0.05], 0.035);
		signPane(c, nameOf(n ? 'Küche' : 'Hendl'), [mid, FLOOR + 0.62, z1 + 0.345], 0.42, 0, 1);
		for (let i = 0; i < 4; i++) {
			const x = w.x0 + 0.35 + i * 0.5;
			c.of(0xeceae2).turned(
				[x, FLOOR + 1.02, z1 + 0.22],
				[
					[0.08, 0],
					[0.13, 0.015],
					[0.001, 0.012]
				],
				14
			);
			if (n)
				c.of(0xa8622a, 'meat').turned(
					[x, FLOOR + 1.03, z1 + 0.22],
					[
						[0.07, 0],
						[0.05, 0.05],
						[0.001, 0.06]
					],
					9
				);
			else
				c.of(0xa04a14, 'meat').tube(
					[
						[x - 0.08, FLOOR + 1.07, z1 + 0.22],
						[x, FLOOR + 1.08, z1 + 0.22],
						[x + 0.08, FLOOR + 1.06, z1 + 0.22]
					],
					[0.02, 0.055, 0.02],
					8
				);
		}
	}
	k.hatches.slice(1).forEach((w, i) => {
		const x = (w.x0 + k.hatches[i]!.x1) / 2;
		const wide = Math.min((w.x0 - k.hatches[i]!.x1) / 2 - 0.12, 0.33);
		const z = z1 + 0.03;
		c.of(look.paint).box([x, 1.72, z1 + 0.01], [wide * 2 + 0.08, 0.98, 0.03]);
		c.of(0xf0e8d2, 'paper').pane(
			[x - wide, 1.27, z],
			[x + wide, 1.27, z],
			[x + wide, 2.17, z],
			[x - wide, 2.17, z],
			[0, 0],
			[0.21, 0.297]
		);
	});
}

export function* kitchens(h: Hall, stock: Stock): Generator<void> {
	const c = new Loam();
	h.kitchens.forEach((k, n) => {
		room(h, c, k, n);
	});
	stock.set(c);
	yield;
	const kind = stock.kind({ shape: spit(true), until: 13 }, { shape: spit(false), until: 60 });
	for (const f of h.kitchens[0]!.fires)
		for (let k = 0; k < 4; k++) {
			const own = luck(Math.round(f.x0 * 10), k, 5);
			stock.put(kind, at((f.x0 + f.x1) / 2, 0.66 + k * 0.38, f.z1 - 0.2), new Color(1, 1, own));
		}
}
