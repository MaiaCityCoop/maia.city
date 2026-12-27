// Ivy and wild wine on the back walls: a dark ground of old leaves close to the plaster, one layer
// of leaves over it, and shoots that stand out into the light. Thick stems carry it from the floor.
import type { V3 } from '../../lake/seehaus/mould';
import { SKIN } from './heap';
import type { Wall } from './region';
import type { Site } from './site';
import { covers, gapsOf, onWall, sunk } from './onwall';

/** One layer: metres between two cards, half a card's size, out from the wall, and how light. */
export type Layer = {
	step: number;
	size: readonly [least: number, more: number];
	out: readonly [least: number, more: number];
	tone: number;
	/** Share of the places that get a card where the plant is thick, and how thick it must be. */
	share: number;
	from: number;
};
export const LAYERS: readonly Layer[] = [
	{ step: 0.27, size: [0.24, 0.05], out: [0.02, 0.03], tone: 0.34, share: 1, from: 0.12 },
	{ step: 0.2, size: [0.15, 0.05], out: [0.05, 0.1], tone: 0.72, share: 0.95, from: 0 },
	{ step: 0.23, size: [0.12, 0.05], out: [0.1, 0.3], tone: 1.1, share: 0.85, from: 0.45 }
];

/** Ivy keeps its leaves, wild wine turns red and drops them; its bare stems stay on the wall. */
export function climbers(s: Site, w: Wall): void {
	const kind = s.next() < 0.45 ? 'ivy' : 'wine';
	const at = onWall(w);
	const [a, b] = [w.from, w.from + w.s.length];
	const wide = Math.min(w.s.length, 3 + s.next() * 8);
	const middle = a + wide / 2 + s.next() * (w.s.length - wide);
	const tall = Math.min((w.h.eaves - w.h.bottom) * (0.35 + 0.6 * s.next()), 15);
	const gaps = gapsOf(s, w);
	const foot = sunk(s, w, middle);
	const wave = (u: number, k: number) =>
		Math.sin(u * 1.7 + k + s.mix.seed * 40) * 0.5 + Math.sin(u * 4.3 + k * 2) * 0.3;
	/** How thick the plant is at a place, 0 to 1, for a card of so much size. */
	const grown = (u: number, y: number, size: number) => {
		if (u - size < a || u + size > b || covers(gaps, u, y, size * 0.9)) return 0;
		const side = 1 - Math.abs(u - middle) / (wide / 2);
		const high =
			1 - (y - foot) / (tall * (0.62 + 0.38 * Math.sqrt(Math.max(side, 0))) + wave(u, 1));
		return Math.min(Math.max(Math.min(high * 3, side * 4 + wave(y, 3) * 0.5), 0), 1);
	};
	const n: V3 = [w.n[0], 0, w.n[1]];
	const area = [a, b, foot, foot + tall + 1] as const;
	for (const layer of LAYERS) s.leaves.climb(at, n, kind, area, layer, grown);
	stems(s, w, { middle, wide, foot }, (u, y) => grown(u, y, 0.02));
}

/** From one or two feet: a few old stems as thick as a wrist, and what branches off them. */
function stems(
	s: Site,
	w: Wall,
	{ middle, wide, foot }: { middle: number; wide: number; foot: number },
	grown: (u: number, y: number) => number
): void {
	const at = onWall(w);
	const h = s.solid.of(SKIN.bark, 0x55473a);
	const count = Math.round(4 + wide * 1.6);
	for (let k = 0; k < count; k++) {
		const old = k < 4;
		let [u, y] = [middle + (s.next() - 0.5) * (old ? 0.9 : wide * 0.5), foot - 0.1];
		const lean = (s.next() - 0.5) * (old ? 0.8 : 1.4);
		const line: V3[] = [at(u, y, old ? 0.07 : 0.04)];
		while (line.length < 26) {
			[u, y] = [u + lean * 0.35 + (s.next() - 0.5) * 0.3, y + 0.42];
			if (grown(u, y) < 0.15) break;
			line.push(at(u, y, (old ? 0.05 : 0.03) + 0.02 * s.next()));
		}
		const thick = old ? [0.05, 0.043, 0.034, 0.026, 0.02, 0.014] : [0.018, 0.014, 0.01, 0.006];
		if (line.length > 2) h.tube(line, thick, old ? 6 : 4);
	}
}
