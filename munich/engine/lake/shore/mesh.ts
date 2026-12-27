// The ground as triangles: half a metre from point to point where it meets the water, coarser the
// farther it is from there. Squares of different fineness share their edges: the finer one gives
// way, so no gap opens between them. No renderer in here, so a gate can measure it.
import type { HeightAt } from '../../../city/height';
import { BOX, LEVEL } from '../place';
import { type Here, PLAN, type Plan } from './plan';

/** Metres along a square, and of the pieces that can be left out when nobody looks there. */
const SIDE = 8;
const PIECE = 64;
export type Piece = { position: Float32Array; normal: Int8Array; index: Uint32Array };

const here: Here = { bank: 0, way: 0, crowns: 0, hard: 0 };

/** Metres between two points of the square that begins at x, z. */
export function stepAt(plan: Plan, x: number, z: number): number {
	let near = 99;
	let way = 99;
	for (let j = 0; j <= SIDE; j += SIDE / 2)
		for (let i = 0; i <= SIDE; i += SIDE / 2) {
			const { bank } = plan.at(x + i, z + j, here);
			// Under dark water the bed's shape is nobody's business.
			near = Math.min(near, bank < 0 ? -bank * 2.4 : bank);
			way = Math.min(way, here.way);
		}
	if (near < 0.9) return 0.5;
	if (near < 3.2) return 1;
	return near < 9 || way < 0.6 ? 2 : 4;
}

export function groundPieces(plan: Plan, height: HeightAt): Piece[] {
	const [across, down] = [(BOX.maxX - BOX.minX) / SIDE, (BOX.maxZ - BOX.minZ) / SIDE];
	const steps = new Float32Array(across * down);
	for (let r = 0; r < down; r++)
		for (let c = 0; c < across; c++)
			steps[r * across + c] = stepAt(plan, BOX.minX + c * SIDE, BOX.minZ + r * SIDE);
	const stepOf = (c: number, r: number) =>
		c < 0 || r < 0 || c >= across || r >= down ? 0 : steps[r * across + c]!;
	const wide = PLAN.cols + 1;
	const high = (x: number, z: number): number => {
		const [i, j] = [x - BOX.minX, z - BOX.minZ];
		if (i >= 0 && j >= 0 && i <= PLAN.cols && j <= PLAN.rows && !(i % 1) && !(j % 1))
			return plan.high[j * wide + i]!;
		return height(x, z) - LEVEL;
	};
	const out: Piece[] = [];
	const per = PIECE / SIDE;
	for (let pr = 0; pr < down; pr += per)
		for (let pc = 0; pc < across; pc += per) {
			const b = new Builder();
			for (let r = pr; r < Math.min(pr + per, down); r++)
				for (let c = pc; c < Math.min(pc + per, across); c++) {
					const step = stepOf(c, r);
					const beside = [stepOf(c, r - 1), stepOf(c + 1, r), stepOf(c, r + 1), stepOf(c - 1, r)];
					b.square(BOX.minX + c * SIDE, BOX.minZ + r * SIDE, step, beside, high);
				}
			out.push(b.done());
		}
	return out;
}

class Builder {
	private readonly position: number[] = [];
	private readonly normal: number[] = [];
	private readonly index: number[] = [];

	/** One square; `beside` are its neighbours' steps to the north, east, south and west. */
	square(x0: number, z0: number, step: number, beside: number[], high: HeightAt): void {
		const n = SIDE / step;
		const wide = n + 3;
		const h = new Float32Array(wide * wide);
		// One point more on every side, so the light runs on over the edge.
		for (let j = -1; j <= n + 1; j++)
			for (let i = -1; i <= n + 1; i++)
				h[(j + 1) * wide + i + 1] = high(x0 + i * step, z0 + j * step);
		const at = (i: number, j: number) => h[(j + 1) * wide + i + 1]!;
		/** Along an edge towards a coarser neighbour a point lies on that neighbour's own line. */
		const even = (i: number, j: number, other: number, lying: boolean): number => {
			const ratio = other / step;
			const k = lying ? i : j;
			const [from, f] = [Math.floor(k / ratio) * ratio, (k % ratio) / ratio];
			const [a, b] = lying
				? [at(from, j), at(from + ratio, j)]
				: [at(i, from), at(i, from + ratio)];
			return a + (b - a) * f;
		};
		const first = this.position.length / 3;
		for (let j = 0; j <= n; j++)
			for (let i = 0; i <= n; i++) {
				let y = at(i, j);
				const [north, east, south, west] = beside as [number, number, number, number];
				if (j === 0 && north > step && i % (north / step)) y = even(i, j, north, true);
				if (j === n && south > step && i % (south / step)) y = even(i, j, south, true);
				if (i === 0 && west > step && j % (west / step)) y = even(i, j, west, false);
				if (i === n && east > step && j % (east / step)) y = even(i, j, east, false);
				this.position.push(x0 + i * step, y + LEVEL, z0 + j * step);
				const [dx, dz] = [at(i - 1, j) - at(i + 1, j), at(i, j - 1) - at(i, j + 1)];
				const long = Math.hypot(dx, 2 * step, dz);
				this.normal.push(
					...[dx, 2 * step, dz, 0].map((v) => Math.round(Math.min(Math.max(v / long, -1), 1) * 127))
				);
				if (!i || !j) continue;
				const k = first + j * (n + 1) + i;
				const [a, b, c] = [k - n - 2, k - n - 1, k - 1];
				// The shorter diagonal in height: ridges and hollows of the bank run on without teeth.
				if (Math.abs(at(i - 1, j - 1) - y) < Math.abs(at(i, j - 1) - at(i - 1, j)))
					this.index.push(a, c, k, a, k, b);
				else this.index.push(a, c, b, b, c, k);
			}
	}

	done(): Piece {
		return {
			position: new Float32Array(this.position),
			normal: new Int8Array(this.normal),
			index: new Uint32Array(this.index)
		};
	}
}
