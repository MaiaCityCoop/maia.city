// Hair that is tied at the back: a tail that hangs from its band, or a knot (hair.ts calls both).
import type { Fine } from '../models/paint';
import { MARKS } from '../models/paint';
import { cross, type Shape, unit, type V3 } from '../models/shape';
import { chance } from '../random';
import type { Cut } from './hair-cuts';
import { hangs, plus, soft, STRAND, strip, told } from './hair-grow';
import type { Skull } from './hair-scalp';

/** Of the under layer: ahead or aside, back, tied; what hangs is a curtain. */
export const FLOWS = { ahead: 0, aside: 0, parted: 2, back: 2, tied: 3 } as const;

/** The way out to a place round the head and so far up. */
export const toward = (round: number, up: number): V3 => [
	Math.sin(round) * Math.cos(up),
	Math.sin(up),
	-Math.cos(round) * Math.cos(up)
];

/** Hair that is tied hangs from its band as a tail. */
export function tail(s: Shape, cut: Cut, skull: Skull, fine: Fine): void {
	const { y, z, tail: long } = cut.tie!;
	band(s, y, z + 0.012, fine);
	const [many, steps] = fine === 'closest' ? [56, 9] : fine ? [14, 6] : [6, 4];
	// Few broad strips keep closer together, or the tail would come apart from afar.
	const spread = fine === 'closest' ? 1 : fine ? 0.6 : 0.35;
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 700, salt) * 2 - 1;
		const a = i * 2.399963;
		const far = Math.sqrt((i + 0.5) / many) * spread;
		let p: V3 = [Math.sin(a) * 0.012 * far, y + Math.cos(a) * 0.01 * far, z - 0.004];
		let way: V3 = unit([Math.sin(a) * far * 1.2, 0.1 + 0.6 * Math.cos(a) * far, 0.8]);
		const own = long! * (0.86 + 0.12 * r(1));
		const out = [{ p, n: unit([p[0], 0.3, 0.6]) as V3 }];
		for (let k = 1; k <= steps * 4; k++) {
			way = unit(plus(way, [-p[0] * 4, -1, 0.02 * r(2)], 0.3));
			p = plus(p, way, own / (steps * 4));
			const at = skull.outside(p, false);
			const want = 0.004 + 0.011 * (1 + Math.cos(a) * far);
			if (at.d < want) p = plus(p, at.n, want - at.d);
			if (k % 4 === 0)
				out.push({ p, n: unit([Math.sin(a) * far + 0.02 * r(3), 0.1, 0.35 + Math.cos(a) * 0.6]) });
		}
		const wide = (fine === 'closest' ? 0.014 : fine ? 0.026 : 0.04) * (1 + 0.3 * r(4));
		strip(
			s,
			out,
			{ way: [0, 0, 1], id: 400 + (i % 9), depth: far, wide, inside: 1 },
			0.6 * r(5),
			(v) => (0.55 + 0.45 * far) * (0.7 + 0.3 * soft(0, 0.2, v))
		);
	}
}

/** What one sees between the strands of a knot: more hair, and darker. */
function core(s: Shape, middle: V3, size: number, fine: Fine): void {
	const [sides, rows] = fine === 'closest' ? [10, 6] : fine ? [7, 4] : [5, 3];
	const mark = (STRAND.own + STRAND.under + STRAND.width * FLOWS.tied + STRAND.id) / MARKS;
	const corner = (i: number, k: number) => {
		const up = Math.PI * (k / rows - 0.5);
		const n =
			k === 0 || k === rows ? ([0, k ? 1 : -1, 0] as V3) : toward((i / sides) * Math.PI * 2, up);
		const p = plus(middle, n, size);
		return {
			p,
			n,
			paint: s.paint,
			hold: hangs(p),
			mark,
			shade: 0.45,
			told: told([1, 0, 0], n, 0, 1)
		};
	};
	for (let i = 0; i < sides; i++)
		for (let k = 0; k < rows; k++) {
			const [a, b, c, d] = [corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1)];
			if (k > 0) s.corners.push(a, b, c);
			if (k < rows - 1) s.corners.push(a, c, d);
		}
}

/** The band round a tail: hair wound about it, or what looks like it. */
function band(s: Shape, y: number, z: number, fine: Fine): void {
	if (!fine) return;
	const steps = fine === 'closest' ? 10 : 6;
	const out = Array.from({ length: steps + 1 }, (_, k) => {
		const a = (k / steps) * Math.PI * 2.1;
		const n = unit([Math.sin(a), Math.cos(a), 0.1]);
		return { p: plus([0, y, z], n, 0.016), n };
	});
	const root = { way: [0, 0, 1] as V3, id: 409, depth: 0.5, wide: 0.013, inside: 1 };
	strip(s, out, root, 0, () => 0.3);
}

/** Or it is wound into a knot, with some ends that stand out. */
export function knot(s: Shape, cut: Cut, fine: Fine): void {
	const { y, z, knot: size } = cut.tie!;
	const middle: V3 = [0, y + size! * 0.25, z + size! * 0.55];
	core(s, middle, size! * 0.72, fine);
	const [many, steps] = fine === 'closest' ? [56, 8] : fine ? [16, 5] : [7, 3];
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 900, salt) * 2 - 1;
		const axis = unit([0.35 * r(1), 0.5 * r(2) + 0.2, 1]);
		const from = unit(cross(axis, [r(3), r(4), 0.2]));
		const other = cross(axis, from);
		const depth = i / many;
		const off = 0.95 * r(5);
		const out = Array.from({ length: steps + 1 }, (_, k) => {
			const a = (k / steps) * 2.6;
			const ring = Math.sqrt(Math.max(1 - off * off, 0));
			const way = unit(
				plus(
					plus(
						[
							from[0] * Math.cos(a) * ring,
							from[1] * Math.cos(a) * ring,
							from[2] * Math.cos(a) * ring
						],
						other,
						Math.sin(a) * ring
					),
					axis,
					off
				)
			);
			const far = size! * (0.72 + 0.3 * depth + 0.06 * Math.sin(a * 2 + i));
			return { p: plus(middle, way, far), n: way };
		});
		const wide = (fine === 'closest' ? 0.016 : fine ? 0.026 : 0.034) * (1 + 0.25 * r(6));
		strip(
			s,
			out,
			{ way: [0, 0, 1], id: 410 + (i % 60), depth, wide, inside: 1 },
			0.3 * r(7),
			() => 0.45 + 0.55 * depth
		);
	}
}
