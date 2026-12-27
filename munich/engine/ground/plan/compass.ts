// Which way the paving runs. Slabs and setts are laid along the street or along the house front,
// never north to south, and a pattern that ignores that looks wrong at once from above.
import { within } from '../../../city/outlines';
import { inBox, type Box, type Pt } from '../../../city/geo';
import { boundsOf, toPath } from '../../../bake/clip';
import type { Way } from '../../../bake/streets';
import { drives } from './joints';
import { simplify } from './shapes';
import type { Fronts } from './walls';

type Line = { a: Pt; b: Pt; angle: number };
const CELL = 24;
const TAU = Math.PI * 2;
/** Angles are kept in 256 steps of a full turn. */
export const stepOf = (dx: number, dz: number): number =>
	Math.round(((Math.atan2(dz, dx) + TAU) / TAU) * 256) % 256;

class Lines {
	private cells = new Map<string, Line[]>();

	add(a: Pt, b: Pt): void {
		const line = { a, b, angle: stepOf(b[0] - a[0], b[1] - a[1]) };
		const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 2)) || 1;
		let last = '';
		for (let i = 0; i <= n; i++) {
			const x = a[0] + ((b[0] - a[0]) * i) / n;
			const z = a[1] + ((b[1] - a[1]) * i) / n;
			const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
			if (key === last) continue;
			last = key;
			const list = this.cells.get(key);
			if (list) list.push(line);
			else this.cells.set(key, [line]);
		}
	}

	nearest([x, z]: Pt, reach: number): number | null {
		let best = reach;
		let found: number | null = null;
		const [i0, i1] = [Math.floor((x - reach) / CELL), Math.floor((x + reach) / CELL)];
		const [j0, j1] = [Math.floor((z - reach) / CELL), Math.floor((z + reach) / CELL)];
		for (let i = i0; i <= i1; i++)
			for (let j = j0; j <= j1; j++)
				for (const l of this.cells.get(`${i},${j}`) ?? []) {
					const off = distance([x, z], l.a, l.b);
					if (off < best) [best, found] = [off, l.angle];
				}
		return found;
	}
}

export function distance([x, z]: Pt, [ax, az]: Pt, [bx, bz]: Pt): number {
	const [ex, ez] = [bx - ax, bz - az];
	const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0), 1);
	return Math.hypot(ax + ex * t - x, az + ez * t - z);
}

/** A square's own directions: the few its long sides share. */
function sidesOf(ring: Pt[]): Lines {
	const sides = simplify([...ring, ring[0]!], 0.6);
	const weight = new Map<number, number>();
	const quarter = (a: Pt, b: Pt) => Math.round((stepOf(b[0] - a[0], b[1] - a[1]) % 64) / 3);
	let all = 0;
	for (let i = 1; i < sides.length; i++) {
		const long = Math.hypot(sides[i]![0] - sides[i - 1]![0], sides[i]![1] - sides[i - 1]![1]);
		const q = quarter(sides[i - 1]!, sides[i]!);
		weight.set(q, (weight.get(q) ?? 0) + long);
		all += long;
	}
	const most = Math.max(...weight.values());
	const lines = new Lines();
	for (let i = 1; i < sides.length; i++) {
		const share = weight.get(quarter(sides[i - 1]!, sides[i]!))!;
		if (share === most || share > all * 0.22) lines.add(sides[i - 1]!, sides[i]!);
	}
	return lines;
}

export class Compass {
	private streets = new Lines();
	private walls = new Lines();
	private streams = new Lines();
	private squares: { ring: Pt[]; sides: Lines; box: Box }[];

	constructor(
		ways: readonly Way[],
		fronts: Fronts,
		squares: readonly Pt[][],
		streams: readonly Pt[][]
	) {
		for (const stream of streams) {
			const line = simplify(stream, 3);
			for (let i = 1; i < line.length; i++) this.streams.add(line[i - 1]!, line[i]!);
		}
		for (const way of ways) {
			if (!drives(way) && way.kind !== 'pedestrian' && way.kind !== 'rail-tram') continue;
			const line = simplify(way.line, 1.2);
			for (let i = 1; i < line.length; i++) this.streets.add(line[i - 1]!, line[i]!);
		}
		for (const ring of fronts.rings)
			for (let i = 1; i < ring.length; i++) {
				const [a, b] = [ring[i - 1]!, ring[i]!];
				if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 6) this.walls.add(a, b);
			}
		this.squares = squares.map((ring) => ({
			ring,
			sides: sidesOf(ring),
			box: boundsOf([toPath(ring)])
		}));
	}

	at(p: Pt): number {
		for (const { ring, sides, box } of this.squares)
			if (inBox(...p, box) && within(ring, ...p)) return sides.nearest(p, 200) ?? 0;
		return this.streets.nearest(p, 17) ?? this.walls.nearest(p, 40) ?? 0;
	}

	/** Which way the water runs; the map draws every stream from its spring down. */
	flow(p: Pt): number {
		return this.streams.nearest(p, 120) ?? 0;
	}
}
