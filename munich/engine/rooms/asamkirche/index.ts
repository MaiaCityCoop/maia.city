// The house church of the brothers Asam, 1733-1746: 28 m long, 8 m wide, two storeys and hidden
// light from above.
// A stub so far: the place and the outline follow the building on the map, nothing is built yet.
// Without its baked light (assets/room-asamkirche.bin) the door stays shut in the city.
import type { Room } from '../contract';

export const room: Room = {
	name: 'asamkirche',
	title: 'Asamkirche',
	place: { door: [-435.09, 254.66], heading: 328.24, rise: 0.35 },
	outline: [
		[4, -0.7],
		[-4.2, -0.7],
		[-6.4, -14.65],
		[-8.5, -22.05],
		[-10.2, -28.2],
		[-2.75, -30.8],
		[-2.7, -28.5],
		[-0.3, -26.7],
		[1.65, -17.8]
	],
	height: 18,
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 1.8, h: 4, head: 'round', deep: 0.7, porch: 2.5 }],
	windows: [],
	lamps: [],
	build() {}
};
