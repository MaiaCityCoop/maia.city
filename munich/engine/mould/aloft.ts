// What hangs over the street in the way of whoever flies: the crowns of the trees and the lines of
// the trams. Nobody on foot is stopped by them, so only the drone asks (Indoors.aloft). A crown is
// as wide at every height as its kind grows; the question makes no garbage.
import { Grid } from '../move/grid';
import type { Touch } from '../move/solids';

type P3 = readonly [x: number, y: number, z: number];
export type Crown = {
	x: number;
	z: number;
	/** Metres above the sea where the lowest branches and the top are. */
	low: number;
	high: number;
	/** Its widest radius, and that at even steps from the lowest branch up, as a share of it. */
	wide: number;
	outline: readonly number[];
};

/** Metres of loose twigs at the edge of a crown that nothing is stopped by. */
const LOOSE = 0.25;
/** Half as thick as the cables are. */
const CABLE = 0.02;
/** The nearest place on the outline of a crown: how far, and the way there from it. */
const edge = { far: 0, out: 0, up: 0 };

export class Aloft {
	private readonly grid: Grid;
	private readonly spans: Float32Array;

	constructor(
		private readonly crowns: readonly Crown[],
		lines: readonly (readonly P3[])[] = []
	) {
		const many = crowns.length;
		const spans = lines.flatMap((l) => l.slice(1).flatMap((b, i) => [...l[i]!, ...b]));
		this.spans = new Float32Array(spans);
		const boxes = new Float32Array((many + spans.length / 6) * 4);
		crowns.forEach(({ x, z, wide }, i) => {
			boxes.set([x - wide, z - wide, x + wide, z + wide], i * 4);
		});
		for (let k = 0; k < spans.length; k += 6) {
			const [ax, , az, bx, , bz] = spans.slice(k, k + 6) as [...P3, ...P3];
			boxes.set(
				[Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)],
				(many + k / 6) * 4
			);
		}
		this.grid = new Grid(boxes);
	}

	/** The deepest crown or cable a ball is in, and the way out; false when it is free. */
	holds(x: number, y: number, z: number, r: number, out: Touch): boolean {
		out.depth = 0;
		const { grid, crowns } = this;
		const n = grid.near(x, z, r);
		for (let k = 0; k < n; k++) {
			const i = grid.found[k]!;
			if (i >= crowns.length) this.cable((i - crowns.length) * 6, x, y, z, r, out);
			else this.crown(crowns[i]!, x, y, z, r, out);
		}
		return out.depth > 0;
	}

	private crown(c: Crown, x: number, y: number, z: number, r: number, out: Touch): void {
		if (y >= c.high + r || y <= c.low - r) return;
		const dx = x - c.x;
		const dz = z - c.z;
		const d = Math.sqrt(dx * dx + dz * dz) || 1e-6;
		if (d >= c.wide + r) return;
		edgeOf(c, d, y - c.low);
		take(out, r - edge.far, (dx / d) * edge.out, edge.up, (dz / d) * edge.out);
	}

	private cable(k: number, x: number, y: number, z: number, r: number, out: Touch): void {
		const { spans } = this;
		const [ax, ay, az] = [spans[k]!, spans[k + 1]!, spans[k + 2]!];
		const [ex, ey, ez] = [spans[k + 3]! - ax, spans[k + 4]! - ay, spans[k + 5]! - az];
		const along = (x - ax) * ex + (y - ay) * ey + (z - az) * ez;
		const t = Math.min(Math.max(along / (ex * ex + ey * ey + ez * ez || 1), 0), 1);
		const [dx, dy, dz] = [x - ax - ex * t, y - ay - ey * t, z - az - ez * t];
		const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
		take(out, r + CABLE - d, dx / d, dy / d, dz / d);
	}
}

/** Of a place `d` from the trunk and `h` over the lowest branch; less than none is inside. */
function edgeOf({ outline, wide, low, high }: Crown, d: number, h: number): void {
	const tall = high - low;
	const last = outline.length - 1;
	const reach = Math.max(wide - LOOSE, 0.1);
	const at = Math.min(Math.max(h / tall, 0), 1) * last;
	const under = Math.min(Math.floor(at), last - 1);
	const own = outline[under]! + (outline[under + 1]! - outline[under]!) * (at - under);
	const inside = h > 0 && h < tall && d < own * reach;
	let best = Infinity;
	// Its floor, its top, and the pieces of its side.
	for (let i = -1; i <= last; i++) {
		const [ad, ah] = [i < 0 ? 0 : outline[i]! * reach, (Math.max(i, 0) / last) * tall];
		const [bd, bh] = [
			i === last ? 0 : outline[i + 1]! * reach,
			(Math.min(i + 1, last) / last) * tall
		];
		const [ed, eh] = [bd - ad, bh - ah];
		const t = Math.min(Math.max(((d - ad) * ed + (h - ah) * eh) / (ed * ed + eh * eh || 1), 0), 1);
		const [od, oh] = [d - ad - ed * t, h - ah - eh * t];
		const far = od * od + oh * oh;
		if (far >= best) continue;
		best = far;
		edge.out = od;
		edge.up = oh;
	}
	const far = Math.sqrt(best) || 1e-6;
	const way = inside ? -1 : 1;
	edge.far = far * way;
	edge.out *= way / far;
	edge.up *= way / far;
}

function take(out: Touch, depth: number, nx: number, ny: number, nz: number): void {
	if (depth <= out.depth) return;
	out.depth = depth;
	out.nx = nx;
	out.ny = ny;
	out.nz = nz;
}
