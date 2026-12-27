// The way one came in. Under a roof the one zoom cannot simply rise, so scrolling out pulls the
// eye back along one's own steps, up the stairs and out of the door, and only then into the sky.
import { swing } from './wish';

const APART = 0.5;
const MOST = 4096;
/** Crumbs that are looked at before the next corner. */
const AHEAD = 7;

export class Crumbs {
	private readonly at = new Float32Array(MOST * 3);
	count = 0;

	clear(): void {
		this.count = 0;
	}

	/** A copy of the places kept, three numbers each. */
	steps(): Float32Array {
		return this.at.slice(0, this.count * 3);
	}

	/** Remembers a place if it is a step away from the last one. */
	drop(x: number, y: number, z: number): void {
		const { at, count } = this;
		const k = (count - 1) * 3;
		if (count && Math.hypot(at[k]! - x, at[k + 1]! - y, at[k + 2]! - z) < APART) return;
		if (count === MOST) {
			at.copyWithin(3, 6);
			this.count--;
		}
		at.set([x, y, z], this.count * 3);
		this.count++;
	}

	/** The sharpest corner on the next metres back, in radians. */
	bend(p: { x: number; z: number }): number {
		const { at, count } = this;
		let [x, z, was, most] = [p.x, p.z, Number.NaN, 0];
		for (let i = count - 1; i >= Math.max(count - AHEAD, 0); i--) {
			const [dx, dz] = [at[i * 3]! - x, at[i * 3 + 2]! - z];
			if (Math.hypot(dx, dz) < 0.2) continue;
			const way = Math.atan2(dx, dz);
			if (!Number.isNaN(was)) most = Math.max(most, Math.abs(swing(was, way)));
			was = way;
			[x, z] = [at[i * 3]!, at[i * 3 + 2]!];
		}
		return most;
	}

	/** Moves `p` back by `way` metres along the steps; false once there are none left. */
	back(p: { x: number; y: number; z: number }, way: number): boolean {
		let left = way;
		while (this.count > 0) {
			const k = (this.count - 1) * 3;
			const [x, y, z] = [this.at[k]!, this.at[k + 1]!, this.at[k + 2]!];
			const d = Math.hypot(x - p.x, y - p.y, z - p.z);
			if (d > left) {
				p.x += ((x - p.x) / d) * left;
				p.y += ((y - p.y) / d) * left;
				p.z += ((z - p.z) / d) * left;
				return true;
			}
			[p.x, p.y, p.z] = [x, y, z];
			left -= d;
			this.count--;
		}
		return false;
	}
}
