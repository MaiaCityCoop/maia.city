// Both roofs: beams that reach out over the rows, purlins and corrugated sheets on them, a gutter
// with its pipes at the low side, columns, strips of lamps, and in the main stand the gallery with
// its row of cabins.
import { at } from '../plan/edge';
import { standOf } from '../plan/places';
import { GALLERY, type Roof } from '../plan/things';
import type { Form, V3 } from './form';

const STEEL = 0x6b7873;

/** A spot of a roof: along the front, out of it, and `over` metres above the underside. */
function maker(r: Roof) {
	const { edge } = standOf(r.stand);
	const low = (d: number) =>
		r.low.front + ((r.low.back - r.low.front) * (d - r.front)) / (r.back - r.front);
	const p = (s: number, d: number, over: number): V3 => {
		const q = at(edge, s, d);
		return [q.x, low(d) + over, q.z];
	};
	return { p, low };
}

/** The painted board along the front edge, seen from below, from the pitch and from above. */
function fascia(f: Form, r: Roof): void {
	const { p } = maker(r);
	const { from: a, to: b, front: d, thick } = r;
	const [e, top, low] = [d - 0.04, thick + 0.06, thick - 0.4];
	f.of('steel', 0x74857d, 0.55, 0.7);
	f.quad(p(b, d, low), p(a, d, low), p(a, d, top), p(b, d, top));
	f.quad(p(a, e, low), p(b, e, low), p(b, e, top), p(a, e, top));
	f.quad(p(b, d, top), p(a, d, top), p(a, e, top), p(b, e, top));
}

/** Sheets above and below, the edge board in front, the gutter behind. */
function cover(f: Form, r: Roof): void {
	const { p } = maker(r);
	const { from, to, front, back, thick } = r;
	const long = to - from;
	const deep = back - front;
	const uv = (flip: boolean) =>
		(flip
			? [
					[0, 0],
					[long, 0],
					[long, deep],
					[0, deep]
				]
			: [
					[0, deep],
					[long, deep],
					[long, 0],
					[0, 0]
				]) as [number, number][];
	f.of('sheet', 0x8d9992, 0.62, 1);
	f.quad(
		p(from, front, thick),
		p(to, front, thick),
		p(to, back, thick),
		p(from, back, thick),
		uv(true)
	);
	f.of('sheet', 0xb0b7b8, 0.66, 0.25);
	f.quad(
		p(from, back, thick - 0.06),
		p(to, back, thick - 0.06),
		p(to, front, thick - 0.06),
		p(from, front, thick - 0.06),
		uv(false)
	);
	fascia(f, r);
	for (const s of [from, to]) {
		f.of('steel', 0xb9bfc1, 0.55, 0.6);
		f.both(
			p(s, front, thick - 0.36),
			p(s, back, thick - 0.36),
			p(s, back, thick + 0.06),
			p(s, front, thick + 0.06)
		);
	}
	// The gutter hangs at the lower edge; pipes take the water down at every other column.
	f.of('zinc', 0x9aa0a2, 0.5);
	const g = back + 0.09;
	f.rod(
		[p(from, g, thick - 0.08), p((from + to) / 2, g, thick - 0.1), p(to, g, thick - 0.08)],
		0.09,
		8
	);
	for (let s = from + 5; s < to; s += r.beam.every * 2) {
		const top = p(s, g, thick - 0.12);
		f.rod([top, [top[0], 0, top[2]]], 0.05, 6);
	}
}

/** A beam with two flanges whose depth runs from the tip to the column and back. */
function beam(f: Form, r: Roof, s: number): void {
	const { p } = maker(r);
	const { front, back, thick, beam: b, columns } = r;
	const strong = columns[columns.length - 1]!.d;
	const list = [front + 0.15, (front + strong) / 2, strong, back - 0.2];
	const deep = (d: number) =>
		d < strong
			? b.tip + ((b.deep - b.tip) * (d - front)) / (strong - front)
			: b.deep * (1 - (0.35 * (d - strong)) / (back - strong));
	f.of('steel', STEEL, 0.5, 1);
	const top = thick - 0.28;
	for (let i = 1; i < list.length; i++) {
		const [d, e] = [list[i - 1]!, list[i]!];
		const [h, k] = [deep(d), deep(e)];
		for (const side of [-1, 1]) {
			const t = s + side * 0.012;
			const quad = [p(t, d, top - h), p(t, e, top - k), p(t, e, top), p(t, d, top)] as const;
			if (side > 0) f.quad(quad[0], quad[1], quad[2], quad[3]);
			else f.quad(quad[1], quad[0], quad[3], quad[2]);
		}
		for (const [a, c] of [
			[p(s, d, top - h), p(s, e, top - k)],
			[p(s, d, top), p(s, e, top)]
		] as const)
			f.bar(a, c, [1, 0, 0], 0.22, 0.02, false);
	}
}

/** Beams, purlins, columns and lamps of one roof. */
export function* roof(f: Form, r: Roof): Generator<unknown> {
	const { p } = maker(r);
	const { from, to, front, back, thick } = r;
	cover(f, r);
	yield;
	const first = r.stand === 'long' ? 4.5 : 0.35;
	for (let s = first; s < to; s += r.beam.every) beam(f, r, Math.min(s, to - 0.4));
	yield;
	f.of('steel', 0x7d8a84, 0.55, 0.8);
	const rows = Math.round((back - front) / 1.75);
	for (let i = 0; i <= rows; i++) {
		const d = front + 0.2 + ((back - front - 0.4) * i) / rows;
		f.bar(
			p(from + 0.1, d, thick - 0.17),
			p(to - 0.1, d, thick - 0.17),
			[0, 1, 0],
			0.2,
			0.07,
			false
		);
	}
	for (const { d, every, size } of r.columns)
		for (let s = first; s < to; s += every) {
			const u = Math.min(s, to - 0.4);
			const top = p(u, d, thick - 0.4);
			f.of('steel', STEEL, 0.5, 1);
			f.bar([top[0], 0, top[2]], top, [1, 0, 0], size, 0.02, false);
			for (const side of [-1, 1])
				f.bar(
					[top[0] + (side * size) / 2, 0, top[2]],
					[top[0] + (side * size) / 2, top[1], top[2]],
					[0, 0, 1],
					size * 0.8,
					0.025,
					false
				);
		}
	yield;
	// Tubes of light along the middle purlins, one in a while dead.
	for (const share of [0.3, 0.72])
		for (let s = from + 3; s < to - 3; s += 4.5) {
			const d = front + (back - front) * share;
			f.of('paint', 0xd9dcda, 0.5);
			f.bar(p(s, d, thick - 0.32), p(s + 1.5, d, thick - 0.32), [0, 0, 1], 0.14, 0.05);
			f.of('lamp', Math.sin(s * 91.7) > 0.86 ? 0x20201f : 0xf2f4ea, 0.4);
			f.bar(p(s + 0.05, d, thick - 0.365), p(s + 1.45, d, thick - 0.365), [0, 0, 1], 0.09, 0.03);
		}
}

/** Sixteen cabins over the last rows of the main stand, their fronts all glass. */
export function gallery(f: Form): void {
	const { edge } = standOf('main');
	const { cabins, d, deep, y, high, from, to } = GALLERY;
	const wide = (to - from) / cabins;
	const p = (s: number, e: number, h: number): V3 => {
		const q = at(edge, s, e);
		return [q.x, h, q.z];
	};
	const slab = (s: number, t: number, e: number, g: number, low: number, tall: number) => {
		const [a, b, c] = [p(s, e, low), p(t, e, low), p(s, g, low)];
		f.block(a, [b[0] - a[0], 0, b[2] - a[2]], [c[0] - a[0], 0, c[2] - a[2]], tall, '');
	};
	f.of('wall', 0x8f8c84, 0.9);
	slab(from - 0.3, to + 0.3, d - 0.5, d + deep + 0.3, y - 0.25, 0.25);
	f.of('paint', 0xb7bfc4, 0.6);
	slab(from, to, d + deep, d + deep + 0.08, y, high);
	slab(from, to, d - 0.1, d + deep, y + high, 0.12);
	for (let i = 0; i <= cabins; i++) {
		const s = from + i * wide;
		f.of('paint', 0xcfd3d2, 0.55);
		slab(Math.max(s - 0.05, from), Math.min(s + 0.05, to), d, d + deep, y, high);
		if (i === cabins) continue;
		f.of('paint', i < 2 ? 0x4e7ba6 : 0x8fb4d1, 0.55);
		slab(s + 0.05, s + wide - 0.05, d, d + 0.05, y, 0.85);
		const g = (a: number, b: number) =>
			f.both(
				p(a, d, y + 0.9),
				p(b, d, y + 0.9),
				p(b, d + 0.12, y + high - 0.06),
				p(a, d + 0.12, y + high - 0.06)
			);
		f.of('glass', 0x18242c, 0.08, 1);
		g(s + 0.07, s + wide / 2 - 0.02);
		g(s + wide / 2 + 0.02, s + wide - 0.07);
		f.of('paint', 0xe5e6e2, 0.5);
		slab(s + wide / 2 - 0.02, s + wide / 2 + 0.02, d - 0.01, d + 0.03, y + 0.85, high - 0.9);
	}
	// Posts carry it down to the last rows.
	f.of('steel', STEEL, 0.5, 1);
	for (let s = from; s <= to + 0.1; s += 5) {
		const a = p(s, d - 0.2, 5.8);
		f.bar(a, [a[0], y - 0.2, a[2]], [1, 0, 0], 0.16, 0.16, false);
	}
}
