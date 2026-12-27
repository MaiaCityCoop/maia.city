// The oldest parish church: a baroque barrel vault over the gothic nave, and the high altar with
// St. Peter on his throne. One comes in under the tower.
// A stub so far: the place and the outline follow the building on the map, nothing is built yet.
// Without its baked light (assets/room-peterskirche.bin) the door stays shut in the city.
import type { Room } from '../contract';

export const room: Room = {
	name: 'peterskirche',
	title: 'St. Peter',
	place: { door: [2.48, 93.92], heading: 103.84, rise: 0.2 },
	outline: [
		[-1.7, -0.7],
		[-1.7, -8],
		[-13.6, -8],
		[-13.6, -52],
		[13.6, -52],
		[13.6, -8],
		[1.7, -8],
		[1.7, -0.7]
	],
	height: 24,
	doors: [{ at: [0, 0, 0], out: [0, 1], w: 2.5, h: 5, head: 'round', deep: 0.7, porch: 3 }],
	windows: [],
	lamps: [],
	build() {}
};
