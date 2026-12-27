// The beer hall on the ground floor, 1897: low painted vaults on thick pillars, long tables.
// A stub so far: the place and the outline follow the building on the map, nothing is built yet.
// Without its baked light (assets/room-hofbraeuhaus.bin) the door stays shut in the city.
import type { Room } from '../contract';

export const room: Room = {
	name: 'hofbraeuhaus',
	title: 'Hofbräuhaus, the Schwemme',
	place: { door: [319.53, -31.54], heading: 139.32, rise: 0.1 },
	outline: [
		[10.9, -0.8],
		[5.9, -27.8],
		[-12.5, -24.5],
		[-15.9, -23.9],
		[-11.5, -0.8]
	],
	height: 6,
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 2.6, h: 3.6, head: 'round', deep: 0.8, porch: 3 }],
	windows: [],
	lamps: [],
	build() {}
};
