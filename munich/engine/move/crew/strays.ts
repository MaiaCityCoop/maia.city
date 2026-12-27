// Whoever is on the pavement when the tram or the bus drives off walks on there, and does not
// drive along with it or vanish. They keep the place their vehicle stood at as their frame.
import { inward, newPose, outward, type Pose, type Ride } from '../ride';
import { along, leaves, longOf, type Move, newMove, type Point, type Way } from './walks';
import type { Fellow } from './who';

type Stray = { who: Fellow; way: Way; from: number };

const pose = newPose();
const spot = { x: 0, y: 0, z: 0 };
const move = newMove();

export class Strays {
	/** Where the front body stood. */
	readonly frame: Pose = newPose();
	list: Stray[] = [];

	/** A vehicle stands at a stop: from here on this is the frame. Those of the last one are gone. */
	stands(ride: Ride, time: number): void {
		this.list = [];
		ride.pose(time, 0, this.frame);
	}

	/** Somebody of a body who is at `at` goes on to the end of their way. */
	take(ride: Ride, body: number, who: Fellow, way: Way, at: Point, time: number): void {
		if (!ride.pose(time, body, pose)) return;
		const { path, outside } = way;
		const turn = along(path, outside);
		const rest = [at, ...(Math.abs(at[0]) < Math.abs(turn[0]) - 0.1 ? [turn] : []), path.at(-1)!];
		const own = rest.map(([left, up, ahead]): Point => {
			outward(pose, left, up, ahead, spot);
			const { x, y, z } = inward(this.frame, spot.x, spot.y, spot.z, spot);
			return [x, y, z];
		});
		this.list.push({ who, way: { ...way, path: own, sits: false, waits: 0 }, from: time });
	}

	/** Where one of them is now; false once they are at the end of their way. */
	at({ way, from }: Stray, time: number): Move | null {
		if (time < from || longOf(way.path) < 0.1) return null;
		leaves(way, from, from, time, move);
		return move.there ? move : null;
	}

	/** Forgets whoever is gone. */
	to(time: number): void {
		if (this.list.length) this.list = this.list.filter((s) => this.at(s, time));
	}
}
