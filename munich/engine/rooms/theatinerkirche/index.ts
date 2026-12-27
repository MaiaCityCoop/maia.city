// 1663-1768, all white stucco: a barrel vault 15.5 m wide, chapels on both sides, and the dome
// over the crossing, open up to 66 m.
// A stub so far: the place and the outline follow the building on the map, nothing is built yet.
// Without its baked light (assets/room-theatinerkirche.bin) the door stays shut in the city.
import type { Room } from '../contract';

export const room: Room = {
	name: 'theatinerkirche',
	title: 'Theatinerkirche',
	place: { door: [115.42, -511.3], heading: 285.1, rise: 0.5 },
	outline: [
		[-15, -2],
		[-15, -32.8],
		[-18.8, -32.8],
		[-18.8, -54.4],
		[-15, -54.4],
		[-15, -63.4],
		[-9.4, -63.4],
		[-8.2, -69.2],
		[-4.7, -73],
		[0, -73.9],
		[4.7, -73],
		[8.2, -69.2],
		[9.4, -63.4],
		[13.8, -63.4],
		[13.8, -54.4],
		[19, -54.4],
		[19, -32.8],
		[14.8, -32.8],
		[14.8, -2]
	],
	height: 66,
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 3.5, h: 7, head: 'round', deep: 2, porch: 3 }],
	windows: [],
	lamps: [],
	build() {}
};
