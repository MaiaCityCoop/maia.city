// The rows of every stand as cast steps: a tread and a riser for each piece of a row, half steps
// where stairs run through, the walk along the front and the floor behind the last row. All of it
// is asked from the plan, so what one sees is what one walks on.
import { at, stretch } from '../plan/edge';
import { aisleAt, deepAt, dOf, holeAt, length, rowsAt, type Stand, yOf } from '../plan/rows';
import { stepsOf } from '../plan/walk';
import type { Form, V3 } from './form';

/** Metres of a bend that one straight piece of a row may stand for. */
const CHORD = 2;
/** Paint on edges: none, white, yellow; ten more where a row is deep and has seats. */
const PAINT = { none: 0, white: 1, yellow: 2, deep: 10 } as const;

export const point = (stand: Stand, s: number, d: number, y: number): V3 => {
	const p = at(stand.edge, s, d);
	return [p.x, y, p.z];
};

/** Where a row is cut: at the bends' chords, at stairs, at holes. */
function cuts(stand: Stand, row: number): number[] {
	const long = length(stand);
	const d = dOf(stand, row);
	const out = new Set<number>([0, long]);
	const bent = stand.edge.pieces.length > 1;
	if (bent) for (let s = CHORD; s < long; s += CHORD) out.add(s);
	else for (let s = 12; s < long; s += 12) out.add(s);
	for (const { s, wide } of stand.aisles) {
		const half = wide / 2 / stretch(stand.edge, s, d);
		out.add(s - half).add(s + half);
	}
	for (const { s, wide } of stand.mouths ?? []) {
		const half = wide / 2 / stretch(stand.edge, s, d);
		out.add(s - half).add(s + half);
	}
	for (const h of stand.holes ?? []) out.add(Math.min(Math.max(h.to, 0), long));
	const list = [...out].filter((s) => s >= 0 && s <= long).sort((a, b) => a - b);
	return list.filter((s, i) => !i || s - list[i - 1]! > 0.02);
}

/** One step from `d` to `e`, `up` metres high in front, between `s` and `t`. */
function step(
	f: Form,
	stand: Stand,
	[s, t]: readonly [number, number],
	[d, e]: readonly [number, number],
	y: number,
	up: number,
	paint: number
): void {
	const p = (u: number, v: number, h: number) => point(stand, u, v, h);
	const [u0, u1] = [s, t].map((u) => u * stretch(stand.edge, (s + t) / 2, d));
	f.extra = paint;
	f.quad(p(s, d, y), p(t, d, y), p(t, e, y), p(s, e, y), [
		[u0!, 0],
		[u1!, 0],
		[u1!, e - d],
		[u0!, e - d]
	]);
	// The riser is measured down from its upper edge.
	if (up > 0.001)
		f.quad(p(s, d, y - up), p(t, d, y - up), p(t, d, y), p(s, d, y), [
			[u0!, up],
			[u1!, up],
			[u1!, 0],
			[u0!, 0]
		]);
}

const CONCRETE: Record<Stand['name'], number> = {
	main: 0xa8a49b,
	long: 0xa39f97,
	west: 0x9f9a90,
	east: 0xb3b0a8,
	corner: 0xb3b0a8
};

/** Rows `from` to `to` of a stand. */
export function rows(f: Form, stand: Stand, from: number, to: number): void {
	f.of('step', CONCRETE[stand.name], 0.9);
	const steps = stepsOf(stand);
	const deep = stand.kind === 'seat' ? PAINT.deep : 0;
	for (let row = from; row < Math.min(to, stand.rows); row++) {
		const list = cuts(stand, row);
		const [d, y] = [dOf(stand, row), yOf(stand, row)];
		for (let i = 1; i < list.length; i++) {
			const span = [list[i - 1]!, list[i]!] as const;
			const mid = (span[0] + span[1]) / 2;
			const last = rowsAt(stand, mid) - 1;
			if (row > last || holeAt(stand, mid, row)) continue;
			const next = row === last ? deepAt(stand, mid) : dOf(stand, row + 1);
			const up = row ? stand.rise : stand.first - stand.low;
			const stairs = aisleAt(stand, mid, d + 0.01, row) >= 0;
			const paint = stairs ? PAINT.yellow : row === stand.cross[0]?.after ? PAINT.white : 0;
			if (stairs && steps === 2 && row < last) {
				const half = next - stand.tread / 2;
				step(f, stand, span, [d, half], y, up / 2, PAINT.yellow);
				step(f, stand, span, [half, next], y + stand.rise / 2, stand.rise / 2, PAINT.yellow);
			} else step(f, stand, span, [d, next], y, stairs && steps === 2 ? up / 2 : up, paint + deep);
		}
	}
}

/** The walk along the front: a slab on the grass side, with the few steps up to the first row. */
export function walk(f: Form, stand: Stand): void {
	f.of('step', CONCRETE[stand.name], 0.92);
	const list = cuts(stand, 0);
	const steps = stepsOf(stand);
	const up = stand.first - stand.low;
	const n = Math.max(Math.ceil(up / (stand.rise / steps)) - 1, 0);
	for (let i = 1; i < list.length; i++) {
		const span = [list[i - 1]!, list[i]!] as const;
		const mid = (span[0] + span[1]) / 2;
		if (holeAt(stand, mid, 0)) continue;
		const stairs = aisleAt(stand, mid, stand.gap, 0) >= 0;
		const upTo = stand.gap - (stairs ? n * 0.3 : 0);
		step(f, stand, span, [0, upTo], stand.low, stand.low, PAINT.none);
		if (!stairs) continue;
		for (let k = 1; k <= n; k++)
			step(
				f,
				stand,
				span,
				[stand.gap - (n - k + 1) * 0.3, stand.gap - (n - k) * 0.3],
				stand.low + (up / (n + 1)) * k,
				up / (n + 1),
				PAINT.yellow
			);
	}
}
