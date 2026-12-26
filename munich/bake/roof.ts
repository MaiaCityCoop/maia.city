// Pitched roofs over any footprint. Every edge that slopes walks inwards at the same speed, edges
// against a neighbour (or a gable) stand still, and the strips between two steps are the roof
// planes. It is a straight skeleton in small steps: slower to draw, but it never falls over.
import { area, combine, MM, triangulate, type Path, type Paths } from './clip';

type Line = { nx: number; ny: number; c: number; speed: number };
export type Roof = { xz: number[]; h: number[]; index: number[]; top: number };
/**
 * A gable edge all but stands still. If it stood quite still, two rings would touch along it and
 * the triangles between them would fall apart; the sliver it leaves is the gable's wall.
 */
const CREEP = 0.02;
export type RoofPlan = { slope: number; step: number; maxHeight: number };

/** The inward normal form of each edge of counter-clockwise outers and clockwise holes. */
export function linesOf(rings: Paths, speeds: number[][]): Line[] {
	return rings.flatMap((ring, r) =>
		ring.map((a, i): Line => {
			const b = ring[(i + 1) % ring.length]!;
			const len = Math.hypot(b.X - a.X, b.Y - a.Y) || 1;
			const nx = -(b.Y - a.Y) / len;
			const ny = (b.X - a.X) / len;
			return { nx, ny, c: nx * a.X + ny * a.Y, speed: speeds[r]![i]! || CREEP };
		})
	);
}

const offset = (l: Line, d: number) => l.c + l.speed * d;

/** Which moved line an edge lies on, or -1. */
function lineOfEdge(lines: Line[], a: Path[number], b: Path[number], d: number): number {
	let best = -1;
	let least = 12;
	const len = Math.hypot(b.X - a.X, b.Y - a.Y) || 1;
	lines.forEach((l, i) => {
		const along = (-(b.Y - a.Y) * l.nx + (b.X - a.X) * l.ny) / len;
		if (along < 0.98) return;
		const at = offset(l, d);
		const miss = Math.abs(l.nx * a.X + l.ny * a.Y - at) + Math.abs(l.nx * b.X + l.ny * b.Y - at);
		if (miss < least) {
			least = miss;
			best = i;
		}
	});
	return best;
}

function corner(p: Path[number], a: Line, b: Line, d: number, step: number): Path[number] {
	const det = a.nx * b.ny - a.ny * b.nx;
	const pa = offset(a, d);
	const pb = offset(b, d);
	if (Math.abs(det) > 0.08) {
		const X = (pa * b.ny - pb * a.ny) / det;
		const Y = (a.nx * pb - b.nx * pa) / det;
		if (Math.hypot(X - p.X, Y - p.Y) < 5 * step) return { X: Math.round(X), Y: Math.round(Y) };
	}
	const nx = a.nx + b.nx;
	const ny = a.ny + b.ny;
	const len = Math.hypot(nx, ny) || 1;
	const move = Math.min(a.speed, b.speed) * step;
	return { X: Math.round(p.X + (nx / len) * move), Y: Math.round(p.Y + (ny / len) * move) };
}

/** The footprint after all edges walked from distance d0 to d1. */
function advance(level: Paths, lines: Line[], d0: number, d1: number): Paths {
	const step = d1 - d0;
	const moved = level.map((ring) => {
		const tags = ring.map((p, i) => lineOfEdge(lines, p, ring[(i + 1) % ring.length]!, d0));
		return ring.map((p, i) => {
			const a = lines[tags[(i + ring.length - 1) % ring.length]!];
			const b = lines[tags[i]!];
			if (!a || !b) return p;
			return a === b ? slide(p, a, step) : corner(p, a, b, d1, step);
		});
	});
	const clean = combine('union', moved, [], true);
	return combine('and', clean, level).filter((p) => Math.abs(area(p)) > 0.02);
}

const slide = (p: Path[number], l: Line, step: number) => ({
	X: Math.round(p.X + l.nx * l.speed * step),
	Y: Math.round(p.Y + l.ny * l.speed * step)
});

/** True when a point lies on one of the rings, give or take the rounding to millimetres. */
function onRing(rings: Paths, X: number, Y: number): boolean {
	const NEAR = 3;
	return rings.some((ring) =>
		ring.some((a, i) => {
			const b = ring[(i + 1) % ring.length]!;
			const dx = b.X - a.X;
			const dy = b.Y - a.Y;
			const t = ((X - a.X) * dx + (Y - a.Y) * dy) / (dx * dx + dy * dy || 1);
			const u = Math.min(Math.max(t, 0), 1);
			return Math.hypot(a.X + dx * u - X, a.Y + dy * u - Y) < NEAR;
		})
	);
}

function strip(out: Roof, outer: Paths, inner: Paths, h0: number, h1: number): void {
	const tri = triangulate(inner.length ? combine('minus', outer, inner) : outer);
	const base = out.h.length;
	for (let i = 0; i < tri.xz.length; i += 2) {
		out.xz.push(tri.xz[i]!, tri.xz[i + 1]!);
		out.h.push(onRing(inner, tri.xz[i]! * MM, tri.xz[i + 1]! * MM) ? h1 : h0);
	}
	for (const i of tri.index) out.index.push(base + i);
}

export function flatRoof(rings: Paths): Roof {
	const tri = triangulate(rings);
	return {
		xz: tri.xz,
		h: tri.xz.filter((_, i) => i % 2 === 0).map(() => 0),
		index: tri.index,
		top: 0
	};
}

export function pitchedRoof(rings: Paths, speeds: number[][], plan: RoofPlan): Roof {
	const lines = linesOf(rings, speeds);
	const out: Roof = { xz: [], h: [], index: [], top: 0 };
	const step = plan.step * MM;
	const height = (d: number) => (d / MM) * plan.slope;
	const last = (plan.maxHeight / plan.slope) * MM;
	let level = rings;
	let d = 0;
	while (level.length && d < last) {
		let to = Math.min(d + step, last);
		let next = advance(level, lines, d, to);
		// The ridge lies inside this step: close in on it, so the roof ends in a line, not a table.
		for (let i = 0, lo = d, hi = to; !next.length && i < 7; i++) {
			const mid = (lo + hi) / 2;
			const tried = advance(level, lines, d, mid);
			if (tried.length) {
				lo = mid;
				to = mid;
				next = tried;
				break;
			}
			hi = mid;
		}
		if (!next.length || to - d < 220) break;
		strip(out, level, next, height(d), height(to));
		level = next;
		d = to;
	}
	if (level.length) strip(out, level, [], height(d), height(d));
	out.top = height(d);
	return out;
}
