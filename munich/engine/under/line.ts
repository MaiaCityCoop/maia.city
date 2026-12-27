// A track as a curve in space, read by the metre: even samples with a smooth curve through them, so
// a train's nose never jerks. Reading it allocates nothing.

/** Metres between two samples of a baked track. */
export const STEP = 4;

export type Spot = {
	x: number;
	y: number;
	z: number;
	/** Direction of travel, one metre long. */
	dx: number;
	dy: number;
	dz: number;
	/** How far the track leans into the curve, radians, positive to the right. */
	lean: number;
};
export const spot = (): Spot => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, lean: 0 });

export class Line {
	readonly length: number;
	private readonly last: number;

	/** Four numbers a sample: x, y, z in metres and the lean. */
	constructor(readonly data: Float32Array) {
		this.last = data.length / 4 - 1;
		this.length = this.last * STEP;
	}

	/** The place `at` metres from the start; past the ends the track goes on straight. */
	read(at: number, out: Spot): Spot {
		const { data, last } = this;
		const inside = Math.min(Math.max(at, 0), this.length - 1e-3);
		const u = inside / STEP;
		const i = Math.min(Math.floor(u), last - 1);
		const t = u - i;
		const p0 = Math.max(i - 1, 0) * 4;
		const p1 = i * 4;
		const p2 = p1 + 4;
		const p3 = Math.min(i + 2, last) * 4;
		const t2 = t * t;
		const t3 = t2 * t;
		const a = -0.5 * t3 + t2 - 0.5 * t;
		const b = 1.5 * t3 - 2.5 * t2 + 1;
		const c = -1.5 * t3 + 2 * t2 + 0.5 * t;
		const d = 0.5 * t3 - 0.5 * t2;
		const e = -1.5 * t2 + 2 * t - 0.5;
		const f = 4.5 * t2 - 5 * t;
		const g = -4.5 * t2 + 4 * t + 0.5;
		const h = 1.5 * t2 - t;
		const x = data[p0]! * a + data[p1]! * b + data[p2]! * c + data[p3]! * d;
		const y = data[p0 + 1]! * a + data[p1 + 1]! * b + data[p2 + 1]! * c + data[p3 + 1]! * d;
		const z = data[p0 + 2]! * a + data[p1 + 2]! * b + data[p2 + 2]! * c + data[p3 + 2]! * d;
		const dx = data[p0]! * e + data[p1]! * f + data[p2]! * g + data[p3]! * h;
		const dy = data[p0 + 1]! * e + data[p1 + 1]! * f + data[p2 + 1]! * g + data[p3 + 1]! * h;
		const dz = data[p0 + 2]! * e + data[p1 + 2]! * f + data[p2 + 2]! * g + data[p3 + 2]! * h;
		const l = Math.hypot(dx, dy, dz) || 1;
		const past = at - inside;
		out.dx = dx / l;
		out.dy = dy / l;
		out.dz = dz / l;
		out.x = x + out.dx * past;
		out.y = y + out.dy * past;
		out.z = z + out.dz * past;
		out.lean = data[p1 + 3]! * (1 - t) + data[p2 + 3]! * t;
		return out;
	}

	/** The nearest place on the track seen from above: how far off it is, and to which side. */
	nearest(x: number, z: number): { at: number; off: number; right: boolean } {
		const { data, last } = this;
		let best = { at: 0, off: Infinity, right: true };
		for (let i = 0; i < last; i++) {
			const [ax, az, bx, bz] = [data[i * 4]!, data[i * 4 + 2]!, data[i * 4 + 4]!, data[i * 4 + 6]!];
			const [dx, dz] = [bx - ax, bz - az];
			const t = Math.min(
				Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0),
				1
			);
			const [ox, oz] = [x - ax - dx * t, z - az - dz * t];
			const off = Math.hypot(ox, oz);
			// x runs east and z south, so right of a heading (dx, dz) is (-dz, dx).
			if (off < best.off) best = { at: (i + t) * STEP, off, right: ox * -dz + oz * dx > 0 };
		}
		return best;
	}
}
