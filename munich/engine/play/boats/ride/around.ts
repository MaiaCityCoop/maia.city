// What a boat can bump into: the bank and the islands, the piers, and every other boat. The boats
// near by are listed once a frame; the rest is asked piece by piece of the hull.
import { HIRE, toBank } from '../../../lake/place';
import type { Float } from '../lake/float';
import type { Kind } from '../lake/boats';
import { type Around, HULLS, type Way } from './physics';

const MOST = 12;
/** Metres of bank under water a hull slides up before it holds. */
const SHELF = 0.12;
const way: Way = { gap: 0, nx: 0, nz: 0 };

export class Obstacles {
	/** Round pieces of other hulls: x, z, radius, and whose. */
	private readonly rounds = new Float32Array(MOST * 6 * 3);
	private readonly whose = new Int16Array(MOST * 6);
	private count = 0;
	/** How far the last step pushed into each listed boat: number, metres east, south. */
	readonly shoves: { id: number; x: number; z: number }[] = [];
	private shoved = 0;

	begin(): void {
		this.count = 0;
		this.shoved = 0;
	}

	/** Lists a boat near the player's. */
	add(id: number, kind: Kind, f: Float): void {
		const [sin, cos] = [Math.sin(f.yaw), Math.cos(f.yaw)];
		for (const [at, round] of HULLS[kind].touch) {
			if (this.count >= MOST * 6) return;
			const i = this.count++;
			this.rounds[i * 3] = f.x + sin * at;
			this.rounds[i * 3 + 1] = f.z - cos * at;
			this.rounds[i * 3 + 2] = round;
			this.whose[i] = id;
		}
	}

	readonly around: Around = (x, z, round, visit) => {
		this.bank(x, z, round, visit);
		this.piers(x, z, round, visit);
		for (let i = 0; i < this.count; i++) {
			const [dx, dz] = [x - this.rounds[i * 3]!, z - this.rounds[i * 3 + 1]!];
			const reach = round + this.rounds[i * 3 + 2]!;
			const d2 = dx * dx + dz * dz;
			if (d2 >= reach * reach) continue;
			const d = Math.sqrt(d2) || 1e-3;
			way.gap = d - reach;
			way.nx = dx / d;
			way.nz = dz / d;
			this.shove(this.whose[i]!, way);
			visit(way);
		}
	};

	/** The other boat gives way too, a little with every step. */
	private shove(id: number, w: Way): void {
		const much = Math.min(-w.gap, 0.1) * 0.02;
		for (let i = 0; i < this.shoved; i++) {
			const s = this.shoves[i]!;
			if (s.id !== id) continue;
			s.x -= w.nx * much;
			s.z -= w.nz * much;
			return;
		}
		const s = (this.shoves[this.shoved] ??= { id, x: 0, z: 0 });
		this.shoved++;
		s.id = id;
		s.x = -w.nx * much;
		s.z = -w.nz * much;
	}
	get touched(): number {
		return this.shoved;
	}

	private bank(x: number, z: number, round: number, visit: (way: Way) => void): void {
		const off = -toBank(x, z);
		if (off > round + 0.1) return;
		const e = 0.25;
		const nx = toBank(x - e, z) - toBank(x + e, z);
		const nz = toBank(x, z - e) - toBank(x, z + e);
		const d = Math.hypot(nx, nz) || 1;
		way.gap = off - round + SHELF;
		way.nx = nx / d;
		way.nz = nz / d;
		visit(way);
	}

	private piers(x: number, z: number, round: number, visit: (way: Way) => void): void {
		const reach = HIRE.width / 2 + round;
		for (const pier of HIRE.piers)
			for (let i = 0; i + 1 < pier.length; i++) {
				const [a, b] = [pier[i]!, pier[i + 1]!];
				const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
				const long = Math.hypot(dx, dz);
				const [ux, uz] = [dx / long, dz / long];
				const along = (x - a[0]) * ux + (z - a[1]) * uz;
				const across = -(x - a[0]) * uz + (z - a[1]) * ux;
				// A plank edge is straight: the nearest side pushes, not a round end.
				const [outA, outB] = [Math.max(-along, along - long), Math.abs(across) - HIRE.width / 2];
				if (outA > round || outB > round || reach <= 0) continue;
				if (outA > outB) {
					const s = along < 0 ? -1 : 1;
					way.gap = outA - round;
					way.nx = ux * s;
					way.nz = uz * s;
				} else {
					const s = across < 0 ? -1 : 1;
					way.gap = outB - round;
					way.nx = -uz * s;
					way.nz = ux * s;
				}
				visit(way);
			}
	}
}
