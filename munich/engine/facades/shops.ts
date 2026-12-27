// Which panes of a front are one shop, number for number as the shader lays them out in
// glsl/shop.ts, so that awnings and hanging signs belong to the shop they hang on.
import { dice } from './dice';
import { NAMES, type Show, stallOf } from './goods/names';
import type { Piece } from './foot';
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
	/** How much of the house's own wall stands at both its ends. */
	stand: number;
	/** Its floor over the one the house counts from. */
	lift: number;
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

/** No shop on a shorter front. */
export const SLIVER = 2.6;
/** Metres of a row of shops that belong to the way up to the flats, and what they hold. */
export const GATE = 1.8;
/** The house's own door between its shops, as `gateWide` in glsl/shop.ts: its middle, or null. */
export function gateOf(h: House, f: Front): (Gate & { lift: number }) | null {
	const own = f.foot.find((p) => p.door);
	const gate = own && gateIn(h, f, own);
	return gate ? { ...gate, u: gate.u + own.from, lift: own.lift } : null;
}

type Gate = { u: number; first: boolean };
/** The same within one piece of the ground floor, in metres from its start. */
function gateIn(h: House, f: Front, p: Piece): Gate | null {
	const length = Math.floor((p.to - p.from) * 100) / 100;
	if (!p.door || p.role !== 'shops' || f.grid.storeys < 1 || length <= 7) return null;
	if (h.style === 'glass' || h.style === 'solemn' || h.style === 'shed') return null;
	const first = dice(Math.floor(h.seed * 255), 1, 5)[1] < 0.5;
	return { u: first ? 0.3 + GATE / 2 : length - 0.3 - GATE / 2, first };
}

export const shopsOf = (h: House, f: Front): Shop[] =>
	f.foot.flatMap((p) => (p.role === 'shops' ? rowOf(h, f, p) : []));

/** The shops of one piece of the ground floor. */
function rowOf(h: House, f: Front, p: Piece): Shop[] {
	const seed = Math.floor(h.seed * 255);
	const house = dice(seed, 1, 5);
	const gate = gateIn(h, f, p);
	const length = Math.floor((p.to - p.from) * 100) / 100 - (gate ? GATE : 0);
	// A splinter of a wall round a corner holds no shop.
	if (length < SLIVER) return [];
	const start = 0.3 + (gate?.first ? GATE : 0);
	const stand = h.style === 'rich' || h.style === 'plain' ? 0.26 : gate ? 0.13 : 0;
	const units = Math.max(Math.floor((length - 0.6) / (3.7 + house[0] * 1.3) + 0.5), 1);
	const wide = (length - 0.6) / units;
	const step = 6 * (1 + Math.floor(house[0] * 6)) + (house[1] < 0.5 ? 1 : -1);
	const out: Shop[] = [];
	for (let c = 0; c < units; ) {
		const { to, id } = shopAt(c, units, seed, Math.floor(house[1] * 4) + (p.n % 8) * 4);
		const first = Math.floor(house[2] * NAMES.length);
		const sells = h.style === 'shed' ? stallOf(first, id) : (first + id * step) % NAMES.length;
		const d = dice(seed, id, 31);
		out.push({
			from: p.from + start + c * wide,
			to: p.from + start + to * wide,
			lift: p.lift,
			stand,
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
