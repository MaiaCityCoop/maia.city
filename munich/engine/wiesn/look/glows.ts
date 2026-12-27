// Where the field shines after dark, told once for the glow over ground, walls and people.
import { BOOTHS, MASTS, RIDES, SETBACK, TENTS } from '../site';
import { gardens } from '../layout';
import type { Glow } from './light';

const WARM = [1, 0.6, 0.27] as const;
const dim = (hue: readonly [number, number, number], by: number): [number, number, number] => [
	hue[0] * by,
	hue[1] * by,
	hue[2] * by
];
const RIDE_HUES: Record<string, readonly [number, number, number]> = {
	wheel: [1, 0.72, 0.42],
	slide: [1, 0.5, 0.2],
	coaster: [0.35, 0.6, 1],
	drop: [0.9, 0.25, 0.8],
	chains: [1, 0.68, 0.32],
	boats: [0.4, 1, 0.55],
	cars: [0.95, 0.3, 0.65],
	mouse: [1, 0.35, 0.2],
	disc: [1, 0.55, 0.28],
	crinoline: [0.6, 0.72, 1],
	ghosts: [1, 0.36, 0.14]
};

export function fairGlows(): Glow[] {
	const out: Glow[] = [];
	for (const t of TENTS) {
		for (const at of [-0.32, 0, 0.32])
			out.push({
				a: t.side * (SETBACK - 3),
				b: t.b + at * t.wide,
				reach: 17,
				hue: dim(WARM, at ? 2.2 : 4)
			});
		out.push({
			a: t.side * (SETBACK + t.deep / 2),
			b: t.b,
			reach: t.wide * 0.8,
			hue: dim(WARM, 0.8)
		});
	}
	for (const s of BOOTHS) {
		const [c, d] = [Math.cos(s.turn), Math.sin(s.turn)];
		out.push({ a: s.a + c * 2, b: s.b + d * 2, reach: 10, hue: dim([1, 0.74, 0.44], 3.2) });
	}
	for (const r of RIDES)
		out.push({
			a: r.a,
			b: r.b,
			reach: Math.max(...r.half) + 14,
			hue: dim(RIDE_HUES[r.name]!, 3.6)
		});
	const { tables } = gardens();
	for (let i = 0; i < tables.length; i += 6)
		out.push({ a: tables[i]!.a, b: tables[i]!.b, reach: 9, hue: dim(WARM, 0.7) });
	for (const [a, b] of MASTS) out.push({ a, b, reach: 19, hue: dim([1, 0.7, 0.4], 1.5) });
	return out;
}
