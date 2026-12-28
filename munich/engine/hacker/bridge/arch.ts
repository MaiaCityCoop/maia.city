// One riveted arch: two chords of plates and angles with lattice between, plates where bars meet,
// hangers down to the cross girders, and the tie that keeps its feet together.
import { type Matrix4, Vector3 } from 'three';
import type { Form, V3 } from '../kit/form';
import { between } from '../kit/many';
import { ARCH, at, level, SPAN, SPANS, TIE } from '../plan';
import { BAR, PLATE, PLATE2 } from './paint';
import { BAY, BAYS, BENCH, lower, SADDLE, SEAT, tieEnds, upper } from './shape';

const SIDE: V3 = [0, 0, 1];
/** Half the distance between the two walls of lattice in one arch. */
const WALL = BENCH / 2 - 0.09;

/** A flat plate square to the bridge, its corners told along the arch. */
function gusset(f: Form, s: number, y: number, t: number, wide: number, high: number): void {
	const c = 0.3;
	const [w, h] = [wide / 2, high / 2];
	const ring: [number, number][] = [
		[-w, -h * c],
		[-w * c, -h],
		[w * c, -h],
		[w, -h * c],
		[w, h * c],
		[w * c, h],
		[-w * c, h],
		[-w, h * c]
	];
	for (const face of [-1, 1]) {
		const p = (i: number): V3 => [s + ring[i]![0], y + ring[i]![1], t + face * 0.016];
		const uv = (i: number) => [ring[i]![0], ring[i]![1]] as const;
		for (const [a, b, d, e] of [
			[0, 1, 2, 3],
			[0, 3, 4, 7],
			[7, 4, 5, 6]
		] as const) {
			const n = face > 0 ? [a, b, d, e] : [b, a, e, d];
			f.quad(p(n[0]!), p(n[1]!), p(n[2]!), p(n[3]!), n.map(uv), high / 2);
		}
	}
}

function chord(f: Form, line: (u: number) => number, up: number, fine: boolean): void {
	const n = fine ? BAYS * 2 : BAYS;
	for (let i = 0; i < n; i++) {
		const [u, v] = [i / n, (i + 1) / n];
		const [a, b]: [V3, V3] = [
			[u * SPAN, line(u), 0],
			[v * SPAN, line(v), 0]
		];
		// The broad plate one could walk up, and under it the walls that carry it.
		f.of(fine ? PLATE2 : BAR).bar(a, b, SIDE, BENCH, 0.03, u * SPAN * 1.2);
		for (const t of [-WALL, WALL]) {
			const drop = (p: V3): V3 => [p[0], p[1] - up * 0.14, t];
			f.of(PLATE).bar(drop(a), drop(b), [0, 1, 0], 0.27, 0.026, u * SPAN * 1.2);
			if (!fine) continue;
			const lip = (p: V3): V3 => [p[0], p[1] - up * 0.27, t];
			f.of(BAR).bar(lip(a), lip(b), SIDE, 0.12, 0.014);
		}
	}
}

/** Struts and crossed ties between the chords, on both walls. */
function lattice(f: Form, fine: boolean): void {
	for (let i = 0; i <= BAYS; i++) {
		const u = i / BAYS;
		const s = u * SPAN;
		const [hi, lo] = [upper(u) - 0.1, lower(u) + 0.1];
		for (const t of [-WALL, WALL]) {
			f.of(PLATE).bar([s, lo, t], [s, hi, t], [1, 0, 0], 0.13, 0.03);
			if (fine) {
				gusset(f, s, hi - 0.1, t * 1.06, 0.52, 0.34);
				gusset(f, s, lo + 0.1, t * 1.06, 0.52, 0.34);
			}
			if (i === BAYS) continue;
			const v = (i + 1) / BAYS;
			const [hi2, lo2] = [upper(v) - 0.1, lower(v) + 0.1];
			f.of(BAR).bar([s, lo, t], [s + BAY, hi2, t], [0, 1, 0], 0.085, 0.016);
			f.bar([s, hi, t * 0.94], [s + BAY, lo2, t * 0.94], [0, 1, 0], 0.085, 0.016);
		}
		if (!fine) continue;
		// Flat bars zigzag between the two walls, seen when one looks up into the arch.
		f.of(BAR);
		const v = Math.min((i + 1) / BAYS, 1);
		const way = i % 2 ? 1 : -1;
		f.bar([s, lo, -WALL * way], [v * SPAN, lower(v) + 0.1, WALL * way], [0, 1, 0], 0.02, 0.06);
	}
}

/** The tie at head height and what hangs from the arch: two flat bars at every second node. */
function hung(f: Form, fine: boolean): void {
	const [a, b] = tieEnds().map((u) => u * SPAN) as [number, number];
	for (const t of [-WALL + 0.06, WALL - 0.06]) {
		f.of(PLATE).bar([a, TIE, t], [b, TIE, t], [0, 1, 0], 0.3, 0.024);
		f.of(BAR).bar([a, TIE + 0.15, t], [b, TIE + 0.15, t], SIDE, 0.12, 0.016);
		f.bar([a, TIE - 0.15, t], [b, TIE - 0.15, t], SIDE, 0.12, 0.016);
	}
	for (let i = 2; i < BAYS; i += 2) {
		const u = i / BAYS;
		const s = u * SPAN;
		const top = lower(u) + 0.05;
		if (top < 0.4) continue;
		for (const t of [-0.1, 0.1]) f.of(PLATE).bar([s, -0.5, t], [s, top, t], [1, 0, 0], 0.17, 0.018);
		if (!fine) continue;
		// Small battens keep the two bars apart; a plate holds them to the tie.
		f.of(BAR);
		for (let y = 0.35; y < top - 0.2; y += 0.62)
			f.bar([s, y, -0.1], [s, y, 0.1], [0, 1, 0], 0.1, 0.05);
		if (top > TIE + 0.4)
			for (const t of [-WALL + 0.03, WALL - 0.03]) gusset(f, s, TIE, t, 0.62, 0.5);
	}
}

/** Over each pier plates close the gap between two arches: the broad foot everybody sits on. */
export function saddles(f: Form): void {
	for (let i = 0; i <= SPANS; i++)
		for (const side of [-1, 1]) {
			const from = i * SPAN;
			const high = level(from);
			f.place = ([s, y, t]) => {
				const [x, z] = at(from + s, side * ARCH + t);
				return [x, high + y, z];
			};
			const [a, b] = [i ? -SADDLE : 0, i < SPANS ? SADDLE : 0];
			f.of(PLATE2).bar([a - 0.1, SEAT, 0], [b + 0.1, SEAT, 0], SIDE, BENCH + 0.08, 0.036);
			for (const t of [-WALL, WALL]) {
				f.of(PLATE).bar(
					[a * 0.92, SEAT - 0.36, t],
					[b * 0.92, SEAT - 0.36, t],
					[0, 1, 0],
					0.66,
					0.02
				);
				f.bar([0, -0.9, t * 1.05], [0, SEAT, t * 1.05], [1, 0, 0], 0.3, 0.02);
			}
		}
	f.place = null;
}

/** One arch in its own metres, from bearing to bearing: all twelve are alike. */
export function arch(f: Form, fine: boolean): void {
	chord(f, upper, 1, fine);
	chord(f, lower, -1, fine);
	lattice(f, fine);
	hung(f, fine);
}

/** The two bearings of every arch, at the height of the pavement: between them it is measured from
 * a straight line. */
const bearings = (): [V3, V3][] =>
	Array.from({ length: SPANS * 2 }, (_, i) => {
		const [from, side] = [Math.floor(i / 2) * SPAN, i % 2 ? 1 : -1];
		const end = (s: number): V3 => {
			const [x, z] = at(s, side * ARCH);
			return [x, level(s), z];
		};
		return [end(from), end(from + SPAN)];
	});

/** How each of them stands in the city, the two of a span one after the other. */
export const archesAt = (): Matrix4[] => bearings().map(([a, b]) => between(a, b, SPAN));

/** All twelve arches and what lies between them, as they stand in the city. */
export function arches(f: Form, fine: boolean): void {
	for (const m of archesAt()) {
		f.place = (p) => new Vector3(...p).applyMatrix4(m).toArray();
		arch(f, fine);
	}
	saddles(f);
}
