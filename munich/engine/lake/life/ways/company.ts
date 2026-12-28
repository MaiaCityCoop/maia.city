// Whoever else is about while a flock finds its way: the trunks, benches and posts of the shore, and
// the flocks that have found theirs already. A bird goes round a trunk and gives way to a goose.
import type { Member } from './flock';
import { PER_SAMPLE, SAMPLES, STEP } from './track';

/** Something that stands there, by its middle and the metres from there to its edge. */
export type Fixed = { x: number; z: number; r: number };
type Walking = { member: Member; at: Float32Array };
type Place = { x: number; z: number };
type Box = readonly [number, number, number, number];

/** The share of its room that is the bird itself: there nobody else can be. */
export const BODY = 0.62;
/** The same towards something that does not move, and metres before it at which it turns aside. */
const [BESIDE, AHEAD] = [0.42, 0.7] as const;
/** Metres over the ground from which on a bird is in the air and in nobody's way. */
const ALOFT = 0.3;

/** Those of them one flock can meet. */
export type Near = { fixed: readonly Fixed[]; others: readonly Walking[] };

export class Company {
	private readonly flocks = new Map<string, { box: Box; birds: Walking[] }>();

	constructor(
		private readonly fixed: readonly Fixed[],
		private readonly height: (x: number, z: number) => number,
		private readonly level: number
	) {}

	/** Everybody a flock can meet in a box: only those who were noted before it was. */
	near(name: string, [x0, z0, x1, z1]: Box): Near {
		const others: Walking[] = [];
		for (const [other, { box, birds }] of this.flocks) {
			if (other === name) break;
			if (box[0] < x1 && box[2] > x0 && box[1] < z1 && box[3] > z0) others.push(...birds);
		}
		const fixed = this.fixed.filter((f) => f.x > x0 && f.x < x1 && f.z > z0 && f.z < z1);
		return { fixed, others };
	}

	note(name: string, box: Box, members: readonly Member[], ways: readonly Float32Array[]): void {
		const birds = members.map((member, i) => ({ member, at: ways[i]! }));
		this.flocks.set(name, { box, birds });
	}

	/** Every flock has found its way. */
	forget(): void {
		this.flocks.clear();
	}

	/** Moves a bird out of whatever it stands in, at most `most` metres; it alone gives way. */
	part({ fixed, others }: Near, p: Place, { room }: Member, time: number, most: number): void {
		const aside = (x: number, z: number, least: number) => {
			const dx = p.x - x;
			const dz = p.z - z;
			if (dx * dx + dz * dz >= least * least) return;
			const d = Math.hypot(dx, dz) || 0.01;
			const go = Math.min(least - d, most) / d;
			p.x += dx * go;
			p.z += dz * go;
		};
		const k = (Math.floor(time / STEP + 1e-6) % SAMPLES) * PER_SAMPLE;
		for (const { member, at } of others) {
			const [x, z] = [at[k]!, at[k + 1]!];
			if (Math.abs(x - p.x) > 2 || Math.abs(z - p.z) > 2) continue;
			if (at[k + 2]! > Math.max(this.height(x, z), this.level) + ALOFT) continue;
			aside(x, z, ((room + member.room) / 2) * BODY);
		}
		for (const { x, z, r } of fixed) aside(x, z, r + room * BESIDE);
	}
}

/** Bends a wish round what stands in its way: a little back and mostly past it. */
export function round(fixed: readonly Fixed[], p: Place, room: number, wish: number[]): void {
	for (const { x, z, r } of fixed) {
		const dx = p.x - x;
		const dz = p.z - z;
		const reach = r + room * BESIDE + AHEAD;
		if (dx * dx + dz * dz > reach * reach) continue;
		const d = Math.hypot(dx, dz) || 0.01;
		const [nx, nz] = [dx / d, dz / d];
		const into = -(wish[0]! * nx + wish[1]! * nz);
		if (into <= 0) continue;
		const near = Math.min((reach - d) / AHEAD, 1);
		const side = wish[0]! * -nz + wish[1]! * nx < 0 ? -1 : 1;
		wish[0]! += (nx + -nz * side) * into * near;
		wish[1]! += (nz + nx * side) * into * near;
	}
}
