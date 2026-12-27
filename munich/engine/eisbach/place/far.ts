// What one sees through the wood and over the bridge when the city itself is not there: the long
// pale wall of the Haus der Kunst, the offices and houses across the street. Outlines are the
// map's, heights and windows by eye. The city has the real ones, so there these stay hidden.
import type { Pt } from '../../../city/geo';
import { landAt, ZERO } from '../plan';
import { noise, type V3 } from './dice';
import { type Paint, Solid } from './solid';

type House = { ring: readonly Pt[]; foot: number; top: number; paint: Paint };
const LIME: Paint = { stuff: 'lime', tint: 0xa3958a, light: 1 };

const HOUSES: readonly House[] = [
	{
		ring: [
			[769, -715],
			[820, -700],
			[821, -704],
			[831, -701],
			[834, -712],
			[849, -707],
			[859, -742],
			[845, -746],
			[784, -781]
		],
		...{ foot: 2, top: 15.6, paint: LIME }
	},
	{
		ring: [
			[800, -661],
			[859, -644],
			[855, -632],
			[783, -564],
			[772, -660]
		],
		...{ foot: 2.5, top: 25, paint: { stuff: 'office', tint: 0xa09a90, light: 1 } }
	},
	{
		ring: [
			[859, -613],
			[883, -636],
			[894, -632],
			[915, -626],
			[912, -612],
			[864, -606]
		],
		...{ foot: 3, top: 21, paint: { stuff: 'plaster', tint: 0xc7b48f, light: 1 } }
	},
	{
		ring: [
			[916, -610],
			[920, -624],
			[956, -614],
			[957, -594],
			[941, -593]
		],
		...{ foot: 3, top: 20.5, paint: { stuff: 'plaster', tint: 0xb9a48c, light: 1 } }
	},
	{
		ring: [
			[974, -593],
			[981, -608],
			[1007, -600],
			[1002, -585]
		],
		...{ foot: 3, top: 24, paint: { stuff: 'plaster', tint: 0xb8ab94, light: 1 } }
	},
	{
		// The little brick house on the path, and beside it bicycles all day.
		ring: [
			[882.5, -689.5],
			[886.3, -688.4],
			[887.4, -692.3],
			[883.6, -693.4]
		],
		...{ foot: 1.6, top: 5.1, paint: { stuff: 'brick', tint: 0x55372a, light: 0.8 } }
	}
];

function house(c: Solid, { ring, foot, top, paint }: House): void {
	c.next();
	const area = ring.reduce((sum, [x, z], i) => {
		const [nx, nz] = ring[(i + 1) % ring.length]!;
		return sum + x * nz - nx * z;
	}, 0);
	// Walk so that the outside lies to the right hand of an upward wall.
	const line = area > 0 ? ring : [...ring].reverse();
	const at = ([x, z]: Pt, up: number): V3 => [x, ZERO + up, z];
	line.forEach((a, i) => {
		const b = line[(i + 1) % line.length]!;
		c.quad(at(b, foot), at(a, foot), at(a, top), at(b, top), paint);
	});
	const middle: Pt = [
		line.reduce((s, p) => s + p[0], 0) / line.length,
		line.reduce((s, p) => s + p[1], 0) / line.length
	];
	line.forEach((a, i) => {
		const b = line[(i + 1) % line.length]!;
		c.quad(at(b, top), at(a, top), at(middle, top + 0.6), at(middle, top + 0.6), {
			...paint,
			stuff: 'plain',
			tint: 0x5b5a58
		});
	});
}

/** Level ground out to the horizon, so that no bright gap shows between trunks. */
function plain(c: Solid): void {
	const [x, z] = [911, -700];
	const y = ZERO + 1;
	const paint: Paint = { stuff: 'plain', tint: 0x4a5230, light: 0.5 };
	const n = 24;
	for (let i = 0; i < n; i++) {
		const [a, b] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832];
		const p = (w: number, r: number, up = 0): V3 => [
			x + Math.cos(w) * r,
			y + up,
			z + Math.sin(w) * r
		];
		c.quad(p(a, 46), p(b, 46), p(b, 14000, -0.5), p(a, 14000, -0.5), paint);
	}
	c.quad(
		[800, landAt(870, -655) + 0.02, -640],
		[1000, landAt(950, -655) + 0.02, -640],
		[1000, landAt(950, -655) + 0.02, -655],
		[800, landAt(870, -655) + 0.02, -655],
		{ stuff: 'kerb', tint: 0x4c4b49, light: 1 }
	);
}

/** Where the plan ends the stream runs on into the park, and the park closes the view. */
function beyond(c: Solid): void {
	const [w, e, y] = [904.6, 921, ZERO + 0.04];
	const water: Paint = { stuff: 'gloss', tint: 0x2c3a26, light: 0.6 };
	c.quad([w - 0.6, y, -724], [e + 0.6, y, -724], [e + 4, y, -806], [w - 2, y, -806], water);
	const green: Paint = { stuff: 'grove', tint: 0x35491f, light: 0.5 };
	const line: [number, number][] = [
		[852, -790],
		[880, -806],
		[905, -812],
		[930, -808],
		[955, -790],
		[972, -760],
		[976, -720],
		[974, -680],
		[966, -652]
	];
	line.slice(1).forEach(([x, z], i) => {
		const [px, pz] = line[i]!;
		const n = Math.ceil(Math.hypot(x - px, z - pz) / 2);
		const at = (k: number, up: number): V3 => {
			const [ax, az] = [px + ((x - px) * k) / n, pz + ((z - pz) * k) / n];
			return [ax, ZERO + up * (13 + 9 * noise(ax * 0.17, az * 0.17)), az];
		};
		for (let k = 0; k < n; k++) c.quad(at(k, 0), at(k + 1, 0), at(k + 1, 1), at(k, 1), green);
	});
}

export function farHouses(): Solid {
	const c = new Solid();
	for (const h of HOUSES) house(c, h);
	plain(c);
	beyond(c);
	return c;
}
