// The insides of the city's own vehicles as the models are built: where their doors and windows
// are. Doors are told in metres behind the front, as in traffic/models/{tram,bus}.ts.
import { SIZE, TRAM } from '../traffic/sim/kinds';
import type { Cabin, Door, Local, Seat } from './ride';

const LEFT = Math.PI / 2;

/** `back` looks to the rear, `one` is a single seat; both can be asked for at once. */
type Row = readonly [behind: number, side: 1 | -1, how?: 'back' | 'one' | 'back one'];

type Plan = {
	length: number;
	width: number;
	height: number;
	up: number;
	ceiling: number;
	/** Metres of cab in front and of engine behind that nobody walks into. */
	front: number;
	back: number;
	/** Metres of floor before that which a bench from wall to wall takes up. */
	bench?: number;
	doors: readonly (readonly [number, number])[];
	open: Cabin['open'];
	/** Rows of seats: metres behind the front, which side, and how they stand. */
	rows: readonly Row[];
	/** The floor under whoever drives. */
	driver?: Local;
};

function cabin(p: Plan): Cabin {
	const { length, width } = p;
	const half = width / 2 - 0.09;
	const doors = p.doors.map(([a, b]): Door => {
		const at: Local = [-width / 2, p.up, length / 2 - (a + b) / 2];
		return { at, wide: b - a, side: -1 };
	});
	const seats = p.rows.map(([behind, side, how = '']): Seat => {
		// Close enough to the glass to see down to the kerb, and turned far enough ahead to have
		// the car and the people in it at the edge of the eye.
		const at: Local = [side * (half - 0.3), p.up, length / 2 - behind];
		const back = how.includes('back');
		const face = side * (back ? Math.PI - LEFT * 0.52 : LEFT * 0.52);
		return { at, face, sit: true, back, single: how.includes('one') };
	});
	// Beside the doors on the other side there is room to stand by the big window.
	const stands = p.doors.flatMap(([a, b]): Seat[] => {
		const at: Local = [half - 0.34, p.up, length / 2 - (a + b) / 2];
		// In a bus the driver has that place by the first door.
		return at[2] > length / 2 - p.front ? [] : [{ at, face: LEFT * 0.8, sit: false }];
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
			ceiling: p.ceiling,
			bench: p.bench
		},
		doors,
		seats: [...seats, ...stands],
		open: p.open,
		driver: p.driver,
		// On either side of a door, a step in from the wall, as guest/kinds reaches for them.
		poles: doors.flatMap(({ at, wide }) =>
			[-1, 1]
				.map((end): Local => [0.42 - half, p.up, at[2] + end * (wide / 2 + 0.2)])
				.filter(([, , z]) => Math.abs(z) < length / 2 - 0.3 && z < length / 2 - p.front - 0.1)
				// Nobody wants a screen of glass before their knees.
				.filter(([, , z]) => !p.bench || z > p.back + p.bench - length / 2)
		)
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
		rows,
		driver: open.front ? undefined : [0, 0.5, TRAM.section / 2 - 1.3]
	});

const BOTH = { front: true, back: true };

/** The tram's sections by the names of their models. The one behind is the first, turned round. */
export const TRAM_CABINS = {
	head: tram(2.35, 0.15, [[6.65, 7.95]], { front: false, back: true }, [
		[3.25, 1],
		[3.75, -1, 'back one'],
		[5.25, 1],
		[5.25, -1, 'one'],
		[3.75, 1, 'back'],
		[6.05, 1],
		[8.6, -1, 'one']
	]),
	power: tram(0.15, 0.15, [[6.6, 7.9]], BOTH, [
		[1.2, 1],
		[1.2, -1, 'one'],
		[3.75, -1, 'back one'],
		[3.75, 1, 'back'],
		[5.25, 1],
		[5.25, -1, 'one'],
		[2.9, 1],
		[8.6, 1]
	]),
	middle: tram(0.15, 0.15, [[1.3, 2.6]], BOTH, [
		[3.75, 1, 'back'],
		[3.75, -1, 'back one'],
		[5.25, 1],
		[5.25, -1, 'one'],
		[6.7, -1, 'one'],
		[6.7, 1],
		[7.55, 1],
		[8.6, -1, 'one']
	]),
	tail: tram(0.15, 2.35, [[1.3, 2.6]], { front: true, back: false }, [
		[3.75, 1, 'back'],
		[3.75, -1, 'back one'],
		[5.25, 1],
		[5.25, -1, 'one'],
		[6.3, 1]
	])
} as const;

export const BUS_CABIN: Cabin = cabin({
	length: SIZE.bus.length,
	width: SIZE.bus.width,
	height: SIZE.bus.height,
	up: 0.34,
	ceiling: 2.62,
	front: 2.05,
	back: 0.35,
	bench: 0.75,
	doors: [
		[0.55, 1.8],
		[5.05, 6.35],
		[9.75, 10.95]
	],
	open: { front: false, back: false },
	driver: [0.62, 0.75, 5.06],
	// Behind the wheels in front, and at the very back a bench from wall to wall.
	rows: [
		[3.7, 1],
		[4.38, -1],
		[3.6, -1],
		[4.5, 1],
		[7.4, 1],
		[7.4, -1, 'back'],
		[8.75, 1],
		[8.75, -1],
		[9.6, 1],
		[11.49, 1],
		[11.49, -1]
	]
});
