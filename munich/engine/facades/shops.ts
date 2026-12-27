// Which panes of a front are one shop, number for number as the shader lays them out in
// glsl/shop.ts, so that awnings and hanging signs belong to the shop they hang on.
import { dice } from './dice';
import { NAMES, type Show } from './goods/names';
import type { House } from './houses';
import type { Front } from './layout';

export type Shop = {
	/** Metres along the front. */
	from: number;
	to: number;
	/** Its name's place in goods/names.ts, and what it shows. */
	sells: number;
	show: Show;
	/** How its front is built: 0 stone piers, 1 glass from end to end, 2 painted wood. */
	make: 0 | 1 | 2;
	/** Steady chances of its own. */
	d: [number, number, number];
	e: [number, number, number];
	f: [number, number, number];
};

const FRONT_CUTS = [0.42, 0.5, 0.42] as const;

/** The panes from and to that belong to the same shop as pane c, and the shop's number. */
export function shopAt(c: number, units: number, seed: number, shift: number) {
	const b = Math.floor((c + shift) / 4);
	const i = c + shift - b * 4;
	const wall = dice(seed, b, 29).map((v, k) => v <= FRONT_CUTS[k]!);
	const edges = [0, ...[1, 2, 3].filter((k) => wall[k - 1]), 4];
	const from = edges.findLast((k) => k <= i)!;
	const to = edges.find((k) => k > i)!;
	const start = b * 4 - shift;
	return { from: Math.max(start + from, 0), to: Math.min(start + to, units), id: b * 4 + from };
}

export function shopsOf(h: House, f: Front): Shop[] {
	if (!f.grid.shops) return [];
	const seed = Math.floor(h.seed * 255);
	const house = dice(seed, 1, 5);
	const length = Math.floor(f.length * 100) / 100;
	const units = Math.max(Math.floor((length - 0.6) / (3.7 + house[0] * 1.3) + 0.5), 1);
	const wide = (length - 0.6) / units;
	const step = 6 * (1 + Math.floor(house[0] * 6)) + (house[1] < 0.5 ? 1 : -1);
	const out: Shop[] = [];
	for (let c = 0; c < units; ) {
		const { to, id } = shopAt(c, units, seed, Math.floor(house[1] * 4));
		const sells = (Math.floor(house[2] * NAMES.length) + id * step) % NAMES.length;
		const d = dice(seed, id, 31);
		out.push({
			from: 0.3 + c * wide,
			to: 0.3 + to * wide,
			sells,
			show: NAMES[sells]!.show,
			make: d[1] < 0.46 ? 0 : d[1] < 0.78 ? 1 : 2,
			d,
			e: dice(seed, id, 37),
			f: dice(seed, id, 53)
		});
		c = to;
	}
	return out;
}
