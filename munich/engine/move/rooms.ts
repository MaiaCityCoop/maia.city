// The rooms one can walk into, told the way a mover asks: floors by the height of the feet, and a
// ceiling for whoever flies in.
import type { HeightAt } from '../../city/height';
import type { Rooms } from '../rooms';
import type { Indoors } from './space';

type Asked = Pick<Rooms, 'floor' | 'free'>;

/** How high a room is, found by asking whether somebody at a height still belongs to it. */
function tall(rooms: Asked, x: number, z: number): number {
	let [low, high] = [0, 80];
	for (let i = 0; i < 12; i++) {
		const over = (low + high) / 2;
		if (rooms.floor(x, z, over) !== null) low = over;
		else high = over;
	}
	return low;
}

export function roomsOf(rooms: Asked, street: HeightAt): Indoors {
	// Above its vault a room has no say: there is the roof of the house.
	const here = (x: number, y: number, z: number) => {
		const floor = rooms.floor(x, z, y - street(x, z));
		return floor !== null && floor <= y + 0.6 ? floor : null;
	};
	return {
		floor: (x, y, z) => (rooms.free(x, z) === null ? null : here(x, y, z)),
		free: (x, y, z) => (here(x, y, z) === null ? null : rooms.free(x, z)),
		ceiling(x, _y, z) {
			const floor = rooms.floor(x, z);
			return floor === null ? null : street(x, z) + tall(rooms, x, z);
		}
	};
}
