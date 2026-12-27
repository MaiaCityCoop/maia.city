// Walks once through every tram and bus and looks at who is on board: is a seat left in each car,
// and does one ever walk through somebody.
import { board, rideOn, seatNear } from '../aboard';
import { fellowsOf } from '../fellows';
import type { Rides } from '../ride';
import { newWish } from '../wish';

export function company(own: Rides, time: number) {
	const list: Parameters<Rides['near']>[5] = [];
	own.to(time, 17);
	const n = own.near(time, 0, 0, 0, 3000, list);
	const seen = { cars: 0, people: 0, full: 0, near: Infinity };
	for (const ride of list.slice(0, n)) {
		const r = board(ride, 0, 0, 0, time);
		r.yaw = Math.PI;
		for (let k = 0; k < ride.cabins.length; k++) {
			seen.cars++;
			seen.people += fellowsOf(ride, k).length;
			if (seatNear({ ...r, body: k }) === -1) seen.full++;
		}
		// Straight to the back along the wall where they stand.
		for (let i = 0; i < 40 * 60; i++) {
			rideOn(r, { ...newWish(), ahead: 1, side: 0.12 }, 1 / 60, time);
			for (const f of fellowsOf(ride, r.body))
				if (f.stands)
					seen.near = Math.min(seen.near, Math.hypot(f.left - r.left, f.ahead - r.ahead));
		}
	}
	return { ...seen, share: seen.people / seen.cars };
}
