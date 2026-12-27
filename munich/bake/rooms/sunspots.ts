// The spots of sunlight on floor and walls light a room more than anything else in it, but they
// are small: rays sent out at random miss most of them, and the walls turn blotchy. So the spots
// are found from the sun's side, through the windows, and asked for by themselves.
import { chance } from './dice';
import type { Add } from './direct';
import type { Soup } from './mesh';
import { FIRST_SUN, type Lights } from './scene';
import type { Tree } from './tree';

/** Numbers per spot: place, the way it faces, its area, and the light it sends out. */
const SIZE = 10;

export class Sunspots {
	private readonly lists: Float64Array[];
	private weights = new Float64Array(0);

	constructor(
		{ panes, suns }: Lights,
		{ normals, albedo }: Soup,
		tree: Tree,
		private readonly rays: number
	) {
		this.lists = suns.map(([x, y, z]) => {
			const spots: number[] = [];
			for (const { points, out, area, tint, veil } of panes) {
				const leaves = x * out[0] + z * out[2];
				if (leaves <= 0.02) continue;
				const many = points.length / 3;
				for (let i = 0; i < points.length; i += 3) {
					// From just inside the glass, the way the light goes.
					const [a, b, c] = [
						points[i]! - out[0] * 0.02,
						points[i + 1]!,
						points[i + 2]! - out[2] * 0.02
					];
					const t = tree.nearest(a, b, c, -x, -y, -z, 1e4);
					if (t < 0) continue;
					const n = [normals[t * 3]!, normals[t * 3 + 1]!, normals[t * 3 + 2]!];
					const facing = n[0]! * x + n[1]! * y + n[2]! * z;
					if (facing <= 0.02) continue;
					const f = tree.far - 0.01;
					const sends = (k: number) =>
						(tint[k]! * (1 - veil) * facing * albedo[t * 3 + k]!) / Math.PI;
					spots.push(a - x * f, b - y * f, c - z * f, n[0]!, n[1]!, n[2]!);
					spots.push((area * leaves) / many / facing, sends(0), sends(1), sends(2));
				}
			}
			return new Float64Array(spots);
		});
		this.weights = new Float64Array(Math.max(...this.lists.map((l) => l.length / SIZE), 1));
	}

	/** Light of the spots at a point in the air: those that count most there are asked. */
	shine(tree: Tree, p: ArrayLike<number>, seed: number, add: Add): void {
		const { weights, rays } = this;
		this.lists.forEach((spots, s) => {
			const many = spots.length / SIZE;
			let all = 0;
			for (let i = 0; i < many; i++) all += weights[i] = this.much(spots, i * SIZE, p);
			if (all <= 0) return;
			// Evenly spaced steps through the sum of all weights: a strong spot is met often.
			const step = all / rays;
			let next = step * chance(seed, s + 41);
			let sum = 0;
			for (let i = 0; i < many; i++) {
				sum += weights[i]!;
				if (sum <= next) continue;
				const times = Math.floor((sum - next) / step) + 1;
				next += times * step;
				const at = i * SIZE;
				const [dx, dy, dz] = [spots[at]! - p[0]!, spots[at + 1]! - p[1]!, spots[at + 2]! - p[2]!];
				const far = Math.hypot(dx, dy, dz);
				if (far < 1e-3) continue;
				const [x, y, z] = [dx / far, dy / far, dz / far];
				if (tree.blocked(p[0]!, p[1]!, p[2]!, x, y, z, far - 0.02)) continue;
				const sends = spots[at + 7]! + spots[at + 8]! + spots[at + 9]!;
				const k = (times * step) / Math.max(sends, 1e-9);
				add(FIRST_SUN + s, spots[at + 7]! * k, spots[at + 8]! * k, spots[at + 9]! * k, x, y, z);
			}
		});
	}

	/** What a spot sends to a point if nothing stands between them. */
	private much(spots: Float64Array, at: number, p: ArrayLike<number>): number {
		const [dx, dy, dz] = [p[0]! - spots[at]!, p[1]! - spots[at + 1]!, p[2]! - spots[at + 2]!];
		const area = spots[at + 6]!;
		const far2 = dx * dx + dy * dy + dz * dz;
		const facing = dx * spots[at + 3]! + dy * spots[at + 4]! + dz * spots[at + 5]!;
		if (facing <= 0) return 0;
		// Near by, a spot fills no more of the view than its own size allows.
		const solid = (area * facing) / Math.sqrt(far2) / (far2 + area * 0.5);
		return solid * (spots[at + 7]! + spots[at + 8]! + spots[at + 9]!);
	}
}
