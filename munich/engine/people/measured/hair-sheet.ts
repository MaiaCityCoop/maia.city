// Hair that hangs is one sheet from the parting to its ends: every column of it is a strand of the
// comb that runs over the head, leaves it and falls on neck and shoulders. The volume on the scalp
// goes on under it, so one never looks through at the sky, and no card begins at the parting with an
// edge of its own. A fringe is a small sheet that falls over the forehead.
import { type Fine, MARKS } from '../models/paint';
import type { Shape, V3 } from '../models/shape';
import { PART_END, ROUND, SHEET, type SheetKind, SHEETS, sheetNumber, SKIN_OF } from './hair-comb';
import type { Cut } from './hair-cuts';
import { FIELD, hangs, mix, path, plus, type Step, soft, STRAND, told, unit } from './hair-grow';
import { HEART, type Skull } from './hair-scalp';
import { lifter, type Net, sinks, toward } from './hair-volume';

export const gradeNumber = (fine: Fine) => (fine === 'closest' ? 0 : fine ? 1 : 2);

/** Where on the scalp the strand begins that lies so many turns round from the back. */
function begins(cut: Cut, skull: Skull, turn: number): V3 {
	const x = cut.part ?? 0;
	const side = Math.sign(turn) || 1;
	const off = 0.0014;
	const way = (z: number, dx: number) => unit([x + dx, 0.1 - 1.6 * z * z, z - HEART[2]]);
	const ahead = (Math.abs(turn) - 0.25) * 2 * Math.PI * ROUND;
	if (ahead <= 0) {
		const a = turn * 2 * Math.PI;
		return way(PART_END + Math.cos(a) * off, Math.sin(a) * off);
	}
	// The first of them begin just inside the line at the forehead.
	let z = PART_END - ahead;
	while (z < 0 && (skull.field(way(z, side * off)) - 0.5) * FIELD < 0.004) z += 0.002;
	return way(z, side * off);
}

type Column = readonly Step[];
/** Neighbours pull one another straight, or a sheet would show every column that went astray. */
function evened(columns: Column[]): Column[] {
	let from = columns;
	for (let pass = 0; pass < 2; pass++)
		from = from.map((own, i) => {
			const [l, r] = [from[i - 1], from[i + 1]];
			if (!l || !r) return own;
			return own.map(({ p, n }, k) => {
				const [a, b] = [l[k]!, r[k]!];
				// Where hair parts over a shoulder both sides go their own way.
				const apart = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
				const much = 0.5 * soft(0.09, 0.045, apart);
				const middle = plus(plus([0, 0, 0], a.p, 0.5), b.p, 0.5);
				const both = unit(plus(plus(n, a.n, 0.5 * much), b.n, 0.5 * much));
				return { p: [0, 1, 2].map((j) => mix(p[j]!, middle[j]!, much)) as unknown as V3, n: both };
			});
		});
	return from;
}

/** Metres its faces clear the scalp by: the volume under it needs as much for its own. */
const CLEARS = 0.0052;
/** Its flat faces cut into the round of the head: corners go up by as much, but not at the parting. */
function cleared(columns: Column[], skull: Skull): Column[] {
	let from = columns;
	for (let pass = 0; pass < 3; pass++) {
		const up = from.map((column) => column.map(() => 0));
		for (let i = 0; i < from.length - 1; i++)
			for (let k = 0; k < from[0]!.length - 1; k++)
				for (const three of [
					[i, k, i + 1, k, i + 1, k + 1],
					[i, k, i + 1, k + 1, i, k + 1]
				]) {
					const at = [0, 2, 4].map((o) => [three[o]!, three[o + 1]!] as const);
					if (from[at[2]![0]]![at[2]![1]]!.p[1] < 1.66) continue;
					const much = sinks(
						at.map(([a, b]) => from[a]![b]!),
						skull,
						CLEARS
					);
					for (const [a, b] of at) up[a]![b] = Math.max(up[a]![b]!, much);
				}
		from = from.map((column, i) =>
			column.map(({ p, n }, k) => {
				const way = unit([p[0] - HEART[0], p[1] - HEART[1], p[2] - HEART[2]]);
				return { p: plus(p, way, k ? up[i]![k]! : Math.min(up[i]![k]!, 0.001)), n };
			})
		);
	}
	return from;
}

/** The way out of a sheet at every corner, from its neighbours and not from what lies below. */
function outward(columns: readonly Column[], i: number, k: number): V3 {
	const at = (a: number, b: number) =>
		columns[Math.min(Math.max(a, 0), columns.length - 1)]![
			Math.min(Math.max(b, 0), columns[0]!.length - 1)
		]!.p;
	const [l, r, u, d] = [at(i - 1, k), at(i + 1, k), at(i, k - 1), at(i, k + 1)];
	const [a, b] = [plus(r, l, -1), plus(d, u, -1)];
	const flat = unit([
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0]
	]);
	const { n } = columns[i]![k]!;
	const same = flat[0] * n[0] + flat[1] * n[1] + flat[2] * n[2];
	return unit(plus(n, flat, (same < 0 ? -1 : 1) * 0.9));
}

/** The mark of one column: its strands are counted on from one column to the next. */
export const columnMark = (kind: SheetKind, grade: number, column: number, wavy = false): number =>
	(STRAND.own +
		STRAND.under +
		STRAND.width * SKIN_OF.sheet +
		STRAND.id * (column + SHEET.kind * sheetNumber(kind, grade) + (wavy ? SHEET.wavy : 0))) /
	MARKS;

/** What of the light and of its strands a sheet has left, `v` of its way down, `across` its columns. */
type Fades = { shade: (v: number, p: V3) => number; full: (across: number, v: number) => number };

/** Columns side by side as triangles. */
function woven(
	s: Shape,
	grid: readonly Column[],
	mark: (i: number) => number,
	{ shade, full }: Fades,
	apart = 1
): void {
	const [many, steps] = [grid.length - 1, grid[0]!.length - 1];
	for (let i = 0; i < many; i++)
		for (let k = 0; k < steps; k++) {
			const corner = (side: number, row: number) => {
				const column = grid[i + side]!;
				const { p } = column[row]!;
				const n = outward(grid, i + side, row);
				const [u, d] = [column[Math.max(row - 1, 0)]!.p, column[Math.min(row + 1, steps)]!.p];
				return {
					...{ p, n, paint: s.paint, hold: hangs(p), mark: mark(i), shade: shade(row / steps, p) },
					told: told(unit(plus(d, u, -1)), n, side, full(i + side, row / steps))
				};
			};
			const [a, b, c, d] = [corner(0, k), corner(1, k), corner(1, k + 1), corner(0, k + 1)];
			// Where it parts over a shoulder nothing is stretched across, or it would be a shawl.
			const far = Math.hypot(c.p[0] - d.p[0], c.p[1] - d.p[1], c.p[2] - d.p[2]);
			if (c.p[1] < 1.5 && far > apart) continue;
			s.corners.push(a, c, b, a, d, c);
		}
}

/** Corners along a sheet that hangs, and along a fringe. */
const STEPS = { hair: [11, 6, 3], fringe: [5, 3, 2] } as const;

/** `hat` says where each strand comes out from under a hat, if any does at that side. */
export function sheet(
	s: Shape,
	cut: Cut,
	skull: Skull,
	net: Net,
	fine: Fine,
	hat?: (turn: number) => V3 | undefined
): void {
	const from = hat ?? ((turn: number) => begins(cut, skull, turn));
	const grade = gradeNumber(fine);
	const { columns, reach } = SHEETS.hair[grade]!;
	const steps = STEPS.hair[grade]!;
	const starts = Array.from({ length: columns + 1 }, (_, i) => {
		const turn = mix(-reach, reach, i / columns);
		return { turn, i, way: from(turn) };
	}).filter(({ way }) => way);
	const [lowest, many] = [starts[0]!.i, starts.length - 1];
	const plain: Cut = { ...cut, wild: 0, fringe: undefined, curl: (cut.curl ?? 0) * 0.6 };
	const lift = lifter(cut, skull, net);
	// Under cards it lies deeper, alone it is the outermost there is.
	const depth = mix(0.62, 0.95, net.fills);
	const lies = evened(
		starts.map(({ way, turn }) =>
			path(plain, skull, { way: way!, id: 0, depth, wide: 0, inside: 0.02, turn }, steps)
		)
		// It lies on the hair of the scalp, from the parting on.
	).map((column) => column.map(({ p, n }, k) => ({ p: lift(p, k ? 0.0016 : 0.0005), n })));
	// Under a hat there is no volume, and the cloth of it to stay under.
	const grid = hat ? lies : cleared(lies, skull);
	const wavy = (cut.curl ?? 0) > 0.003;
	woven(
		s,
		grid,
		(i) => columnMark('hair', grade, lowest + i, wavy),
		{
			// Before the shoulders few columns hang side by side. Seen from the edge their ends would
			// be a dotted line, so from some metres on they end sooner.
			full: (i, v) => {
				const edge = Math.min(i, many - i);
				return Math.min(edge, ((net.fills && edge < 2 ? 0.7 : 1) - v) * steps * 0.5, 1);
			},
			shade: (v, p) =>
				// Under cards it is darker, on the crown there are none.
				mix(mix(0.85, 1, soft(1.7, 1.745, p[1])), 1, net.fills) *
				mix(1, 0.86, soft(0.35, 0.9, v) * soft(1.6, 1.5, p[1]))
		},
		0.6 / columns + 0.022
	);
}

/** Hair that falls over the forehead, side by side from temple to temple. */
export function fringe(s: Shape, cut: Cut, skull: Skull, net: Net, fine: Fine): void {
	const grade = gradeNumber(fine);
	const { columns } = SHEETS.fringe[grade]!;
	const steps = STEPS.fringe[grade]!;
	const wide = cut.to ? 0.85 : 0.95;
	const lift = lifter(cut, skull, net);
	const grid = Array.from({ length: columns + 1 }, (_, i) => {
		const root = {
			way: toward(mix(-wide, wide, i / columns), 0.98),
			...{ id: 0, depth: mix(0.6, 0.92, net.fills), wide: 0, inside: 0.02 }
		};
		return path({ ...cut, wild: 0, curl: 0 }, skull, root, steps).map(({ p, n }, k) => ({
			p: lift(p, k ? 0.0022 : -0.002),
			n
		}));
	});
	woven(s, grid, (i) => columnMark('fringe', grade, i), {
		full: (i, v) => Math.min(Math.min(i, columns - i) * (18 / columns) * 0.4, (1 - v) * 2.2, 1),
		shade: () => mix(0.88, 1, net.fills)
	});
}
