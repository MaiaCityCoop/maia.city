// A car by thumb: the window goes down, one sits in front on the right, and it lets one out at the
// kerb. The same for the four bodies of the traffic's cars; only the heights differ.
import { MAKES } from '../../move/makes';
import { CAR } from '../../traffic/network/lanes';
import { type Kind, SIZE } from '../../traffic/sim/kinds';
import type { Body } from '../crowd';
import type { Room } from '../offer';
import { saddle, type Taker } from './taker';

/** Metres from the road to the seat's floor, and from the roof to the door's upper edge. */
const FLOOR = 0.26;
const FRAME = 0.1;

/** The seat beside the driver, and the door next to it. */
export function besideDriver(kind: Kind, width: number, takes: number): Room {
	const { length, height, eye } = MAKES[kind];
	const [left, up, ahead] = eye;
	return saddle(
		{ length, width, height },
		{ at: [-left, FLOOR, ahead], face: 0, sit: true, eye: up - FLOOR, turn: 2.2 },
		[
			{
				...{ at: [-width / 2, FLOOR, ahead + 0.18], wide: 1.02, side: -1 },
				...{ high: Math.min(height, 2.2) - FRAME - FLOOR, takes }
			}
		]
	);
}

export const onRoad = (kind: Kind, top = 60): Body => ({ ...SIZE[kind], use: CAR, top });

const rooms = new Map<Kind, Room>();
const once = (kind: Kind): Room => {
	let room = rooms.get(kind);
	if (!room) rooms.set(kind, (room = besideDriver(kind, SIZE[kind].width, 2.3)));
	return room;
};

export const car: Taker = {
	kind: 'car',
	from: ['compact', 'estate', 'suv', 'saloon'],
	willing: 0.38,
	opens: 1.5,
	settles: 1.4,
	leans: false,
	body: (kind) => onRoad(kind),
	room: once
};
