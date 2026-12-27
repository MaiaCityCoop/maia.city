// 1568-1600: a barrel vault 66 m long over a sunken floor, painted all over, with antique busts
// along both sides. The hall runs along the court with the fountain; where its door is on the map
// has still to be settled.
// A stub so far: the place and the outline follow the building on the map, nothing is built yet.
// Without its baked light (assets/room-antiquarium.bin) the door stays shut in the city.
import type { Room } from '../contract';

export const room: Room = {
	name: 'antiquarium',
	title: 'Antiquarium of the Residence',
	place: { door: [270.9, -345.3], heading: 240.7, rise: 0.2 },
	outline: [
		[4.4, -0.9],
		[4.4, -11.4],
		[-59.2, -11.4],
		[-59.2, -0.9]
	],
	height: 9,
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 2, h: 3.4, head: 'round', deep: 0.9, porch: 2.5 }],
	windows: [],
	lamps: [],
	build() {}
};
