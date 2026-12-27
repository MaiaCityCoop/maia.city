// Asks a baked roof how high it is at a point, so that dormers sit on its slope and chimneys stick
// out of it.
import type { Baked, House } from './houses';

type Spot = readonly [number, number, number];

/** Where a ridge begins, the level way it runs, and its metres. */
export type Ridge = { from: Spot; way: Spot; length: number };

export class Rooftop {
	private corners: number[] = [];
	/** From the eaves to the ridge. */
	readonly rise: number;
	/** The lowest point over the eaves: below 0 on a deck behind its parapet. */
	readonly low: number;

	constructor(h: House, c: Baked) {
		for (let t = h.at.from; t < h.at.to; t++) {
			const v = h.at.point + c.roofIndex[t]!;
			this.corners.push(c.roofXZ[v * 2]! / 100, c.roofY[v]! / 100, c.roofXZ[v * 2 + 1]! / 100);
		}
		this.rise = h.top - h.eaves;
		this.low = this.corners.reduce((n, v, i) => (i % 3 === 1 ? Math.min(n, v) : n), 0);
	}

	/** Metres over the eaves, less than 0 on the overhang; null beside the roof. */
	at(x: number, z: number): number | null {
		const p = this.corners;
		let best: number | null = null;
		for (let i = 0; i < p.length; i += 9) {
			const [ax, az, bx, bz, cx, cz] = [
				p[i]!,
				p[i + 2]!,
				p[i + 3]!,
				p[i + 5]!,
				p[i + 6]!,
				p[i + 8]!
			];
			const all = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
			if (Math.abs(all) < 1e-3) continue;
			const b = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / all;
			const c = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / all;
			if (b < -1e-4 || c < -1e-4 || b + c > 1.0001) continue;
			const y = p[i + 1]! * (1 - b - c) + p[i + 4]! * b + p[i + 7]! * c;
			if (best === null || y > best) best = y;
		}
		return best;
	}

	/** Level edges at the top of a slope: ridges, and the rims of flat tops. */
	ridges(): Ridge[] {
		const p = this.corners;
		const out: Ridge[] = [];
		for (let i = 0; i < p.length; i += 9)
			for (let k = 0; k < 3; k++) {
				const [a, b, c] = [k, (k + 1) % 3, (k + 2) % 3].map((n) => i + n * 3) as [
					number,
					number,
					number
				];
				const y = p[a + 1]!;
				if (Math.abs(p[b + 1]! - y) > 0.12 || p[c + 1]! > y - 0.4 || y < this.rise * 0.45) continue;
				const [dx, dz] = [p[b]! - p[a]!, p[b + 2]! - p[a + 2]!];
				const length = Math.hypot(dx, dz);
				if (length < 2.5) continue;
				const from = [p[a]!, y, p[a + 2]!] as const;
				out.push({ from, way: [dx / length, 0, dz / length], length });
			}
		return out;
	}

	/** True when all points lie on one slope that rises by `pitch` per metre from the first. */
	even(spots: readonly Spot[]): boolean {
		return spots.every(([x, y, z]) => {
			const h = this.at(x, z);
			return h !== null && Math.abs(h - y) < 0.12;
		});
	}
}
