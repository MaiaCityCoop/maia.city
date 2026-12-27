// The hall church of 1468-1494: 109 m long and 40 m wide outside, 22 octagonal pillars, vaults at
// about 22 m. One comes in between the towers, under the organ.
// A stub so far: the place and the outline follow the building on the map, nothing is built yet.
// Without its baked light (assets/room-frauenkirche.bin) the door stays shut in the city.
import type { Room } from '../contract';

export const room: Room = {
	name: 'frauenkirche',
	title: 'Frauenkirche',
	place: { door: [-194.15, -129.64], heading: 89.16, rise: 0.15 },
	outline: [
		[-3.6, -1.3],
		[-3.6, -14.9],
		[-18.8, -14.9],
		[-18.8, -87.2],
		[-14.1, -99],
		[-5.5, -105.9],
		[5.5, -105.9],
		[14.1, -99],
		[18.8, -87.2],
		[18.8, -14.9],
		[3.6, -14.9],
		[3.6, -1.3]
	],
	height: 22.5,
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 3.4, h: 4.7, head: 'flat', deep: 1.3, porch: 5 }],
	windows: [],
	lamps: [],
	build() {}
};
