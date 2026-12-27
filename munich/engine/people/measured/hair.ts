// Hair on the measured head: a closed under layer that follows the scalp, tufts laid over it in
// several depths, and what is tied at the back. A cut is made once and fits every head, because
// under the hair all of them are the same skull (hair-scalp.ts).
import type { Fine } from '../models/paint';
import { MARKS, PAINT } from '../models/paint';
import { Shape, unit, type V3 } from '../models/shape';
import { chance } from '../random';
import type { PeopleFile } from './file';
import { type Cut, CUTS } from './hair-cuts';
import {
	combed,
	curlMark,
	hangs,
	IDS,
	height,
	layered,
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
import { FLOWS, knot, tail, toward } from './hair-tied';

/** Metres of way on the scalp that the whole of its field stands for. */
const FIELD = 0.12;
/** What hangs is a curtain. */
const CURTAIN = 1;

type Grade = {
	most: number;
	steps: number;
	sides: number;
	rows: number;
	/** 0 to 1: how far the closed layer takes over the shape from the tufts on it. */
	fills: number;
};
/** What a cut may cost in triangles, nearer than 3 m, to 10 m and to 25 m, and how it is spent. */
const gradeFor = (cut: Cut, fine: Fine): Grade => {
	if (fine === 'closest') return { most: 3500, steps: cut.steps, sides: 40, rows: 7, fills: 0 };
	const least = fine && !cut.rings ? 3 : 2;
	const steps = Math.max(Math.round(cut.steps * (fine ? 0.6 : 0.4)), least);
	return fine
		? { most: 660, steps, sides: 18, rows: 5, fills: 0.55 }
		: { most: 130, steps, sides: 10, rows: 3, fills: 0.85 };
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
		const depth = at < 0.42 ? 0.5 + 0.22 * chance(i, 15) : 0.72 + 0.17 * chance(i, 15);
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
	const many = Math.round(cut.tufts * (cut.to ? 0.5 : 0.2) + 8);
	for (let i = 0; i < many; i++) {
		const r = (salt: number) => chance(i + 1200, salt);
		let round = ((i + r(1)) / many - 0.5) * 2.7;
		let up = 1.2;
		const wanted = 0.5 + (0.003 + 0.016 * r(2)) / FIELD;
		if (cut.to && i % 2) {
			// At the temples that line runs down, so there they are strewn by their height.
			up = mix(0.02, cut.fringe ? 0.4 : 0.72, r(5));
			const side = i % 4 > 1 ? 1 : -1;
			round = 0.3 * side;
			while (Math.abs(round) < 1.6 && skull.field(toward(round, up)) < wanted)
				round += 0.012 * side;
		} else while (up > -0.2 && skull.field(toward(round, up)) > wanted) up -= 0.012;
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
	const many = cut.to ? 56 : 32;
	const down = cut.to ? 18 : 0;
	return Array.from({ length: many + down }, (_, i) => {
		const r = (salt: number) => chance(i + 1500, salt);
		const x = cut.part! + (i % 2 ? 1 : -1) * (0.0012 + 0.003 * r(1) + (i % 6 > 3 ? 0.008 : 0));
		const z = mix(-0.074, 0.086, (i + r(2)) / many);
		// Below the crown, where both halves part at the back, it goes on down the middle.
		const way =
			i < many
				? unit([x, 0.1 - 1.6 * z * z, z - HEART[2]])
				: toward(Math.PI + 0.75 * (r(1) - 0.5), mix(0.95, 0.35, r(2)));
		return {
			way,
			id: (i * 11 + 5) % IDS,
			depth: (cut.to ? 0.35 : 0.55) + 0.35 * r(3),
			inside: 0.03,
			starts: i >= many ? 0 : 0.05,
			wide: cut.wide * ((cut.to ? 0.36 : 0.5) + 0.26 * r(4))
		};
	});
}

/** A fringe is a row of its own, side by side from temple to temple. */
function fringeRoots(cut: Cut): Root[] {
	if (!cut.fringe || !cut.to) return [];
	return Array.from({ length: 34 }, (_, i) => {
		const r = (salt: number) => chance(i + 1900, salt);
		return {
			way: toward((((i * 13) % 34) / 33 - 0.5) * 1.7 + 0.05 * (r(1) - 0.5), mix(0.78, 1.02, r(2))),
			id: (i * 17 + 9) % IDS,
			depth: 0.5 + 0.4 * r(3),
			inside: 0.03,
			wide: cut.wide * (0.7 + 0.35 * r(4))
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

/**
 * Flat faces cut into a round skull between their corners. Each corner is lifted by what the faces
 * it belongs to sink in, so that the outline stays the same in every grade.
 */
function lifted(grid: { p: V3; n: V3 }[][], skull: Skull): void {
	const [sides, rows] = [grid.length, grid[0]!.length - 1];
	const sinks = (three: readonly { p: V3 }[]): number => {
		const from = [0, 1, 2].map((k) => three.reduce((sum, c) => sum + c.p[k]! / 3, -HEART[k]!));
		const way = unit(from as unknown as V3);
		if (skull.field(way) < 0.53) return 0;
		const skin = Math.hypot(...skull.over(way).map((v, k) => v - HEART[k]!));
		return Math.max(skin + 0.001 - Math.hypot(...from), 0);
	};
	for (let pass = 0; pass < 2; pass++) {
		const up = grid.map((column) => column.map(() => 0));
		for (let i = 0; i < sides; i++)
			for (let k = 0; k < rows; k++) {
				const j = (i + 1) % sides;
				for (const three of [
					[i, k, j, k, j, k + 1],
					[i, k, j, k + 1, i, k + 1]
				]) {
					const at = [0, 2, 4].map((o) => [three[o]!, three[o + 1]!] as const);
					const much = sinks(at.map(([a, b]) => grid[a]![b]!));
					for (const [a, b] of at) up[a]![b] = Math.max(up[a]![b]!, much);
				}
			}
		const top = Math.max(...up.map((column) => column[rows]!));
		for (const [i, column] of grid.entries())
			for (const [k, c] of column.entries()) c.p = plus(c.p, c.n, k === rows ? top : up[i]![k]!);
	}
}

/** The under layer: closed, darker, from the line where hair begins up to the crown. */
function under(s: Shape, cut: Cut, skull: Skull, { sides, rows, fills }: Grade): void {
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
					: soft(
							cut.to ? 0.01 : 0,
							cut.to ? 0.075 : 0.035,
							Math.hypot(on[0] - cut.part, Math.max(on[2] - 0.06, 0)) + (1 - soft(0.2, 0.7, n[1]))
						);
			const much = mix(cut.to ? 0.55 : cut.rings ? 0.7 : 0.28, 0.95, fills) * layered(cut, on);
			const high = much * height(cut, on, n) * part;
			// Few flat faces cut into a round skull: their corners stand out by as much.
			const cuts = 0.09 * (2 - Math.cos(Math.PI / sides) - Math.cos(Math.PI / 4 / rows));
			const p = plus(
				on,
				n,
				mix(0.0003, 0.0012, part) + (high + (fills ? cuts : 0)) * soft(0.004, 0.045, inside)
			);
			const out = unit(plus(n, way, 0.6));
			const comb = combed(cut, on, n, Math.sign(on[0] - (cut.part ?? 0)) || 1);
			return {
				...{ p, n: out, paint: s.paint, hold: hangs(p), mark },
				...{
					shade: mix(
						0.95,
						mix(cut.to ? 0.68 : cut.rings ? 0.55 : 0.8, 1, Math.min(fills * 1.5, 1)),
						soft(0.004, 0.03, inside)
					)
				},
				told: told(comb, out, 0, Math.min(inside / 0.03, 1))
			};
		});
	});
	if (fills) lifted(grid, skull);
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
	{ sides, rows, fills }: Grade,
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
		const root = {
			way: toward(round, up),
			id: 0,
			depth: mix(0.5, 0.85, fills),
			wide: 0,
			inside: 0.02
		};
		const edge = Math.min(t, 1 - t) * many * mix(0.55, 1.3, fills);
		return path(plain, skull, root, steps).map(({ p, n }, k) => {
			const out = unit(plus(n, unit([p[0], 0, p[2]]), 0.5));
			const full = Math.min(edge, (1 - k / steps) * steps * 0.5, 1);
			return { p, n: out, full, paint: s.paint, hold: hangs(p), shade: mix(0.62, 0.92, fills) };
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
	const fringe = [...fringeRoots(cut), ...burnRoots(cut)];
	const lines = [...edgeRoots(cut, skull), ...partRoots(cut)];
	// From afar one does not see where single tufts begin.
	const seen = lines.filter((_, i) => !grade.fills || (i % 4 === 0 && !cut.rings));
	const all = [...roots(cut, skull), ...seen, ...fringe].map((root) => ({
		...root,
		// Curls stay sunk in it, or each would be a ring of its own.
		depth: cut.rings
			? root.depth * (1 - 0.6 * grade.fills)
			: mix(root.depth, 0.95, grade.fills * 0.6)
	}));
	const left = Math.floor((grade.most - s.corners.length / 3) / (grade.steps * 2));
	const kept = Math.min(left / all.length, 1);
	const wider = Math.min(kept ** -0.5, 2.6) * (fine === 'closest' ? 1 : 0.95);
	for (const [k, root] of all.entries()) {
		if (Math.floor((k + 1) * kept) === Math.floor(k * kept)) continue;
		const twist = (chance(root.id, 17) - 0.5) * (cut.to ? 0.6 : 0.7);
		if (cut.rings) {
			curl(s, cut, skull, root, Math.min(wider, 1.7), k);
			continue;
		}
		const steps = path(cut, skull, root, grade.steps);
		// Few broad tufts on the closed layer would be spots, so from afar they are as light as it is.
		const far = Math.min(grade.fills * 1.5, 1);
		const light = mix(mix(0.66, 1, soft(0.45, 0.95, root.depth)), 0.7, far);
		// Short hair lies in fine tufts: a broad one would be a scale.
		const most = 0.0035 + lengthOf(steps) * 0.28;
		const wide = Math.min(root.wide, most) * wider;
		const starts = root.starts ?? (cut.to ? 0.1 * soft(0.004, 0.02, root.inside) : 0);
		strip(
			s,
			steps,
			{ ...root, wide, starts },
			twist,
			(v) => light * mix(mix(0.72, 1, far), 1, soft(0, 0.25, v))
		);
	}
	return s;
}
