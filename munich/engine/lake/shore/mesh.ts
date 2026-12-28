// The ground as triangles: half a metre from point to point where it meets the water, coarser the
// farther it is from there. Squares of different fineness share their edges: the finer one gives
// way, so no gap opens between them. No renderer in here, so a gate can measure it.
import type { HeightAt } from '../../../city/height';
import { made } from '../../render/queue';
import { BOX, LEVEL } from '../place';
import { type Here, PLAN, type Plan, STEP_UP } from './plan';

/** Metres along a square, and of the pieces that can be left out when nobody looks there. In
 * squares of eight metres nearly twice as much ground was as fine as the water's edge. */
const SIDE = 4;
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

/** Metres from the bank from which on the ground between two baked metres is a straight line. */
const EVEN = 1;

/** Metres over the water: baked at whole metres, asked anew only between them and at the bank. */
function highOf({ high, at }: Plan, height: HeightAt): HeightAt {
	const wide = PLAN.cols + 1;
	return (x, z) => {
		const u = x - BOX.minX;
		const v = z - BOX.minZ;
		if (u < 0 || v < 0 || u > PLAN.cols || v > PLAN.rows) return height(x, z) - LEVEL;
		const i = Math.floor(u);
		const j = Math.floor(v);
		const k = j * wide + i;
		if (i === u && j === v) return high[k]! * STEP_UP;
		if (Math.abs(at(x, z, here).bank) < EVEN) return height(x, z) - LEVEL;
		const across = i === u ? 0 : 1;
		const down = j === v ? 0 : wide;
		const sum = high[k]! + high[k + across]! + high[k + down]! + high[k + across + down]!;
		return (sum / 4) * STEP_UP;
	};
}

const across = (BOX.maxX - BOX.minX) / SIDE;
const down = (BOX.maxZ - BOX.minZ) / SIDE;

/** How fine every square is; 0 outside the box. */
function stepsOf(plan: Plan): (c: number, r: number) => number {
	const steps = new Float32Array(across * down);
	for (let r = 0; r < down; r++)
		for (let c = 0; c < across; c++)
			steps[r * across + c] = stepAt(plan, BOX.minX + c * SIDE, BOX.minZ + r * SIDE);
	return (c, r) => (c < 0 || r < 0 || c >= across || r >= down ? 0 : steps[r * across + c]!);
}

/** The height of the mesh itself. Four metres from point to point its flat faces lie a hand over
 * or under the true ground, and blades as high as a finger would vanish in them. */
export function meshHeight(plan: Plan, height: HeightAt): HeightAt {
	const [stepOf, asked] = [stepsOf(plan), highOf(plan, height)];
	// As the builder keeps them: where two diagonals are the same, the last digit decides.
	const high = (x: number, z: number) => Math.fround(asked(x, z));
	/** A point of square c, r; towards a coarser neighbour it lies on that one's line. */
	const point = (c: number, r: number, step: number, x: number, z: number): number => {
		const i = x - BOX.minX - c * SIDE;
		const j = z - BOX.minZ - r * SIDE;
		const lying = j === 0 ? stepOf(c, r - 1) : j === SIDE ? stepOf(c, r + 1) : 0;
		const upright = i === 0 ? stepOf(c - 1, r) : i === SIDE ? stepOf(c + 1, r) : 0;
		const across = lying > step ? i % lying : 0;
		const down = upright > step ? j % upright : 0;
		if (!across && !down) return high(x, z);
		const from = across ? high(x - across, z) : high(x, z - down);
		const to = across ? high(x - across + lying, z) : high(x, z - down + upright);
		return from + (to - from) * (across ? across / lying : down / upright);
	};
	return (x, z) => {
		const c = Math.floor((x - BOX.minX) / SIDE);
		const r = Math.floor((z - BOX.minZ) / SIDE);
		const step = stepOf(c, r);
		if (!step) return height(x, z);
		const x0 = Math.floor((x - BOX.minX) / step) * step + BOX.minX;
		const z0 = Math.floor((z - BOX.minZ) / step) * step + BOX.minZ;
		const [x1, z1] = [x0 + step, z0 + step];
		const f = (x - x0) / step;
		const g = (z - z0) / step;
		const nw = point(c, r, step, x0, z0);
		const ne = point(c, r, step, x1, z0);
		const sw = point(c, r, step, x0, z1);
		const se = point(c, r, step, x1, z1);
		// The same diagonal as in pair(), which knows three of the corners as they were asked.
		const one = Math.abs(high(x0, z0) - se);
		if (one < Math.abs(high(x1, z0) - high(x0, z1)))
			return LEVEL + nw + (f > g ? (ne - nw) * f + (se - ne) * g : (se - sw) * f + (sw - nw) * g);
		if (f + g < 1) return LEVEL + nw + (ne - nw) * f + (sw - nw) * g;
		return LEVEL + se + (sw - se) * (1 - f) + (ne - se) * (1 - g);
	};
}

export const groundPieces = (plan: Plan, height: HeightAt): Piece[] => {
	const out: Piece[] = [];
	made(layGround(plan, height, (piece) => out.push(piece)));
	return out;
};

/** One piece after the other, so that a picture can be drawn between two of them. */
export function* layGround(
	plan: Plan,
	height: HeightAt,
	lay: (piece: Piece) => void
): Generator<void, void> {
	const [stepOf, high] = [stepsOf(plan), highOf(plan, height)];
	yield;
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
			lay(b.done());
			yield;
		}
}

/** Heights of one square with one point more on every side; the largest has 8 steps a side. */
const field = new Float32Array(19 * 19);

class Builder {
	private position = new Float32Array(1 << 15);
	private normal = new Int8Array(1 << 15);
	private index = new Uint32Array(1 << 16);
	private points = 0;
	private corners = 0;

	/** Makes room for one more square of `n` steps a side. */
	private room(n: number): void {
		const points = this.points + (n + 1) ** 2;
		if (points * 4 > this.normal.length) {
			this.position = grown(this.position);
			this.normal = grown(this.normal);
		}
		if (this.corners + n * n * 6 > this.index.length) this.index = grown(this.index);
	}

	/** One square; `beside` are its neighbours' steps to the north, east, south and west. */
	square(x0: number, z0: number, step: number, beside: number[], high: HeightAt): void {
		const n = SIDE / step;
		const wide = n + 3;
		this.room(n);
		for (let j = -1; j <= n + 1; j++)
			for (let i = -1; i <= n + 1; i++)
				field[(j + 1) * wide + i + 1] = high(x0 + i * step, z0 + j * step);
		const first = this.points;
		for (let j = 0; j <= n; j++)
			for (let i = 0; i <= n; i++) {
				const at = (j + 1) * wide + i + 1;
				const y = seam(i, j, n, step, beside, at, wide);
				this.point(x0 + i * step, y + LEVEL, z0 + j * step, at, wide, step);
				if (i && j) this.pair(first + j * (n + 1) + i, n, at, wide, y);
			}
	}

	private point(x: number, y: number, z: number, at: number, wide: number, step: number): void {
		const { position, normal, points } = this;
		position[points * 3] = x;
		position[points * 3 + 1] = y;
		position[points * 3 + 2] = z;
		const dx = field[at - 1]! - field[at + 1]!;
		const dz = field[at - wide]! - field[at + wide]!;
		const long = 127 / Math.sqrt(dx * dx + 4 * step * step + dz * dz);
		normal[points * 4] = Math.round(dx * long);
		normal[points * 4 + 1] = Math.round(2 * step * long);
		normal[points * 4 + 2] = Math.round(dz * long);
		this.points++;
	}

	/** The two triangles that end at point `k`. The shorter diagonal in height: ridges and hollows
	 * of the bank run on without teeth. */
	private pair(k: number, n: number, at: number, wide: number, y: number): void {
		const [a, b, c] = [k - n - 2, k - n - 1, k - 1];
		const one = Math.abs(field[at - wide - 1]! - y);
		const other = Math.abs(field[at - wide]! - field[at - 1]!);
		this.index.set(one < other ? [a, c, k, a, k, b] : [a, c, b, b, c, k], this.corners);
		this.corners += 6;
	}

	done(): Piece {
		return {
			position: this.position.slice(0, this.points * 3),
			normal: this.normal.slice(0, this.points * 4),
			index: this.index.slice(0, this.corners)
		};
	}
}

function grown<T extends Float32Array | Int8Array | Uint32Array>(old: T): T {
	const out = new (old.constructor as new (n: number) => T)(old.length * 2);
	out.set(old);
	return out;
}

/** The height of a square's own point; towards a coarser neighbour it lies on that one's line. */
function seam(
	i: number,
	j: number,
	n: number,
	step: number,
	beside: readonly number[],
	at: number,
	wide: number
): number {
	const lying = j === 0 ? beside[0]! : j === n ? beside[2]! : 0;
	const upright = i === 0 ? beside[3]! : i === n ? beside[1]! : 0;
	const across = lying > step ? i % (lying / step) : 0;
	const down = upright > step ? j % (upright / step) : 0;
	if (!across && !down) return field[at]!;
	const [other, gone, one] = across ? [lying, across, 1] : [upright, down, wide];
	const from = field[at - gone * one]!;
	return from + (field[at + (other / step - gone) * one]! - from) * ((gone * step) / other);
}
