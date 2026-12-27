// 1583-1597: the largest barrel vault north of the Alps, 20 m wide and 28 m high, all white
// stucco. Two doors lead in; the origin is the one on the right.
// A stub so far: the place and the outline follow the building on the map, nothing is built yet.
// Without its baked light (assets/room-michaelskirche.bin) the door stays shut in the city.
import type { Room } from '../contract';

export const room: Room = {
	name: 'michaelskirche',
	title: 'St. Michael',
	place: { door: [-385.82, -130.4], heading: 18.6, rise: 0.4 },
	outline: [
		[10.5, -0.8],
		[-21.4, -0.8],
		[-21.3, -16.5],
		[-21.05, -46.4],
		[-21, -59.4],
		[-21.1, -74.8],
		[-16.75, -74.75],
		[-15.7, -82.6],
		[-9.2, -87.6],
		[0.4, -87.4],
		[6.3, -82.5],
		[7.9, -73.7],
		[10.75, -73.7],
		[10.7, -61]
	],
	height: 28.2,
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 2.6, h: 4.6, head: 'flat', deep: 0.8, porch: 2.5 }],
	windows: [],
	lamps: [],
	build() {}
};
