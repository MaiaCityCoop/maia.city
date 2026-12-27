// The ground of the fair as a chequered sheet, a metre to a cell: what is taken, and by what. First
// the lanes and everything site.ts names are marked, then whoever comes gets the place if it is free.
import { BOOTHS, inTent, LANES, offField, RIDES, TENTS, toLane } from '../site';

const [A, B, W, H] = [-150, -575, 480, 815];
/** The ground between a ride and the street stays open for those who look on. */
export const before = (a: number, b: number): boolean =>
	a > 160 && RIDES.some((r) => a < r.a + r.half[0] && Math.abs(b - r.b) < r.half[1] + 3);
/** The foot of the statue's stairs: from there one looks over all of it. */
const kept = (a: number, b: number): boolean => a < -104 && Math.abs(b) < 60;

export class Plot {
	private readonly cells = new Uint8Array(W * H);

	/** Marks what nobody may stand on, some rows at a time. */
	*mark(): Generator<void> {
		for (let j = 0; j < H; j++) {
			if (j % 24 === 23) yield;
			const b = B + j + 0.5;
			const lanes = LANES.filter(
				({ from, to, wide }) =>
					b > Math.min(from[1], to[1]) - wide && b < Math.max(from[1], to[1]) + wide
			);
			const tents = TENTS.filter((t) => Math.abs(t.b - b) < t.wide / 2 + 1);
			for (let i = 0; i < W; i++) {
				const a = A + i + 0.5;
				if (
					Math.abs(a) < 22.5 ||
					lanes.some((lane) => toLane(lane, a, b) < lane.wide / 2 + 0.7) ||
					tents.some((t) => inTent(t, a, b, 1)) ||
					before(a, b) ||
					kept(a, b) ||
					offField(a, b) > -3
				)
					this.cells[j * W + i] = 1;
			}
		}
		for (const s of BOOTHS) {
			const [c, d] = [Math.cos(s.turn), Math.sin(s.turn)];
			const lies = Math.abs(d) > 0.7;
			this.fill(s.a - c * 1.6, s.b - d * 1.6, lies ? s.long / 2 : 3.2, lies ? 3.2 : s.long / 2);
		}
		for (const r of RIDES) this.fill(r.a, r.b, r.half[0] + 0.5, r.half[1] + 0.5);
	}

	private each(a: number, b: number, u: number, v: number, see: (cell: number) => boolean) {
		const [i0, i1] = [Math.floor(a - u - A), Math.floor(a + u - A)];
		const [j0, j1] = [Math.floor(b - v - B), Math.floor(b + v - B)];
		if (i0 < 0 || j0 < 0 || i1 >= W || j1 >= H) return false;
		// The rim first: there a thing meets most of what is in its way.
		for (const j of [j0, j1]) for (let i = i0; i <= i1; i++) if (!see(j * W + i)) return false;
		for (let j = j0 + 1; j < j1; j++)
			for (let i = i0; i <= i1; i++) if (!see(j * W + i)) return false;
		return true;
	}
	/** Whether the middle is free: asked first, for most places fail here. */
	open(a: number, b: number): boolean {
		return !this.cells[Math.floor(b - B) * W + Math.floor(a - A)];
	}
	/** Takes the place if all of it is free. */
	take(a: number, b: number, u: number, v: number): boolean {
		if (!this.each(a, b, u, v, (cell) => !this.cells[cell])) return false;
		this.fill(a, b, u, v);
		return true;
	}
	private fill(a: number, b: number, u: number, v: number): void {
		this.each(a, b, u, v, (cell) => {
			this.cells[cell] = 1;
			return true;
		});
	}
}
