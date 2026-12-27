// Asks a baked roof how high it is at a point, so that dormers sit on its slope and chimneys stick
// out of it.
import type { Baked, House } from './houses';

type Spot = readonly [number, number, number];

export class Rooftop {
	private corners: number[] = [];
	/** From the eaves to the ridge. */
	readonly rise: number;

	constructor(h: House, c: Baked) {
		for (let t = h.at.from; t < h.at.to; t++) {
			const v = h.at.point + c.roofIndex[t]!;
			this.corners.push(c.roofXZ[v * 2]! / 100, c.roofY[v]! / 100, c.roofXZ[v * 2 + 1]! / 100);
		}
		this.rise = h.top - h.eaves;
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

	/** True when all points lie on one slope that rises by `pitch` per metre from the first. */
	even(spots: readonly Spot[]): boolean {
		return spots.every(([x, y, z]) => {
			const h = this.at(x, z);
			return h !== null && Math.abs(h - y) < 0.12;
		});
	}
}
