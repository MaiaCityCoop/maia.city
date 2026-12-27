// Clipper's polygon offsets, which the shared clip tools do not have: growing, shrinking, and
// closing narrow gaps and sharp inner corners the way a kerb is laid.
/// <reference path="../../../bake/clipper-lib.d.ts" />
import ClipperLib from 'clipper-lib';
import type { Box, Pt } from '../../../city/geo';
import { combine, MM, type Path, type Paths } from '../../../bake/clip';

const CLOSED = (ClipperLib.EndType as unknown as Record<string, number>).etClosedPolygon!;

/** Grows an area by `by` metres, or shrinks it when negative; corners turn round. */
export function grow(paths: Paths, by: number, tolerance = 0.02): Paths {
	if (!paths.length) return [];
	const co = new ClipperLib.ClipperOffset(2, tolerance * MM);
	for (const path of paths) co.AddPath(path, ClipperLib.JoinType.jtRound, CLOSED);
	const out: Paths = [];
	co.Execute(out, by * MM);
	return out;
}

/** Fills gaps narrower than twice `by` and rounds inner corners to that radius. */
export const close = (paths: Paths, by: number): Paths =>
	paths.length ? combine('union', [...grow(grow(paths, by), -by), ...paths]) : [];

export const quad = (...points: [Pt, Pt, Pt, Pt]): Path =>
	turned(points.map(([x, z]) => ({ X: Math.round(x * MM), Y: Math.round(z * MM) })));

/** Every path the same way round, or areas would cancel out where two meet. */
export function turned(path: Path): Path {
	return ClipperLib.Clipper.Area(path) < 0 ? path.reverse() : path;
}

/** A rectangle: its middle, the direction it lies in, and its length and width. */
export function bar([x, z]: Pt, [dx, dz]: Pt, length: number, width: number): Path {
	const [a, b] = [length / 2, width / 2];
	const at = (s: number, t: number): Pt => [x + dx * s - dz * t, z + dz * s + dx * t];
	return quad(at(-a, -b), at(a, -b), at(a, b), at(-a, b));
}

export const pad = (b: Box, by: number): Box => ({
	minX: b.minX - by,
	minZ: b.minZ - by,
	maxX: b.maxX + by,
	maxZ: b.maxZ + by
});

export const lengthOf = (line: readonly Pt[]): number =>
	line.reduce(
		(sum, p, i) => (i ? sum + Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) : 0),
		0
	);

export type Station = { at: Pt; dir: Pt; d: number };
/** Points along a line every `step` metres, with the direction there. */
export function* along(line: readonly Pt[], step: number, first = 0): Generator<Station> {
	let next = first;
	let done = 0;
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		if (!long) continue;
		const dir: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		for (; next <= done + long; next += step)
			yield { at: [a[0] + dir[0] * (next - done), a[1] + dir[1] * (next - done)], dir, d: next };
		done += long;
	}
}

/** Leaves out points that hardly bend the line. */
export function simplify(line: readonly Pt[], tolerance: number): Pt[] {
	if (line.length < 3) return [...line];
	const [a, b] = [line[0]!, line.at(-1)!];
	const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
	let worst = 0;
	let at = 0;
	for (let i = 1; i < line.length - 1; i++) {
		const [px, pz] = [line[i]![0] - a[0], line[i]![1] - a[1]];
		const off =
			a[0] === b[0] && a[1] === b[1]
				? Math.hypot(px, pz)
				: Math.abs(px * (b[1] - a[1]) - pz * (b[0] - a[0])) / long;
		if (off > worst) [worst, at] = [off, i];
	}
	if (worst <= tolerance) return [a, b];
	return [
		...simplify(line.slice(0, at + 1), tolerance).slice(0, -1),
		...simplify(line.slice(at), tolerance)
	];
}

/** The same for closed outlines: points that hardly matter go, so does a sliver of an area. */
export function clean(paths: Paths, tolerance: number): Paths {
	return paths.flatMap((path) => {
		if (path.length < 4) return [path];
		let far = 0;
		let most = 0;
		path.forEach((p, i) => {
			const off = Math.hypot(p.X - path[0]!.X, p.Y - path[0]!.Y);
			if (off > most) [most, far] = [off, i];
		});
		const line = [...path, path[0]!].map((p): Pt => [p.X, p.Y]);
		const kept = [
			...simplify(line.slice(0, far + 1), tolerance * MM).slice(0, -1),
			...simplify(line.slice(far), tolerance * MM).slice(0, -1)
		];
		return kept.length < 3 ? [] : [kept.map(([X, Y]) => ({ X, Y }))];
	});
}

/** A line moved sideways: to its right (seen along it, north up) when `by` is positive. */
export function beside(line: readonly Pt[], by: number): Pt[] {
	return line.map((p, i) => {
		const a = line[Math.max(i - 1, 0)]!;
		const b = line[Math.min(i + 1, line.length - 1)]!;
		const before = unit(a, i ? p : b);
		const after = unit(i < line.length - 1 ? p : a, b);
		const nx = -(before[1] + after[1]);
		const nz = before[0] + after[0];
		const long = Math.hypot(nx, nz) || 1;
		// At a bend the two halves meet on the bisector, a little farther out.
		const reach = by / Math.max(long / 2, 0.5);
		return [p[0] + (nx / long) * reach, p[1] + (nz / long) * reach];
	});
}
const unit = (a: Pt, b: Pt): Pt => {
	const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
	return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
};
