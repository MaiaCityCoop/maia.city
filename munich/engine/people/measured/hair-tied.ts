// Hair that is tied at the back: a tail that hangs from its band, or a knot (hair.ts calls both).
// Each is one closed body like the ground on the head; its strands are the paint's. Near by some
// cards lie on it, so that its outline breaks up into hairs.
import type { Fine } from '../models/paint';
import { MARKS } from '../models/paint';
import { cross, type Shape, type V3 } from '../models/shape';
import { chance } from '../random';
import { COIL, KNOTS, SHEETS, SKIN_OF } from './hair-comb';
import type { Cut } from './hair-cuts';
import type { Lock } from './hair-locks';
import type { Skull } from './hair-scalp';
import { columnMark, gradeNumber } from './hair-sheet';
import { hangs, mix, plus, soft, STRAND, strip, TIED, told, unit } from './hair-strip';

/** 1 where the band is, a finger behind the head. */
const BAND = (v: number) => Math.exp(-(((v - 0.09) / 0.03) ** 2));

type Ring = { middle: V3; way: V3; wide: number };

/** The way a tail takes from its band, clear of neck and back. */
function hanging(cut: Cut, skull: Skull, steps: number): Ring[] {
	const { y, z, tail: long } = cut.tie!;
	let p: V3 = [0, y, z - 0.02];
	let way: V3 = unit([0, 0.2, 1]);
	const out: Ring[] = [];
	for (let k = 0; k <= steps * 4; k++) {
		const v = k / (steps * 4);
		// Held together by the band, then full, and thin again where it ends.
		const wide =
			(0.0125 + 0.0095 * soft(0.06, 0.3, v) - 0.003 * BAND(v)) * mix(1, 0.45, soft(0.5, 1, v));
		if (k % 4 === 0) out.push({ middle: p, way, wide });
		way = unit(plus(way, [0, -1, 0.03], 0.26));
		p = plus(p, way, long! / (steps * 4));
		const at = skull.outside(p, false);
		if (v > 0.1 && at.d < wide + 0.004) p = plus(p, at.n, wide + 0.004 - at.d);
	}
	return out;
}

/** The skin of a tail at a turn round it: never quite round, or it would be a pipe. */
function onTail({ middle, way, wide }: Ring, k: number, a: number, more = 0) {
	const side = unit(cross([0, 0.2, 1], way));
	const up = cross(way, side);
	const out = unit(plus(plus([0, 0, 0], side, Math.sin(a)), up, Math.cos(a) * 0.8));
	const sways = 1 + 0.14 * Math.sin(a * 2 + k * 0.9) + 0.1 * Math.sin(a * 3 - k * 1.7);
	return { p: plus(middle, out, wide * sways + more), n: out, way };
}

export function tail(s: Shape, cut: Cut, skull: Skull, fine: Fine): void {
	const grade = gradeNumber(fine);
	const { columns: many } = SHEETS.tail[grade]!;
	const steps = [10, 6, 4][grade]!;
	const rings = hanging(cut, skull, steps);
	for (let i = 0; i < many; i++) {
		const mark = columnMark('tail', grade, i);
		for (let k = 0; k < steps; k++) {
			const corner = (side: number, row: number) => {
				// The seam lies towards the neck, where nobody sees it.
				const { p, n, way } = onTail(rings[row]!, row, ((i + side) / many) * Math.PI * 2 + Math.PI);
				// The band is dark, and hair wound about it. All of it hangs in the shade of the head.
				const shade = 0.86 - 0.6 * BAND(row / steps);
				const own = { p, n, paint: s.paint, hold: hangs(p), mark, shade };
				return { ...own, told: told(way, n, side, Math.min((steps - row) * 0.6, 1)) };
			};
			const [a, b, c, d] = [corner(0, k), corner(1, k), corner(1, k + 1), corner(0, k + 1)];
			s.corners.push(a, c, b, a, d, c);
		}
	}
	if (fine) ends(s, rings, fine === 'closest');
}

/** Cards lie on a tail near by, and it ends in points of its own length. */
function ends(s: Shape, rings: readonly Ring[], near: boolean): void {
	const many = near ? 34 : 6;
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 700, salt) * 2 - 1;
		const a = i * 2.399963;
		const over = near && i % 3 > 0;
		const from = over ? 2 + (i % 4) : rings.length - 4;
		const part = rings.slice(from, over ? from + 5 : undefined);
		const steps = part.map((ring, k) => {
			const { p, n, way } = onTail(ring, from + k, a, over ? 0.0012 + 0.0008 * r(1) : -0.0015);
			return { p: over ? p : plus(p, way, k * (0.006 + 0.006 * r(2))), n };
		});
		const lock: Lock = over ? (i % 2 ? 'loose' : 'longB') : 'looseB';
		const wide = (near ? 0.013 : 0.02) * (1 + 0.3 * r(3));
		const root = { way: [0, 0, 1] as V3, id: TIED + (i % 9), depth: 1, wide, inside: 1, lock };
		strip(s, steps, root, 0.4 * r(4), () => 0.97);
	}
}

/** The skin of a knot: hair wound up round after round, each of which swells and sinks. */
function onKnot(middle: V3, size: number, much: number, round: number, off: number): V3 {
	const coil = off / COIL - round / (Math.PI * 2);
	const dent = 1 - 0.13 * Math.exp(-((off / 0.4) ** 2));
	const sinks = much * Math.cos(coil * Math.PI * 2) * soft(0.1, 0.5, off) * soft(Math.PI, 2.7, off);
	const far = size * dent * (1 - sinks);
	const flat = Math.sin(off);
	return [
		middle[0] + Math.sin(round) * flat * far * 1.04,
		middle[1] + Math.cos(round) * flat * far,
		middle[2] + Math.cos(off) * far * 0.86
	];
}

/** Or it is wound up into a knot, with some ends that stand out. */
export function knot(s: Shape, cut: Cut, fine: Fine): void {
	const which = cut.tie!.y > 1.69 ? 0 : 1;
	const { y, z, size } = KNOTS[which]!;
	const middle: V3 = [0, y, z];
	const grade = gradeNumber(fine);
	const [sides, rows] = [
		[26, 14],
		[12, 7],
		[6, 4]
	][grade] as [number, number];
	const mark =
		(STRAND.own + STRAND.under + STRAND.width * SKIN_OF.knot + STRAND.id * which) / MARKS;
	// From afar few corners cannot hold its rounds.
	const on = (round: number, off: number) =>
		onKnot(middle, size, [0.075, 0.03, 0][grade]!, round, off);
	const grid = Array.from({ length: sides }, (_, i) =>
		Array.from({ length: rows + 1 }, (_, k) => {
			const [round, off] = [(i / sides) * Math.PI * 2, (k / rows) * Math.PI];
			const p = on(round, off);
			const near = Math.max(off, 0.06);
			const over = plus(on(round + 0.12, near), on(round - 0.12, near), -1);
			const ball = unit(plus(p, middle, -1));
			const flat = unit(cross(over, plus(on(round, off + 0.07), on(round, off - 0.07), -1)));
			const same = flat[0] * ball[0] + flat[1] * ball[1] + flat[2] * ball[2];
			const n = k === 0 || k === rows ? ball : unit(plus(ball, flat, same < 0 ? -3 : 3));
			const own = { p, n, paint: s.paint, hold: hangs(p), mark, shade: 1 };
			return { ...own, told: told([1, 0, 0], n, 0, 1) };
		})
	);
	for (let i = 0; i < sides; i++)
		for (let k = 0; k < rows; k++) {
			const [a, b] = [grid[i]!, grid[(i + 1) % sides]!];
			if (k > 0) s.corners.push(a[k]!, b[k]!, b[k + 1]!);
			if (k < rows - 1) s.corners.push(a[k]!, b[k + 1]!, a[k + 1]!);
		}
	if (fine === 'closest') wisps(s, middle, size);
}

/** Short ends that slip out of a knot. */
function wisps(s: Shape, middle: V3, size: number): void {
	for (let i = 0; i < 16; i++) {
		const r = (salt: number) => chance(i + 900, salt) * 2 - 1;
		const round = i * 2.399963;
		const off = 1.2 + 0.7 * r(1);
		const steps = Array.from({ length: 4 }, (_, k) => {
			const v = k / 3;
			const a = round + v * (0.5 + 0.25 * r(2));
			const n = unit([Math.sin(a) * Math.sin(off), Math.cos(a) * Math.sin(off), Math.cos(off)]);
			return { p: plus(middle, n, size * (0.95 + (0.1 + 0.12 * (r(3) + 1)) * v * v)), n };
		});
		const wide = 0.011 + 0.004 * r(4);
		const root = { way: [0, 0, 1] as V3, id: TIED + 10 + i, depth: 1, wide, inside: 1 };
		strip(s, steps, { ...root, lock: 'looseB' }, 0.4 * r(5), () => 1);
	}
}
