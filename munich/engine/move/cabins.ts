// The insides of the city's own vehicles as the models are built: where their doors and windows
// are. Doors are told in metres behind the front, as in traffic/models/{tram,bus}.ts.
import { SIZE, TRAM } from '../traffic/sim/kinds';
import type { Cabin, Door, Local, Seat } from './ride';

const LEFT = Math.PI / 2;

type Plan = {
	length: number;
	width: number;
	height: number;
	up: number;
	ceiling: number;
	/** Metres of cab in front and of engine behind that nobody walks into. */
	front: number;
	back: number;
	doors: readonly (readonly [number, number])[];
	open: Cabin['open'];
	/** Rows of seats: metres behind the front, and which side. */
	rows: readonly (readonly [behind: number, side: 1 | -1])[];
};

function cabin(p: Plan): Cabin {
	const { length, width } = p;
	const half = width / 2 - 0.09;
	const doors = p.doors.map(([a, b]): Door => {
		const at: Local = [-width / 2, p.up, length / 2 - (a + b) / 2];
		return { at, wide: b - a, side: -1 };
	});
	const seats = p.rows.map(([behind, side]): Seat => {
		// Close enough to the glass to see down to the kerb, and turned far enough ahead to have
		// the car and the people in it at the edge of the eye.
		const at: Local = [side * (half - 0.36), p.up, length / 2 - behind];
		return { at, face: side * LEFT * 0.52, sit: true };
	});
	// Beside the doors on the other side there is room to stand by the big window.
	const stands = p.doors.map(([a, b]): Seat => {
		const at: Local = [half - 0.34, p.up, length / 2 - (a + b) / 2];
		return { at, face: LEFT * 0.8, sit: false };
	});
	return {
		length,
		width,
		height: p.height,
		floor: {
			half,
			back: -length / 2 + p.back,
			front: length / 2 - p.front,
			up: p.up,
			ceiling: p.ceiling
		},
		doors,
		seats: [...seats, ...stands],
		open: p.open
	};
}

const tram = (
	front: number,
	back: number,
	doors: Plan['doors'],
	open: Cabin['open'],
	rows: Plan['rows']
): Cabin =>
	cabin({
		length: TRAM.section,
		width: TRAM.width,
		height: TRAM.height,
		up: 0.35,
		ceiling: 2.5,
		front,
		back,
		doors,
		open,
		rows
	});

const BOTH = { front: true, back: true };

/** The tram's sections by the names of their models. The one behind is the first, turned round. */
export const TRAM_CABINS = {
	head: tram(2.35, 0.15, [[6.65, 7.95]], { front: false, back: true }, [
		[3.4, 1],
		[4.6, 1],
		[4.6, -1],
		[5.8, 1]
	]),
	power: tram(0.15, 0.15, [[6.6, 7.9]], BOTH, [
		[1.6, 1],
		[2.9, -1],
		[4.6, 1],
		[4.6, -1]
	]),
	middle: tram(0.15, 0.15, [[1.3, 2.6]], BOTH, [
		[4.6, 1],
		[4.6, -1],
		[6.2, 1],
		[7.6, -1]
	]),
	tail: tram(0.15, 2.35, [[1.3, 2.6]], { front: true, back: false }, [
		[3.6, 1],
		[4.6, -1],
		[5.8, 1]
	])
} as const;

export const BUS_CABIN: Cabin = cabin({
	length: SIZE.bus.length,
	width: SIZE.bus.width,
	height: SIZE.bus.height,
	up: 0.34,
	ceiling: 2.62,
	front: 2.05,
	back: 0.7,
	doors: [
		[0.55, 1.8],
		[5.05, 6.35],
		[9.75, 10.95]
	],
	open: { front: false, back: false },
	rows: [
		[3.4, 1],
		[4.3, -1],
		[7.4, 1],
		[7.4, -1],
		[8.6, 1],
		[8.6, -1]
	]
});
