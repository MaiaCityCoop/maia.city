// The body as cloth meets it: how far a point is from the smooth hulls of contract.ts, all melted
// into one skin without a seam. It has no detail and is never drawn; clothes are cut over it.
import { Field, soft } from '../models/grow/field';
import type { Form, Hull, Yoke } from './contract';

/** Which part of the body a garment lies on; what a garment does not lie on is not in its way. */
export type Around = {
	trunk?: boolean;
	arms?: boolean;
	legs?: boolean;
	head?: boolean;
	/** Of the trunk only what trousers cover above the crotch. */
	seat?: boolean;
};
/** Metres the hulls stand further off the body than cloth has to. */
const SPARE = 0.0035;
const TURN = Math.PI * 2;

/** A hull as a fine smooth table: how far it reaches, and how steep it is there. */
class Column {
	private readonly far: Float32Array;
	private readonly lean: Float32Array;
	/** How far off its axis the nearest side of each row is. */
	private readonly least: Float32Array;
	private readonly rows: number;
	constructor(
		private readonly hull: Hull,
		private readonly round = 72
	) {
		const { from, to } = hull;
		this.rows = Math.round((to - from) / 0.008) + 1;
		const size = this.rows * round;
		this.far = new Float32Array(size);
		this.lean = new Float32Array(size);
		const raw = Float32Array.from({ length: size }, (_, k) =>
			hull.reach(((k % round) / round) * TURN, from + Math.floor(k / round) * 0.008)
		);
		const at = (t: Float32Array, r: number, i: number) =>
			t[Math.min(Math.max(r, 0), this.rows - 1) * round + ((i + round) % round)]!;
		// The hull is a table of flat pieces; three rounds of a small brush take their edges off.
		let now = raw;
		for (let pass = 0; pass < 3; pass++)
			now = now.map((_, k) => {
				const [r, i] = [Math.floor(k / round), k % round];
				return (
					(at(now, r, i) * 4 +
						at(now, r - 1, i) +
						at(now, r + 1, i) +
						at(now, r, i - 1) +
						at(now, r, i + 1)) /
					8
				);
			});
		this.far.set(now);
		this.least = Float32Array.from({ length: this.rows }, (_, r) =>
			Math.min(...now.subarray(r * round, (r + 1) * round))
		);
		for (let k = 0; k < size; k++) {
			const [r, i] = [Math.floor(k / round), k % round];
			const up = (at(now, r + 1, i) - at(now, r - 1, i)) / 0.016;
			const own = Math.max(now[k]!, 0.02);
			const along = (at(now, r, i + 1) - at(now, r, i - 1)) / ((2 * TURN) / round) / own;
			this.lean[k] = 1 / Math.sqrt(1 + up * up + along * along);
		}
	}

	/** Metres from the hull, negative inside, for a point on the right side. */
	at(x: number, y: number, z: number): number {
		const { hull, round, far, lean, least, rows } = this;
		const [ax, az] = hull.axis(y);
		const [dx, dz] = [x - ax, z - az];
		const v = Math.min(Math.max((y - hull.from) / 0.008, 0), rows - 1.001);
		const u = ((Math.atan2(dx, dz) / TURN + 1) % 1) * round;
		const [r, i] = [Math.floor(v), Math.floor(u) % round];
		const [s, t] = [v - r, u - Math.floor(u)];
		const [a, b] = [r * round + i, r * round + ((i + 1) % round)];
		const mix = (l: Float32Array) => {
			const low = l[a]! + (l[b]! - l[a]!) * t;
			return low + (l[a + round]! + (l[b + round]! - l[a + round]!) * t - low) * s;
		};
		const off = Math.hypot(dx, dz);
		// Near the axis the skin right ahead may be further than the one on another side, and whoever
		// takes a step as long as that is through the wall.
		const near = least[r]! + (least[r + 1]! - least[r]!) * s;
		return Math.max((off - mix(far)) * mix(lean), -near - off);
	}
}

/** The nearer of two, melted over `k` metres; and the farther one. */
const near = (a: number, b: number, k: number) => {
	const h = Math.max(k - Math.abs(a - b), 0) / k;
	return Math.min(a, b) - h * h * k * 0.25;
};
const both = (a: number, b: number, k: number) => -near(-a, -b, k);

/** Cloth lets shoulders fall: the source holds its arms open, and lowering them lifts the tips. */
const fall = (x: number) => 0.03 * soft(0.095, 0.2, x) + 0.05 * soft(0.2, 0.28, x);
/** What a jacket is padded with there: it runs out nearly level and turns down round into the sleeve. */
const pad = (x: number) => 0.018 * soft(0.075, 0.15, x) * soft(0.275, 0.195, x);

const [CELL, WIDE, DEEP, FRONT] = [0.01, 34, 36, -0.17];
/** The sheet over the shoulders with how steep it is. */
class Sheet {
	private readonly high = new Float32Array(WIDE * DEEP);
	private readonly lean = new Float32Array(WIDE * DEEP);
	constructor(yoke: Yoke, padded: boolean) {
		const top = (x: number, z: number) =>
			yoke(x, z) - fall(Math.abs(x)) + (padded ? pad(Math.abs(x)) : 0);
		for (let k = 0; k < this.high.length; k++) {
			const [x, z] = [(k % WIDE) * CELL, FRONT + Math.floor(k / WIDE) * CELL];
			this.high[k] = top(x, z);
			const slope = [
				(top(x + CELL, z) - top(Math.abs(x - CELL), z)) / (2 * CELL),
				(top(x, z + CELL) - top(x, z - CELL)) / (2 * CELL)
			];
			this.lean[k] = 1 / Math.sqrt(1 + Math.min(slope[0]! ** 2 + slope[1]! ** 2, 9));
		}
	}
	at(x: number, y: number, z: number): number {
		const u = Math.min(x / CELL, WIDE - 1.001);
		const v = Math.min(Math.max((z - FRONT) / CELL, 0), DEEP - 1.001);
		const [i, r] = [Math.floor(u), Math.floor(v)];
		const o = r * WIDE + i;
		const [s, t] = [u - i, v - r];
		const mix = (l: Float32Array) => {
			const low = l[o]! + (l[o + 1]! - l[o]!) * s;
			return low + (l[o + WIDE]! + (l[o + WIDE + 1]! - l[o + WIDE]!) * s - low) * t;
		};
		return (y - mix(this.high)) * mix(this.lean);
	}
}

/** Above the armpit arm and trunk are one, below it each goes on alone. */
const ARMPIT = 1.352;
const parted = (y: number) => 0.25 * (1 - soft(ARMPIT - 0.018, ARMPIT, y));

export class Hulled extends Field {
	private readonly trunk?: Column;
	private readonly arm?: Column;
	private readonly leg?: Column;
	private readonly sheet: Sheet;
	/** `alone`: arm and trunk part below the armpit, for whoever cuts one of them. */
	constructor(
		form: Form,
		yoke: Yoke,
		private readonly around: Around,
		private readonly alone: 'arm' | 'trunk' | '' = '',
		private readonly neck = 0.066,
		padded = false
	) {
		super([]);
		if (around.trunk || around.seat) this.trunk = new Column(form.trunk);
		if (around.arms) this.arm = new Column(form.arm, 48);
		if (around.legs) this.leg = new Column(form.leg, 48);
		this.sheet = new Sheet(yoke, padded);
	}

	override at(x: number, y: number, z: number): number {
		const { trunk, arm, leg, sheet, around, alone } = this;
		const side = Math.abs(x);
		let d = 0.4;
		const lid = y > 1.3 && (trunk || arm) ? sheet.at(side, y, z) : -1;
		if (trunk && y > 0.72) {
			d = both(trunk.at(side, y, z), y - 1.56, 0.02);
			if (alone === 'arm') d += parted(y);
			d = both(d, (around.seat ? 0.835 : 0.76) - y, around.seat ? 0.03 : 0.01);
		}
		if (arm && y > 0.86) {
			const own = arm.at(side, y, z) + (alone === 'trunk' ? parted(y) : 0);
			d = near(d, own, 0.035);
		}
		if (lid > -1) d = both(d, lid, 0.018);
		if (y > 1.34 && (trunk || around.head)) {
			// The neck leans ahead a little, is an oval, and thins out downwards into the back.
			const deep = (z - 0.03 + 0.13 * (y - 1.45)) * 0.93;
			const ends = 0.12 * (1 - soft(1.34, 1.43, y));
			d = near(d, Math.hypot(side, deep) - this.neck + ends, 0.03);
		}
		if (around.head && y > 1.5) d = near(d, Math.hypot(side, (y - 1.66) * 0.72, z) - 0.085, 0.02);
		if (leg && y < 1.02) d = near(d, leg.at(side, y, z) + 0.1 * soft(0.88, 1.0, y), 0.03);
		return d + SPARE;
	}
}
