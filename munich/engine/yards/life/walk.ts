// Leads the walker along a line, as somebody does who knows the way: eyes a little ahead, slower
// round a corner. It only wishes, as a hand on the keys would, so walls stop it as they stop anybody.
import type { Pt } from '../../../city/geo';
import { swing, type Wish } from '../../move/wish';

export type Eyes = { x: number; z: number; yaw: number };
/** Metres ahead on the line that the eyes are on, and radians a second the head turns at most. */
const [AHEAD, TURNS] = [0.8, 4] as const;

export class Led {
	private at = 0;
	constructor(private readonly line: readonly Pt[]) {}

	/** Whether the end of the line is reached. */
	get there(): boolean {
		return this.at >= this.line.length;
	}

	/** Metres left to the point the eyes are on. */
	private far({ x, z }: Eyes): number {
		const p = this.line[Math.min(this.at, this.line.length - 1)]!;
		return Math.hypot(p[0] - x, p[1] - z);
	}

	/** What one would press now. */
	wish(w: Eyes, dt: number, out: Pick<Wish, 'ahead' | 'turn'>): void {
		const last = this.line.length - 1;
		while (this.at < last && this.far(w) < AHEAD) this.at++;
		if (this.at >= last && this.far(w) < 0.35) this.at = last + 1;
		if (this.there) {
			out.ahead = out.turn = 0;
			return;
		}
		const p = this.line[this.at]!;
		const off = swing(w.yaw, Math.atan2(p[0] - w.x, w.z - p[1]));
		out.turn = Math.max(Math.min(off, TURNS * dt), -TURNS * dt);
		out.ahead = Math.max(Math.cos(off), 0) ** 2;
	}
}
