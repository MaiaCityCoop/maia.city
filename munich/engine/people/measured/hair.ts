// Hair on the measured head: a closed under layer that follows the scalp, tufts laid over it in
// several depths, and what is tied at the back. A cut is made once and fits every head, because
// under the hair all of them are the same skull (hair-scalp.ts).
import type { Fine } from '../models/paint';
import { MARKS, PAINT } from '../models/paint';
import { cross, Shape, unit, type V3 } from '../models/shape';
import { chance } from '../random';
import type { PeopleFile } from './file';
import { type Cut, CUTS } from './hair-cuts';
import {
	combed,
	curlMark,
	hangs,
	IDS,
	height,
	mix,
	path,
	plus,
	ring,
	type Root,
	soft,
	type Step,
	STRAND,
	strip,
	told
} from './hair-grow';
import { HEART, type Skull, skullOf } from './hair-scalp';

/** Metres of way on the scalp that the whole of its field stands for. */
const FIELD = 0.12;
/** Of the under layer: ahead or aside, back, tied; what hangs is a curtain. */
const FLOWS = { ahead: 0, aside: 0, parted: 2, back: 2, tied: 3 } as const;
const CURTAIN = 1;

const toward = (round: number, up: number): V3 => [
	Math.sin(round) * Math.cos(up),
	Math.sin(up),
	-Math.cos(round) * Math.cos(up)
];

type Grade = { most: number; steps: number; sides: number; rows: number };
/** What a cut may cost in triangles, nearer than 3 m, to 10 m and to 25 m, and how it is spent. */
const gradeFor = (cut: Cut, fine: Fine): Grade => {
	if (fine === 'closest') return { most: 4900, steps: cut.steps, sides: 40, rows: 7 };
	const least = fine && !cut.rings ? 3 : 2;
	const steps = Math.max(Math.round(cut.steps * (fine ? 0.6 : 0.4)), least);
	return fine ? { most: 980, steps, sides: 18, rows: 5 } : { most: 196, steps, sides: 10, rows: 3 };
};

/** Where tufts grow: evenly strewn over the scalp, each with a depth and a breadth of its own. */
function roots(cut: Cut, skull: Skull): Root[] {
	const out: Root[] = [];
	const all = Math.round(cut.tufts / 0.43);
	for (let i = 0; i < all; i++) {
		const y = 1 - ((i + 0.5) / all) * 2;
		const flat = Math.sqrt(1 - y * y);
		const a = i * 2.399963;
		const r = (salt: number) => chance(i + 1, salt) - 0.5;
		const way = unit([
			Math.sin(a) * flat + r(11) * 0.09,
			y + r(12) * 0.09,
			Math.cos(a) * flat + r(13) * 0.09
		]);
		const inside = (skull.field(way) - 0.5) * FIELD;
		if (inside < 0.003) continue;
		const at = chance(i + 1, 14);
		const depth = at < 0.42 ? 0.5 + 0.22 * chance(i, 15) : 0.72 + 0.24 * chance(i, 15);
		// The outermost are few and thin, those at the edge short and fine.
		const own = (1.6 - 0.9 * depth) * (0.75 + 0.5 * chance(i + 1, 16));
		out.push({
			way,
			id: i % IDS,
			depth,
			inside,
			wide: cut.wide * own * mix(0.55, 1, soft(0, 0.03, inside))
		});
	}
	return out;
}

/** Along the forehead and the temples hair grows close, in fine tufts. */
function edgeRoots(cut: Cut, skull: Skull): Root[] {
	const out: Root[] = [];
	const many = Math.round(cut.tufts * 0.2 + 8);
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 1200, salt);
		const round = ((i + r(1)) / many - 0.5) * 2.7;
		let up = 1.2;
		const wanted = 0.5 + (0.003 + 0.016 * r(2)) / FIELD;
		while (up > -0.2 && skull.field(toward(round, up)) > wanted) up -= 0.012;
		const inside = (skull.field(toward(round, up)) - 0.5) * FIELD;
		out.push({
			way: toward(round, up),
			id: (i * 7 + 3) % IDS,
			depth: 0.5 + 0.4 * r(3),
			inside,
			wide: cut.wide * (0.45 + 0.4 * r(4))
		});
	}
	return out;
}

/** Both sides of a parting, so that it is a line of skin and not a bare strip. */
function partRoots(cut: Cut): Root[] {
	if (cut.part === undefined) return [];
	return Array.from({ length: 24 }, (_, i) => {
		const r = (salt: number) => chance(i + 1500, salt);
		const x = cut.part! + (i % 2 ? 1 : -1) * (0.002 + 0.003 * r(1));
		const z = mix(-0.072, 0.052, (i + r(2)) / 24);
		const way = unit([x, 0.1 - 1.6 * z * z, z - HEART[2]]);
		return {
			way,
			id: (i * 11 + 5) % IDS,
			depth: 0.55 + 0.35 * r(3),
			inside: 0.03,
			wide: cut.wide * (0.55 + 0.3 * r(4))
		};
	});
}

/** Before the ears short hair goes on for two fingers, in fine tufts close to the skin. */
function burnRoots(cut: Cut): Root[] {
	if (cut.to || cut.tie) return [];
	return Array.from({ length: 28 }, (_, i) => {
		const r = (salt: number) => chance(i + 1700, salt);
		const [y, z] = [mix(1.668, 1.7, r(1)), mix(-0.034, -0.014, r(2)) + 0.004];
		const way = unit([i % 2 ? 0.07 : -0.07, y - HEART[1], z - HEART[2]]);
		return { way, id: (i * 13 + 7) % IDS, depth: 0.3, inside: 0, wide: 0.004 + 0.003 * r(3) };
	});
}

/** The under layer: closed, darker, from the line where hair begins up to the crown. */
function under(s: Shape, cut: Cut, skull: Skull, { sides, rows }: Grade): void {
	const flow = FLOWS[cut.flow];
	// 3 is curled; from 4 on it is combed from a parting, on the left, in the middle or on the right.
	const side = cut.rings ? 3 : cut.part === undefined ? 1 : Math.sign(cut.part) + 5;
	const mark = (STRAND.own + STRAND.under + STRAND.width * flow + STRAND.id * side) / MARKS;
	const grid = Array.from({ length: sides }, (_, i) => {
		const round = Math.PI * (1 - (i / sides) * 2);
		let low = 1.4;
		while (low > -1.4 && skull.field(toward(round, low)) > 0.475) low -= 0.02;
		return Array.from({ length: rows + 1 }, (_, k) => {
			const t = k / rows;
			const up = mix(low, Math.PI / 2, t < 0.3 ? t * 0.55 : mix(0.165, 1, (t - 0.3) / 0.7));
			// All meet in one point on top.
			const way: V3 = k < rows ? toward(round, up) : [0, 1, 0];
			const on = skull.over(way);
			const { n } = skull.outside(on, false);
			const inside = Math.max((skull.field(way) - 0.475) * FIELD, 0);
			const part =
				cut.part === undefined
					? 1
					: soft(0, 0.035, Math.abs(on[0] - cut.part) + (1 - soft(0.4, 0.8, n[1])));
			const high = (cut.to ? 0.46 : cut.rings ? 0.7 : 0.28) * height(cut, on, n) * part;
			const p = plus(on, n, 0.0012 + high * soft(0.004, 0.045, inside));
			const out = unit(plus(n, way, 0.6));
			const comb = combed(cut, on, n, Math.sign(on[0] - (cut.part ?? 0)) || 1);
			return {
				...{ p, n: out, paint: s.paint, hold: hangs(p), mark },
				...{ shade: mix(0.95, cut.to || cut.rings ? 0.55 : 0.8, soft(0.004, 0.03, inside)) },
				told: told(comb, out, 0, Math.min(inside / 0.03, 1))
			};
		});
	});
	for (let i = 0; i < sides; i++)
		for (let k = 0; k < rows; k++) {
			const [a, b] = [grid[i]!, grid[(i + 1) % sides]!];
			s.corners.push(a[k]!, b[k]!, b[k + 1]!);
			if (k < rows - 1) s.corners.push(a[k]!, b[k + 1]!, a[k + 1]!);
		}
}

/**
 * Under hair that hangs a closed curtain hangs as well, from temple to temple round the back, and
 * one under a fringe: nobody looks through a head of hair at the sky.
 */
function curtain(
	s: Shape,
	cut: Cut,
	skull: Skull,
	{ sides, rows }: Grade,
	isFringe: boolean
): void {
	const many = Math.round(sides * (isFringe ? 0.36 : 0.7));
	const [from, to] = isFringe ? [-0.85, 0.85] : [1.05, Math.PI * 2 - 1.05];
	const plain: Cut = { ...cut, wild: 0, curl: (cut.curl ?? 0) * 0.35 };
	const steps = isFringe ? Math.max(rows - 3, 2) : rows + 1;
	const grid = Array.from({ length: many + 1 }, (_, i) => {
		const t = i / many;
		const round = mix(from, to, t);
		let up = isFringe ? 0.86 : 0.75;
		if (!isFringe) while (up > 0 && skull.field(toward(round, up - 0.05)) > 0.62) up -= 0.05;
		const root = { way: toward(round, up), id: 0, depth: 0.4, wide: 0, inside: 0.02 };
		const edge = Math.min(t, 1 - t) * many * 0.55;
		return path(plain, skull, root, steps).map(({ p, n }, k) => {
			const out = unit(plus(n, unit([p[0], 0, p[2]]), 0.5));
			const full = Math.min(edge, (1 - k / steps) * steps * 0.5, 1);
			return { p, n: out, full, paint: s.paint, hold: hangs(p), shade: 0.62 };
		});
	});
	for (let i = 0; i < many; i++)
		for (let k = 0; k < steps; k++) {
			// Its strands are counted on from one column to the next.
			const mark = (STRAND.own + STRAND.under + STRAND.width * CURTAIN + STRAND.id * i) / MARKS;
			const corner = (side: number, row: number) => {
				const { full, ...own } = grid[i + side]![row]!;
				return { ...own, mark, told: told([0, -1, 0], own.n, side, full) };
			};
			const [a, b, c, d] = [corner(0, k), corner(1, k), corner(1, k + 1), corner(0, k + 1)];
			// Where hair parts over a shoulder, nothing is stretched across it.
			if (!isFringe && Math.hypot(c.p[0] - d.p[0], c.p[2] - d.p[2]) > 0.75 / many + 0.02) continue;
			s.corners.push(a, b, c, a, c, d);
		}
}

/** Hair that is tied hangs from its band as a tail. */
function tail(s: Shape, cut: Cut, skull: Skull, fine: Fine): void {
	const { y, z, tail: long } = cut.tie!;
	band(s, y, z + 0.012, fine);
	const [many, steps] = fine === 'closest' ? [56, 9] : fine ? [14, 6] : [6, 4];
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 700, salt) * 2 - 1;
		const a = i * 2.399963;
		const far = Math.sqrt((i + 0.5) / many);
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
			{ way: [0, 0, 1], id: 400 + (i % 10), depth: far, wide, inside: 1 },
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
	const root = { way: [0, 0, 1] as V3, id: 399, depth: 0.5, wide: 0.013, inside: 1 };
	strip(s, out, root, 0, () => 0.3);
}

/** Or it is wound into a knot, with some ends that stand out. */
function knot(s: Shape, cut: Cut, fine: Fine): void {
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

/** One curl among a thousand: more light on the outer ones. */
function curl(s: Shape, cut: Cut, skull: Skull, root: Root, wider: number, k: number): void {
	const own = { ...root, id: k, wide: cut.wide * wider * (0.75 + 0.5 * chance(k + 1, 18)) };
	const light = mix(0.5, 1, soft(0.5, 0.95, root.depth));
	strip(s, ring(cut, skull, own), own, 0, () => light, curlMark(k, own.wide));
}

const lengthOf = (steps: readonly Step[]) =>
	steps.reduce((sum, { p }, i) => {
		const q = steps[Math.max(i - 1, 0)]!.p;
		return sum + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
	}, 0);

export function measuredHairOf(file: PeopleFile, name: string, fine: Fine): Shape {
	const cut = CUTS[name] ?? CUTS.crop!;
	const skull = skullOf(file);
	const grade = gradeFor(cut, fine);
	const s = new Shape().with(PAINT.hair);
	under(s, cut, skull, grade);
	if (cut.to) curtain(s, cut, skull, grade, false);
	if (cut.to && cut.fringe) curtain(s, cut, skull, grade, true);
	if (cut.tie?.tail) tail(s, cut, skull, fine);
	if (cut.tie?.knot) knot(s, cut, fine);
	// Tufts get what is left; fewer of them are broader, so that the head stays as full.
	const all = [
		...roots(cut, skull),
		...edgeRoots(cut, skull),
		...partRoots(cut),
		...burnRoots(cut)
	];
	const left = Math.floor((grade.most - s.corners.length / 3) / (grade.steps * 2));
	const kept = Math.min(left / all.length, 1);
	const wider = Math.min(kept ** -0.5, 2.6) * (fine === 'closest' ? 1 : 0.95);
	for (const [k, root] of all.entries()) {
		if (Math.floor((k + 1) * kept) === Math.floor(k * kept)) continue;
		const twist = (chance(root.id, 17) - 0.5) * (cut.to ? 0.9 : 0.7);
		if (cut.rings) {
			curl(s, cut, skull, root, Math.min(wider, 1.7), k);
			continue;
		}
		const steps = path(cut, skull, root, grade.steps);
		const light = mix(0.66, 1, soft(0.45, 0.95, root.depth));
		// Short hair lies in fine tufts: a broad one would be a scale.
		const most = 0.0035 + lengthOf(steps) * 0.28;
		const wide = Math.min(root.wide, most) * wider;
		strip(s, steps, { ...root, wide }, twist, (v) => light * (0.72 + 0.28 * soft(0, 0.25, v)));
	}
	return s;
}
