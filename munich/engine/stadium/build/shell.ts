// What carries and closes the stands: walls behind and beside them, the ribs and columns under the
// west curve, parapets, the stairs through the mouths, the block names on the walls.
import { barriers, BARRIER } from '../plan/barriers';
import { at, stretch } from '../plan/edge';
import { deepAt, MOUTH, mouthTop, rowsAt, type Stand, yOf } from '../plan/rows';
import { STANDS } from '../plan/stands';
import { standFloor, walls } from '../plan/walk';
import type { Wall } from '../plan/ground';
import { cardOf } from './print';
import type { Form, V3 } from './form';
import { point } from './steps';

/** A wall of the plan as a slab with a coping. */
function slab(f: Form, w: Wall, cope = 0): void {
	const [dx, dz] = [w.to[0] - w.from[0], w.to[1] - w.from[1]];
	const long = Math.hypot(dx, dz);
	if (long < 0.01) return;
	const [nx, nz] = [(-dz / long) * w.thick, (dx / long) * w.thick];
	const from: V3 = [w.from[0] - nx / 2, w.low, w.from[1] - nz / 2];
	f.block(from, [dx, 0, dz], [nx, 0, nz], w.high - w.low, w.low < 0.1 ? 'b' : '');
	if (!cope) return;
	const out = w.thick / 2 + cope;
	const [cx, cz] = [(-dz / long) * out, (dx / long) * out];
	f.block([w.from[0] - cx, w.high, w.from[1] - cz], [dx, 0, dz], [cx * 2, 0, cz * 2], 0.07, '');
}

/** Backs and sides of all stands, as the walker meets them. */
export function backs(f: Form): void {
	for (const w of walls()) {
		if (w.kind === 'wall') {
			f.of('wall', w.name === 'long' ? 0x9a978e : 0x9d988c, 0.92);
			slab(f, w, 0.05);
		} else if (w.kind === 'side') {
			f.of('wall', 0xa29d92, 0.92);
			slab(f, w);
		}
	}
}

/** Ribs behind the west curve and dark openings between them, so that its back is no plain drum. */
export function ribs(f: Form): void {
	const west = STANDS.find((s) => s.name === 'west')!;
	const long = west.sides![1];
	const step = 4.6;
	for (let s = 4; s < long - 1; s += step) {
		const deep = deepAt(west, s);
		const top = yOf(west, rowsAt(west, s) - 1) + west.back.high - 0.5;
		const p = (u: number, d: number) => at(west.edge, u, d);
		const w = 0.2 / stretch(west.edge, s, deep);
		const [a, b, c] = [p(s - w, deep), p(s + w, deep), p(s - w, deep + 0.75)];
		f.of('wall', 0x918c81, 0.92);
		f.block([b.x, 0, b.z], [a.x - b.x, 0, a.z - b.z], [c.x - a.x, 0, c.z - a.z], top, 'b');
		const near = west.doors!.some((d) => Math.abs(d.s - s - step / 2) < d.wide * 0.75);
		if (s + step > long - 1 || near) continue;
		// A long opening high under the steps, with a sill, and a coat of paint at arm's height.
		const [r, q] = [p(s + 0.55, deep + 0.115), p(s + step - 0.55, deep + 0.115)];
		f.of('paint', 0x191b1c, 0.9);
		f.quad([q.x, 3.5, q.z], [r.x, 3.5, r.z], [r.x, 5.2, r.z], [q.x, 5.2, q.z]);
		f.of('wall', 0xaaa598, 0.9);
		const [ri, qi] = [p(s + 0.45, deep + 0.09), p(s + step - 0.45, deep + 0.09)];
		const [ro, qo] = [p(s + 0.45, deep + 0.26), p(s + step - 0.45, deep + 0.26)];
		f.quad([qi.x, 3.5, qi.z], [qo.x, 3.47, qo.z], [ro.x, 3.47, ro.z], [ri.x, 3.5, ri.z]);
		f.quad([qo.x, 3.35, qo.z], [ro.x, 3.35, ro.z], [ro.x, 3.47, ro.z], [qo.x, 3.47, qo.z]);
	}
	// Two broad stripes of the club's colours run round the foot.
	for (let s = 4; s < long - 2; s += 2) {
		if (west.doors!.some((d) => Math.abs(d.s - s - 1) < d.wide)) continue;
		const [r, q] = [
			at(west.edge, s, deepAt(west, s) + 0.112),
			at(west.edge, s + 2, deepAt(west, s + 2) + 0.112)
		];
		for (const [y, h, c] of [
			[0.9, 0.55, 0x86b6dd],
			[1.45, 0.55, 0xd9dad6]
		] as const) {
			f.of('plaster', c, 0.85);
			f.quad([q.x, y, q.z], [r.x, y, r.z], [r.x, y + h, r.z], [q.x, y + h, q.z]);
		}
	}
}

/** The stairs that come up through the mouths, and the dark ceiling over their lower part. */
export function mouths(f: Form): void {
	const west = STANDS.find((s) => s.name === 'west')!;
	const { d: top, y } = mouthTop(west);
	const n = Math.round(y / MOUTH.step);
	for (const m of west.mouths ?? []) {
		const wide = (d: number) => m.wide / 2 / stretch(west.edge, m.s, d);
		for (let k = 0; k < n; k++) {
			const [d, e] = [top + k * MOUTH.tread, top + (k + 1) * MOUTH.tread];
			const h = y - (y / n) * (k + 1);
			const p = (side: number, v: number, high: number): V3 =>
				point(west, m.s + side * wide(v), v, high);
			f.of('step', 0x98938a, 0.9, 2);
			f.quad(p(1, e, h), p(-1, e, h), p(-1, d, h), p(1, d, h));
			f.quad(p(-1, d, h), p(-1, d, h + y / n), p(1, d, h + y / n), p(1, d, h));
		}
	}
	// The concourse under the steps: its ceiling follows them, its floor is the forecourt's.
	const long = west.sides![1];
	f.of('wall', 0x6d6960, 0.95);
	for (let s = west.sides![0]; s < long - 0.1; s += 3) {
		const t = Math.min(s + 3, long);
		if (west.mouths!.some((m) => m.s > s - 1.4 && m.s < t + 1.4)) continue;
		const d = top + 1.2;
		const p = (u: number, v: number, high: number) => point(west, u, v, high);
		const [a, b] = [deepAt(west, s), deepAt(west, t)];
		const under = (u: number, v: number) => standFloor(west, u, v) - 0.45;
		f.quad(p(s, d, under(s, d)), p(s, a, under(s, a)), p(t, b, under(t, b)), p(t, d, under(t, d)));
		f.quad(p(s, d, 0), p(s, d, under(s, d)), p(t, d, under(t, d)), p(t, d, 0));
	}
}

/** Rails between standing people, and along the stairs: painted tubes, chipped by a lifetime. */
export function rails(f: Form, stand: Stand): void {
	for (const { from, to, y, s, e, d } of barriers(stand)) {
		f.of('steel', stand.name === 'west' ? 0x5f8fbf : 0x8f979c, 0.5, 1);
		const high = y + BARRIER.high;
		const mid = at(stand.edge, (s + e) / 2, d);
		f.rod(
			[
				[from.x, high, from.z],
				[mid.x, high, mid.z],
				[to.x, high, to.z]
			],
			BARRIER.pipe / 2,
			6
		);
		const long = Math.hypot(to.x - from.x, to.z - from.z);
		const n = Math.max(Math.round(long / BARRIER.post), 1);
		for (let i = 0; i <= n; i++) {
			const p = at(stand.edge, s + (e - s) * (0.04 + (0.92 * i) / n), d);
			f.rod(
				[
					[p.x, y - 0.02, p.z],
					[p.x, high, p.z]
				],
				0.021,
				5
			);
		}
	}
}

/** Names of the blocks on the walls behind them, big enough to be read from the pitch. */
export function names(f: Form): void {
	for (const stand of STANDS)
		for (const b of stand.blocks) {
			const s = (Math.max(b.from, stand.sides?.[0] ?? 0) + b.to) / 2;
			const last = rowsAt(stand, s) - 1;
			const d = deepAt(stand, s) - stand.back.thick / 2 - 0.02;
			const y = yOf(stand, last) + (stand.kind === 'seat' ? 1.5 : 0.25);
			const size = stand.kind === 'seat' ? 0.9 : 0.75;
			const h = size / 2 / stretch(stand.edge, s, d);
			const [p, q] = [at(stand.edge, s - h, d), at(stand.edge, s + h, d)];
			f.of('print', 0xffffff, 0.7);
			f.quad(
				[p.x, y, p.z],
				[q.x, y, q.z],
				[q.x, y + size, q.z],
				[p.x, y + size, p.z],
				cardOf(`block ${b.name}`)
			);
		}
}
