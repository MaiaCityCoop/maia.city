// What people have left on the pavement beside the parked cars: bicycles on their stands, rented
// scooters, motor scooters. A guess, but one that every street of the inner city bears out.
import type { Walls } from '../../city/outlines';
import { light } from './drive';
import type { Fleet } from './fleet';
import { type Sides, sidesOf } from './look/beside';
import { LAMP } from './look/material';
import { PLATE_COUNT } from './look/paper';
import type { Shine } from './look/shine';
import type { Model } from './models/library';
import { KERB } from './network/paths';
import { chance, SIZE, STANDS } from './sim/kinds';
import type { Place } from './parked';
import type { Pose } from './sim/pose';

export type Stand = Pose & { model: Model; lean: number; seed: number };

/** Length, width, lamp heights: enough for the soft shadow underneath. */
export const SPOTS: Partial<Record<Model, number[]>> = {
	'bike left': [1.8, 0.35, 0.88, 0.62, 0.01],
	kick: [1.1, 0.25, 0.9, 0.3, 0.01],
	scooter: [1.8, 0.5, 1, 0.6, 0.01]
};
const FRAMES = [0x15171a, 0x1c2f4a, 0x5c1015, 0x8f959a, 0x1f3b2c, 0xc9c6bc, 0x0d0e10, 0x3d6284];
const SCOOTERS = [0x7a1014, 0xdadcdc, 0x0c0d0f, 0x35566b, 0xa9b7a4, 0x53585d];
const RENTED = [0x2b2d30, 0x2b2d30, 0x18a56b, 0xd9d9d6];
const pick = (list: number[], share: number) => list[Math.floor(share * list.length)]!;

/** Beside about every fifth car, where the pavement is wide enough to walk past. */
export function standsBeside(places: readonly Place[], walls: Pick<Walls, 'roof'>): Stand[] {
	const out: Stand[] = [];
	const sides: Sides = [0, 0, 0, 0];
	for (const p of places) {
		if (chance(p.seed, 91) > 0.2 || out.length > STANDS - 5) continue;
		sidesOf(walls, p, sides);
		// The kerb is on the side where the houses are nearer.
		const kerb = sides[0] < sides[1] ? 1 : -1;
		const half = SIZE[p.kind].width / 2;
		if (sides[kerb > 0 ? 0 : 1] < half + 2.6) continue;
		const what = chance(p.seed, 92);
		const model: Model = what < 0.6 ? 'bike left' : what < 0.82 ? 'kick' : 'scooter';
		const many = model === 'bike left' ? 1 + Math.floor(chance(p.seed, 93) * 3) : 1;
		for (let i = 0; i < many; i++) {
			const seed = p.seed * 7 + i;
			const across = kerb * (half + 0.72 + chance(seed, 94) * 0.18);
			const along = (chance(p.seed, 95) - 0.5) * 2 + i * (0.55 + chance(seed, 96) * 0.2);
			// Bicycles stand slanting to the kerb, the others along it, none quite like its neighbour.
			const slant = model === 'bike left' ? 0.9 : 0.12;
			const turn =
				kerb * slant + (chance(seed, 97) - 0.5) * 0.3 + (chance(seed, 98) < 0.5 ? 0 : Math.PI);
			const [c, s] = [Math.cos(turn), Math.sin(turn)];
			out.push({
				x: p.x + p.fz * across + p.fx * along,
				y: p.y + KERB + 0.01,
				z: p.z - p.fx * across + p.fz * along,
				fx: p.fx * c + p.fz * s,
				fy: 0,
				fz: p.fz * c - p.fx * s,
				...{ steer: (chance(seed, 99) - 0.35) * 0.9, lean: 0.09, model, seed }
			});
		}
	}
	return out;
}

/** Gives a body of the fleet the looks of what somebody has left there. */
export function leave(fleet: Fleet, id: number, s: Stand): void {
	const share = chance(s.seed, 31);
	const from = s.model === 'kick' ? RENTED : s.model === 'scooter' ? SCOOTERS : FRAMES;
	fleet.dress(id, light(pick(from, share)), 0, Math.floor(chance(s.seed, 32) * PLATE_COUNT));
	fleet.place(id, s, s.lean);
	fleet.drive(id, LAMP.parked, share * 6, s.steer);
}
/** Metres up to which they are drawn. */
export const SHOWN = 160;

export class Stands {
	private readonly ids: number[];

	constructor(
		private readonly list: Stand[],
		private readonly fleet: Fleet
	) {
		this.ids = list.map((s) => {
			const id = fleet.add(s.model);
			leave(fleet, id, s);
			return id;
		});
	}

	update(shine: Shine): void {
		for (let i = 0; i < this.ids.length; i++) {
			const s = this.list[i]!;
			if (!this.fleet.close(s, SHOWN)) this.fleet.hide(this.ids[i]!);
			else if (this.fleet.show(this.ids[i]!, s.x, s.y, s.z))
				shine.put(s, SPOTS[s.model]!, LAMP.parked);
		}
	}
}
