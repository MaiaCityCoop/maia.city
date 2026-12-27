// Polygon arithmetic in whole millimetres (Clipper), and triangles from the result (earcut).
/// <reference path="./clipper-lib.d.ts" />
import ClipperLib from 'clipper-lib';
import earcut from 'earcut';
import type { Box, Pt } from '../city/geo';

export const MM = 1000;
export type Path = { X: number; Y: number }[];
export type Paths = Path[];
export type Tri = { xz: number[]; index: number[] };

const { ClipType, PolyType, PolyFillType, JoinType, EndType } = ClipperLib;
type Op = 'union' | 'minus' | 'and';
const OPS = {
	union: ClipType.ctUnion,
	minus: ClipType.ctDifference,
	and: ClipType.ctIntersection
};

export const toPath = (ring: readonly Pt[]): Path => {
	const path = ring.map(([x, z]) => ({ X: Math.round(x * MM), Y: Math.round(z * MM) }));
	const a = path[0];
	const b = path.at(-1);
	if (path.length > 1 && a && b && a.X === b.X && a.Y === b.Y) path.pop();
	return path;
};
export const toRing = (path: Path): Pt[] => path.map((p) => [p.X / MM, p.Y / MM]);
export const area = (path: Path) => ClipperLib.Clipper.Area(path) / (MM * MM);
export const boxPath = (b: Box): Path =>
	toPath([
		[b.minX, b.minZ],
		[b.maxX, b.minZ],
		[b.maxX, b.maxZ],
		[b.minX, b.maxZ]
	]);

export function boundsOf(paths: Paths): Box {
	const b = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
	for (const path of paths)
		for (const p of path) {
			b.minX = Math.min(b.minX, p.X / MM);
			b.maxX = Math.max(b.maxX, p.X / MM);
			b.minZ = Math.min(b.minZ, p.Y / MM);
			b.maxZ = Math.max(b.maxZ, p.Y / MM);
		}
	return b;
}

export const overlaps = (a: Box, b: Box) =>
	a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

function run(op: Op, subject: Paths, clip: Paths, fill = PolyFillType.pftNonZero, strict = false) {
	const c = new ClipperLib.Clipper();
	c.StrictlySimple = strict;
	if (subject.length) c.AddPaths(subject, PolyType.ptSubject, true);
	if (clip.length) c.AddPaths(clip, PolyType.ptClip, true);
	const tree = new ClipperLib.PolyTree();
	c.Execute(OPS[op], tree, fill, PolyFillType.pftNonZero);
	return tree;
}

export function combine(op: Op, subject: Paths, clip: Paths = [], positive = false): Paths {
	if (!subject.length) return [];
	const tree = run(op, subject, clip, positive ? PolyFillType.pftPositive : undefined);
	return ClipperLib.Clipper.ClosedPathsFromPolyTree(tree);
}

/** Outer rings each with their own holes. */
export function solids(paths: Paths): Paths[] {
	if (!paths.length) return [];
	const out: Paths[] = [];
	const visit = (node: InstanceType<typeof ClipperLib.PolyNode>) => {
		for (const outer of node.Childs()) {
			out.push([outer.Contour(), ...outer.Childs().map((h) => h.Contour())]);
			outer.Childs().forEach(visit);
		}
	};
	// Strict: a ring that touches itself becomes two, or its triangles would overlap. Slow, so only here.
	visit(
		run('union', paths, [], undefined, true) as unknown as InstanceType<typeof ClipperLib.PolyNode>
	);
	return out;
}

/** A line widened into an area, with round corners. */
export function widen(line: readonly Pt[], width: number, tolerance = 0.12, round = true): Paths {
	const co = new ClipperLib.ClipperOffset(2, tolerance * MM);
	co.AddPath(
		line.map(([x, z]) => ({ X: Math.round(x * MM), Y: Math.round(z * MM) })),
		JoinType.jtRound,
		round ? EndType.etOpenRound : EndType.etOpenButt
	);
	const out: Paths = [];
	co.Execute(out, (width / 2) * MM);
	return out;
}

export function triangulate(paths: Paths): Tri {
	const out: Tri = { xz: [], index: [] };
	for (const [outer, ...holes] of solids(paths)) {
		const flat: number[] = [];
		const at: number[] = [];
		for (const p of outer!) flat.push(p.X / MM, p.Y / MM);
		for (const hole of holes) {
			at.push(flat.length / 2);
			for (const p of hole) flat.push(p.X / MM, p.Y / MM);
		}
		const base = out.xz.length / 2;
		for (const i of earcut(flat, at.length ? at : undefined)) out.index.push(base + i);
		for (const v of flat) out.xz.push(v);
	}
	return out;
}
