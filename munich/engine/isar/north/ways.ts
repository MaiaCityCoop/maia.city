// The paths of the walk: their middle lines from the map, cut into short pieces, without those on
// pavements and bridges, which the city paves itself.
import type { Pt } from '../../../city/geo';
import type { Arrays } from '../../../city/pack';
import { type Grid, LIES, soft, STEP } from './grid';
import { ANGEL, atWalk } from './plan';

export type Streets = { meta: unknown; arrays: Arrays };
/** A stretch of a path that belongs to the walk. `half` is half its width in metres. */
export type Way = { line: Pt[]; half: number; steps: boolean; tar: boolean };

const WALKED = new Set(['path', 'footway', 'steps', 'track', 'cycleway', 'pedestrian', 'service']);
/** Metres between two points of a line. */
const PIECE = 3;

/** Points along a line, no two farther apart than PIECE. */
function fine(line: readonly Pt[]): Pt[] {
	const out: Pt[] = [line[0]!];
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const n = Math.max(Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / PIECE), 1);
		for (let k = 1; k <= n; k++)
			out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
	}
	return out;
}

type Trunk = { x: number; z: number; tall: number };
/** Half the thickness of a trunk with the roots around it. */
export const rootsOf = (tall: number): number => 0.25 + tall * 0.02;

/** Trunks by squares of eight metres. */
export class Trunks {
	private readonly cells = new Map<number, Trunk[]>();
	constructor(trees: readonly Trunk[]) {
		for (const tree of trees) this.add(tree);
	}
	add(tree: Trunk): void {
		if (!atWalk(tree.x, tree.z)) return;
		const key = this.key(tree.x, tree.z);
		const list = this.cells.get(key);
		if (list) list.push(tree);
		else this.cells.set(key, [tree]);
	}
	private key(x: number, z: number): number {
		return Math.floor(x / 8) * 4096 + Math.floor(z / 8);
	}
	/** Every trunk within eight metres, and some beyond. */
	*near(x: number, z: number): Generator<Trunk> {
		for (const a of [-8, 0, 8])
			for (const b of [-8, 0, 8]) yield* this.cells.get(this.key(x + a, z + b)) ?? [];
	}
}

/** The map's trees and paths were drawn by different hands; a real path goes round a trunk. */
export function around(line: readonly Pt[], trunks: Trunks, half: number, closed = false): Pt[] {
	const last = line.length - 1;
	return line.map((p, i): Pt => {
		const [a, b] = closed
			? [line[(i + last) % line.length]!, line[(i + 1) % line.length]!]
			: [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, last)]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		let shift = 0;
		for (const { x, z, tall } of trunks.near(...p)) {
			const [dx, dz] = [p[0] - x, p[1] - z];
			const [along, across] = [Math.abs(dx * ux + dz * uz), dx * uz - dz * ux];
			const need = half + 0.35 + rootsOf(tall) - Math.abs(across);
			if (need <= 0 || along > 6.5) continue;
			const t = Math.min((6.5 - along) / 4.5, 1);
			const by = need * t * t * (3 - 2 * t) * (across < 0 ? -1 : 1);
			if (Math.abs(by) > Math.abs(shift)) shift = by;
		}
		const ends = closed ? 1 : Math.min(i, last - i, 1);
		return [p[0] + uz * shift * ends, p[1] - ux * shift * ends];
	});
}

const liesAt = (grid: Grid, [x, z]: Pt): number => {
	const i = grid.index(Math.round(x / STEP), Math.round(z / STEP));
	return i < 0 || !atWalk(x, z) ? LIES.hard : grid.lies[i]!;
};

/** Every stretch of path that runs over the walk's own ground. */
export function waysOf({ meta, arrays }: Streets, grid: Grid, trunks: Trunks): Way[] {
	const { kinds } = meta as { kinds: string[] };
	const { info, points } = arrays as { info: Uint16Array; points: Int32Array };
	const out: Way[] = [];
	for (let i = 0, at = 0; i < info.length; i += 5) {
		const n = info[i + 4]!;
		const from = at;
		at += n;
		const kind = kinds[info[i]!]!;
		if (!WALKED.has(kind)) continue;
		const line = Array.from(
			{ length: n },
			(_, k): Pt => [points[(from + k) * 2]! / 100, points[(from + k) * 2 + 1]! / 100]
		);
		if (!line.some(([x, z]) => atWalk(x, z))) continue;
		// The stairs of the Friedensengel belong to its model.
		const [ax, az] = ANGEL.at;
		if (kind === 'steps' && line.some(([x, z]) => Math.hypot(x - ax, z - az) < 42)) continue;
		const half = Math.min(Math.max(info[i + 2]! / 20, 0.8), 2.6);
		let run: Pt[] = [];
		let tar = 0;
		const close = () => {
			if (run.length > 1)
				out.push({ line: run, half, steps: kind === 'steps', tar: tar > run.length / 2 });
			run = [];
			tar = 0;
		};
		for (const p of around(fine(line), trunks, half)) {
			const lies = liesAt(grid, p);
			if (!soft(lies)) close();
			else {
				run.push(p);
				if (lies === LIES.tar) tar++;
			}
		}
		close();
	}
	return out;
}
