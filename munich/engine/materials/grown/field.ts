// The loom every surface is grown on: a square that fits itself at its edges, measured in metres.
// All of it is plain arithmetic with a seed, so it gives the same surface in a browser's worker as
// in the bake, and the same one every time.

/** One number for every texel. */
export type Field = Float32Array;
export type Cells = {
	/** Which cell a texel lies in: a number that dice() takes. */
	id: Int32Array;
	/** Metres to the middle of the cell, as a distance and as a way right and down, and to its border. */
	middle: Field;
	right: Field;
	down: Field;
	border: Field;
	/** How many there are along a side; id is `row * across + column`. */
	across: number;
};

export const wrap = (i: number, n: number) => ((i % n) + n) % n;
export const clamp = (v: number, low = 0, high = 1) => (v < low ? low : Math.min(v, high));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 below `from`, 1 above `to`, soft between; also downwards when `from` is the larger. */
export function step(from: number, to: number, v: number): number {
	const t = clamp((v - from) / (to - from));
	return t * t * (3 - 2 * t);
}
/** The same three whole numbers always throw the same number from 0 to 1. */
export function dice(a: number, b = 0, c = 0): number {
	let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1440662683);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 1911520717);
	return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
}
/** The same, but most throws lie near the middle: -1 to 1. */
export const lean = (a: number, b = 0, c = 0) => dice(a, b, c) + dice(a, b, c + 7919) - 1;

type Lay = {
	octaves?: number;
	/** How much weaker each finer octave is. */
	gain?: number;
	/** Lumps that are this many times longer down, or across when below 1. */
	long?: number;
};

export class Loom {
	readonly side: number;
	readonly metres: number;
	readonly seed: number;
	/** Metres one texel spans. */
	readonly texel: number;
	private salt = 0;

	constructor(side: number, metres: number, seed: number) {
		this.side = side;
		this.metres = metres;
		this.seed = seed;
		this.texel = metres / side;
	}

	/** Another seed for every field that is asked for, in the order they are asked for. */
	next(): number {
		return this.seed * 101 + ++this.salt * 13;
	}

	field(at: (i: number, x: number, y: number) => number): Field {
		const { side } = this;
		const out = new Float32Array(side * side);
		for (let y = 0, i = 0; y < side; y++) for (let x = 0; x < side; x++, i++) out[i] = at(i, x, y);
		return out;
	}

	/** How many lumps of a size in metres fit along a side, at least one, whole ones only. */
	count(size: number): number {
		return Math.max(1, Math.min(this.side, Math.round(this.metres / size)));
	}

	/** Lumps of a size in metres with finer ones on top; about -1 to 1, 0 on average. */
	noise(size: number, lay: Lay = {}): Field {
		const { octaves = 4, gain = 0.5, long = 1 } = lay;
		const out = new Float32Array(this.side * this.side);
		let [strength, total] = [1, 0];
		for (let o = 0; o < octaves; o++, strength *= gain) {
			const across = this.count(size / 2 ** o);
			const down = this.count((size * long) / 2 ** o);
			// Finer than a texel is only grain, and adds nothing that could be seen.
			if (Math.max(across, down) > this.side / 1.5) break;
			this.lumps(out, across, down, strength);
			total += strength * strength;
		}
		const even = 1.9 / Math.sqrt(total || 1);
		for (let i = 0; i < out.length; i++) out[i]! *= even;
		return out;
	}

	/** One octave of soft lumps, added to what is there. */
	private lumps(out: Field, across: number, down: number, strength: number): void {
		const { side } = this;
		const seed = this.next();
		const turn = new Float32Array(across * down * 2);
		for (let i = 0; i < across * down; i++) {
			const angle = dice(i, seed) * Math.PI * 2;
			turn[i * 2] = Math.cos(angle) * strength;
			turn[i * 2 + 1] = Math.sin(angle) * strength;
		}
		const soft = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
		for (let y = 0, i = 0; y < side; y++) {
			const v = ((y + 0.5) / side) * down;
			const j = Math.floor(v);
			const fy = v - j;
			const sy = soft(fy);
			const [top, low] = [j * across, ((j + 1) % down) * across];
			for (let x = 0; x < side; x++, i++) {
				const u = ((x + 0.5) / side) * across;
				const k = Math.floor(u);
				const fx = u - k;
				const sx = soft(fx);
				const m = k + 1 === across ? 0 : k + 1;
				const at = (n: number, dx: number, dy: number) => turn[n * 2]! * dx + turn[n * 2 + 1]! * dy;
				const a = at(top + k, fx, fy);
				const b = at(top + m, fx - 1, fy);
				const c = at(low + k, fx, fy - 1);
				const d = at(low + m, fx - 1, fy - 1);
				const over = a + (b - a) * sx;
				out[i]! += over + (c + (d - c) * sx - over) * sy;
			}
		}
	}

	/** Each texel by itself: -1 to 1. */
	grit(): Field {
		const seed = this.next();
		return this.field((i) => dice(i, seed) * 2 - 1);
	}

	/** Cracked mud, grains, chippings: every place belongs to the nearest of many scattered points. */
	cells(size: number, how: { jitter?: number; long?: number } = {}): Cells {
		const { side, metres } = this;
		const { jitter = 0.9, long = 1 } = how;
		const [across, down] = [this.count(size), this.count(size * long)];
		const [wide, high] = [metres / across, metres / down];
		const seed = this.next();
		const total = across * down;
		const px = Float32Array.from({ length: total }, (_, i) => (dice(i, seed) - 0.5) * jitter + 0.5);
		const py = Float32Array.from(
			{ length: total },
			(_, i) => (dice(i, seed, 1) - 0.5) * jitter + 0.5
		);
		const cells: Cells = {
			id: new Int32Array(side * side),
			middle: new Float32Array(side * side),
			right: new Float32Array(side * side),
			down: new Float32Array(side * side),
			border: new Float32Array(side * side),
			across
		};
		for (let y = 0, i = 0; y < side; y++) {
			const v = ((y + 0.5) / side) * down;
			const row = Math.floor(v);
			for (let x = 0; x < side; x++, i++) {
				const u = ((x + 0.5) / side) * across;
				const col = Math.floor(u);
				// Written out in single numbers, because this runs nine times for every texel.
				let near = 1e9;
				let next = 1e9;
				let id = 0;
				let ax = 0;
				let ay = 0;
				let bx = 0;
				let by = 0;
				for (let dy = -1; dy <= 1; dy++) {
					const r = (row + dy + down) % down;
					for (let dx = -1; dx <= 1; dx++) {
						const n = r * across + ((col + dx + across) % across);
						const qx = (col + dx + px[n]! - u) * wide;
						const qy = ((row + dy + py[n]! - v) * high) / long;
						const d = qx * qx + qy * qy;
						if (d < near) {
							next = near;
							bx = ax;
							by = ay;
							near = d;
							ax = qx;
							ay = qy;
							id = n;
						} else if (d < next) {
							next = d;
							bx = qx;
							by = qy;
						}
					}
				}
				const apart = Math.hypot(bx - ax, by - ay) || 1;
				cells.id[i] = id;
				cells.middle[i] = Math.sqrt(near);
				cells.right[i] = ax;
				cells.down[i] = ay;
				cells.border[i] = (next - near) / (2 * apart);
			}
		}
		return cells;
	}

	/** Reads a field elsewhere: a texel at x, y shows what lies `right` and `down` of it, in metres. */
	moved(from: Field, right: Field | number, down: Field | number, by = 1): Field {
		const scale = by / this.texel;
		const [rx, dy] = [right, down];
		return this.field((i, x, y) =>
			this.between(
				from,
				x + (typeof rx === 'number' ? rx : rx[i]!) * scale,
				y + (typeof dy === 'number' ? dy : dy[i]!) * scale
			)
		);
	}

	/** The value at a place between texels. */
	between(p: Field, x: number, y: number): number {
		const { side } = this;
		const [x0, y0] = [Math.floor(x), Math.floor(y)];
		const [fx, fy] = [x - x0, y - y0];
		const [l, r] = [wrap(x0, side), wrap(x0 + 1, side)];
		const [t, b] = [wrap(y0, side) * side, wrap(y0 + 1, side) * side];
		const over = p[t + l]! + (p[t + r]! - p[t + l]!) * fx;
		return over + (p[b + l]! + (p[b + r]! - p[b + l]!) * fx - over) * fy;
	}

	/** Averages over a reach in metres; without `down` over the same reach both ways. */
	blur(from: Field, across: number, down = across): Field {
		let out = from;
		const [a, d] = [across, down].map((m) => Math.round(m / this.texel));
		for (let i = 0; i < 3; i++) {
			if (a) out = this.lines(out, a, true);
			if (d) out = this.lines(out, d, false);
		}
		return out;
	}

	private lines(p: Field, wide: number, across: boolean): Field {
		const { side } = this;
		const reach = Math.min(wide, (side >> 1) - 1);
		const even = 1 / (2 * reach + 1);
		const out = new Float32Array(p.length);
		if (across) {
			for (let start = 0; start < p.length; start += side) {
				let sum = 0;
				for (let i = -reach; i <= reach; i++) sum += p[start + wrap(i, side)]!;
				for (let i = 0; i < side; i++) {
					out[start + i] = sum * even;
					const enter = i + reach + 1;
					const leave = i - reach;
					sum += p[start + (enter >= side ? enter - side : enter)]!;
					sum -= p[start + (leave < 0 ? leave + side : leave)]!;
				}
			}
			return out;
		}
		// Down all columns at once, line by line, which is how the memory lies.
		const sums = new Float64Array(side);
		for (let i = -reach; i <= reach; i++) {
			const line = wrap(i, side) * side;
			for (let x = 0; x < side; x++) sums[x]! += p[line + x]!;
		}
		for (let y = 0; y < side; y++) {
			const [enter, leave] = [wrap(y + reach + 1, side) * side, wrap(y - reach, side) * side];
			for (let x = 0, o = y * side; x < side; x++, o++) {
				out[o] = sums[x]! * even;
				sums[x]! += p[enter + x]! - p[leave + x]!;
			}
		}
		return out;
	}

	/** How deep a place lies under what is around it, in metres: where dirt stays and light does not. */
	hollow(height: Field, reach: number): Field {
		const around = this.blur(height, reach);
		return around.map((v, i) => v - height[i]!);
	}
}

export function average(f: Field): number {
	let sum = 0;
	for (let i = 0; i < f.length; i++) sum += f[i]!;
	return sum / f.length;
}
/** The value below which a share of the field lies. */
export function share(f: Field, part: number): number {
	const some = f.length > 65536 ? f.filter((_, i) => i % 7 === 0) : f.slice();
	return some.sort()[Math.floor(part * (some.length - 1))]!;
}
