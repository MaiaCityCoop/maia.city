// The rowing boat of the hire: a bench for whoever rows, looking back, and the seat in the stern
// for a guest, looking ahead at them. One gets in over the stern from the jetty, or over the side
// at the bank. Measures from play/boats/model: 4.3 m long, 1.45 m wide, benches just over the water.
import type { Place, Room, Way } from '../offer';
import type { Hull } from './water/hull';

/** From a bench to the eyes of whoever sits on it. */
const EYES = 0.79;

const rower: Place = {
	...{ at: [0, 0.15, -0.16], face: Math.PI, sit: true, eye: EYES, turn: 2.2 }
};
const guest: Place = { at: [0, 0.13, -1.66], face: 0, sit: true, eye: EYES, turn: 2.4 };
const bow: Place = { at: [0, 0.17, 0.98], face: Math.PI, sit: true, eye: EYES, turn: 2.2 };

const ways = (to: number): Way[] => [
	{ ...{ at: [0, 0.44, -2.18], wide: 1.1, side: 1, turn: Math.PI }, to, takes: 2.6, reach: 1.15 },
	{ ...{ at: [0.6, 0.4, -1.45], wide: 0.9, side: 1 }, to, takes: 2.6, reach: 1.15 },
	{ ...{ at: [-0.6, 0.4, -1.45], wide: 0.9, side: -1 }, to, takes: 2.6, reach: 1.15 },
	// Over the bow it is a longer way, past whoever rows.
	{ ...{ at: [0, 0.66, 2.2], wide: 0.8, side: 1, turn: 0 }, to, takes: 3.6, reach: 1.15 }
];

const room = (doors: Way[], seats: Place[]): Room => ({
	...{ length: 4.3, width: 1.46, height: 0.75, doors, seats },
	floor: { half: 0.4, back: -1.9, front: 1.6, up: 0, ceiling: 4 },
	open: { front: false, back: false }
});

export const rowboat: Hull = {
	kind: 'rowboat',
	/** With somebody at the oars one sits in the stern; alone one takes the oars. */
	crewed: room(ways(1), [rower, guest, bow]),
	alone: room(ways(0), [{ ...rower, works: true }, guest, bow]),
	half: 1.5,
	wide: 0.76,
	// 150 kg of oak, two people, and the water that comes along.
	mass: 340,
	spin: 460,
	// 1.15 m/s at 25 strokes a minute: a Sunday's pace.
	drag: 38,
	turn: 215,
	push: 188,
	twist: 380,
	beat: 2.35
};
