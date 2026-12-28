// The vans of the police in front of the stadium: they stand there while a match is on, and on no
// other hour of the day. Where they stand and when is the stadium's business.
import { poseOf, VANS, watched } from '../stadium/plan/guard';
import { LAMPS, light, seatOf } from './drive';
import { type Fleet, LAMP } from './fleet';
import { sidesOf, town } from './look/beside';
import type { Shine } from './look/shine';

const SILVER = 0xc6cacd;

export class Guard {
	private readonly posts = VANS.map(poseOf);
	private readonly ids: number[];
	private known = false;

	/** `own` is the number of the first of them where every car at a kerb has a body for good. */
	constructor(
		private readonly fleet: Fleet,
		own?: number
	) {
		this.ids = this.posts.map((pose, i) => {
			const id = fleet.add('crew');
			fleet.dress(id, light(SILVER), 0, 11 + i * 7, own === undefined ? id : own + i);
			fleet.seats(id, ...seatOf('van'));
			fleet.place(id, pose);
			fleet.drive(id, LAMP.parked, i, i % 3 ? 0 : 0.2);
			return id;
		});
	}

	update(shine: Shine, hour: number, time: number): void {
		const here = watched(hour, time);
		this.posts.forEach((p, i) => {
			const id = this.ids[i]!;
			if (!here) return this.fleet.hide(id);
			if (this.fleet.show(id, p.x, p.y, p.z)) shine.put(p, LAMPS.van, LAMP.parked);
			if (town.walls && !this.known) this.fleet.beside(id, sidesOf(town.walls, p, [0, 0, 0, 0]));
		});
		if (here && town.walls) this.known = true;
	}
}
