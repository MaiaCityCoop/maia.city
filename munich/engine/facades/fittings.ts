// What the trades have left on a house: rain pipes, lamps over the shops, vents, alarm boxes, a cable.
import { pieceAt, taken } from './foot';
import type { Axes } from './frame';
import { type House, pick } from './houses';
import type { Front } from './layout';
import { pipe, slab } from './moulding';
import { gateOf, shopsOf } from './shops';
import { bare, type Soup, STUFF } from './soup';

/** Where the rain comes down a front: at its start, and once more half way along a very long one. */
export function pipesOf({ length, grid }: Front): number[] {
	const { bay, columns, margin } = grid;
	if (length < 7) return [];
	return length < 24 || columns < 6
		? [0.22]
		: [0.22, margin + 2 * Math.floor(columns / 4 + 0.5) * bay];
}

/** Rain runs down in zinc or copper; the last man's height is cast iron, against carts and boots. */
export function downpipe(
	soup: Soup,
	axes: Axes,
	h: House,
	house: readonly number[],
	u: number,
	from: number
): void {
	const zinc = bare(STUFF.metal, h.seed, house[2]! < 0.5 ? [104, 84, 68] : [142, 143, 142]);
	const iron = bare(STUFF.metal, h.seed, house[1]! < 0.5 ? [52, 54, 54] : [96, 98, 96]);
	const high = h.eaves - h.bottom;
	const foot = from + 1.3 + 0.7 * house[0]!;
	pipe(soup, axes, u, [from ? from : foot, high - 0.2], 0.09, 0.05, zinc);
	if (!from) pipe(soup, axes, u, [0, foot + 0.06], 0.09, 0.066, iron);
	for (let y = foot + 1.1; y < high - 1; y += 2.6)
		slab(soup, axes, [u - 0.075, u + 0.075], [y, y + 0.05], [0, 0.155], zinc);
}

/** The small things on one stretch of a front, which starts `from` metres along it. */
export function fittings(
	soup: Soup,
	axes: Axes,
	h: House,
	f: Front,
	from: number,
	length: number
): void {
	const { ground, shops } = f.grid;
	const floorOf = (u: number) => pieceAt(f.foot, u + from).lift;
	const dark = bare(STUFF.metal, h.seed, [38, 39, 41]);
	const pale = bare(STUFF.metal, h.seed, [186, 186, 180]);
	const inside = (u: number, room: number) => u > room && u < length - room;
	if (!shops) {
		// A lamp by the door, a grille that lets a cellar or a bath breathe.
		const lamp = length * (0.2 + 0.6 * pick(h.seed, 71));
		const y = floorOf(lamp);
		const free = !taken(f.foot, lamp + from - 0.1, lamp + from + 0.1, 0);
		if (free && inside(lamp, 0.4) && pick(h.seed, 72) < 0.5) {
			slab(soup, axes, [lamp - 0.03, lamp + 0.03], [y + 2.36, y + 2.42], [0, 0.14], dark);
			slab(soup, axes, [lamp - 0.08, lamp + 0.08], [y + 2.1, y + 2.38], [0.06, 0.22], pale);
		}
		return;
	}
	const gate = gateOf(h, f);
	const door = gate ? gate.u - from : -1;
	if (gate && inside(door, 0.8)) {
		// The step before the way up to the flats, and a lamp over it.
		const step = bare(STUFF.trim, h.seed, [168, 164, 156]);
		slab(
			soup,
			axes,
			[door - 0.74, door + 0.74],
			[gate.lift - 0.05, gate.lift + 0.13],
			[0, 0.26],
			step
		);
		const y = gate.lift + Math.min(ground - gate.lift - 0.9, 2.95) + 0.42;
		if (y < ground - 0.3)
			slab(soup, axes, [door - 0.12, door + 0.12], [y - 0.08, y + 0.08], [0, 0.14], pale);
	}
	for (const s of shopsOf(h, f)) {
		const [a, b] = [s.from - from + s.stand, s.to - from - s.stand];
		// Spots on thin arms light the name of a painted front.
		if (s.make !== 1 && s.f[0] >= 0.6 && b - a < 9) {
			const n = Math.max(Math.round((b - a) / 1.7), 1);
			for (let i = 0; i < n; i++) {
				const u = a + ((i + 0.5) * (b - a)) / n;
				if (!inside(u, 0.2)) continue;
				slab(soup, axes, [u - 0.01, u + 0.01], [ground - 0.2, ground - 0.18], [0, 0.42], dark);
				slab(soup, axes, [u - 0.045, u + 0.045], [ground - 0.29, ground - 0.17], [0.36, 0.5], dark);
			}
		}
		const pier = a + 0.16;
		if (inside(pier, 0.2) && s.f[2] > 0.6)
			slab(soup, axes, [pier - 0.07, pier + 0.07], [s.lift + 2.5, s.lift + 2.68], [0, 0.07], pale);
	}
}
