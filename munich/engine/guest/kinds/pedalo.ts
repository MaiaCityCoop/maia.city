// The pedal boat of the hire: two seats side by side with pedals before them, a paddle wheel
// between, a tiller, and a low bench behind that looks back. It lies nose to the quay, so one gets
// in over the bow or the side. Measures from play/boats/model: 3.6 m long, 1.6 m wide.
import type { Place, Room, Way } from '../offer';
import type { Hull } from './water/hull';

const EYES = 0.78;
const front = (side: 1 | -1, works: boolean): Place => ({
	...{ at: [side * 0.44, 0.37, -0.42], face: 0, sit: true, eye: EYES, turn: 2.5, works }
});
const back = (side: 1 | -1): Place => ({
	...{ at: [side * 0.36, 0.31, -1.08], face: Math.PI, sit: true, eye: EYES, turn: 2.5 }
});

/** The free front seat is on the right when somebody else pedals. */
const ways = (): Way[] => [
	{ ...{ at: [0, 0.42, 1.82], wide: 1.1, side: 1, turn: 0 }, to: 0, takes: 2.8, reach: 1.15 },
	{ ...{ at: [0.8, 0.4, -0.2], wide: 1, side: 1 }, to: 0, takes: 2.4, reach: 1.15 },
	{ ...{ at: [-0.8, 0.4, -0.2], wide: 1, side: -1 }, to: 0, takes: 2.4, reach: 1.15 }
];

const room = (seats: Place[]): Room => ({
	...{ length: 3.6, width: 1.6, height: 0.8, doors: ways(), seats },
	floor: { half: 0.4, back: -1.5, front: 1.5, up: 0.3, ceiling: 4 },
	open: { front: false, back: false }
});

export const pedalo: Hull = {
	kind: 'pedalo',
	crewed: room([front(-1, false), front(1, false), back(1), back(-1)]),
	alone: room([front(-1, true), front(1, false), back(1), back(-1)]),
	half: 1.05,
	wide: 0.82,
	mass: 430,
	spin: 480,
	// Two pairs of legs push it to a little over one metre a second, and no faster.
	drag: 46,
	turn: 260,
	push: 58,
	twist: 105,
	beat: 0
};
