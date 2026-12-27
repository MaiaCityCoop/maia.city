// The bumper cars: two streams of cars go the same way round a steel floor. Each drives as it
// likes, gains on the one before, bumps into it and falls back; none ever drives into another.
import { type Body, box, type Carrier, flat, type Mate, nook, type Riding, slope } from './kinds';
import { run, soft, TAU, within } from './pace';

export const HALL = { w: 19.5, d: 13.5, floor: 0.5 } as const;
export const CARS = { cycle: 148, stands: 34, outer: 7, inner: 4, long: 1.92, wide: 1.26 } as const;
const GOES = CARS.cycle - CARS.stands;
const count = CARS.outer + CARS.inner;
const outside = (k: number): boolean => k < CARS.outer;
/** Half the length and width of the two ways round, and how often a car goes round each. */
const WAY = { outer: [15.2, 9.6, 2], inner: [7.9, 3.4, 4] } as const;
const wayOf = (k: number) => (outside(k) ? WAY.outer : WAY.inner);

/** Between a circle and a box, as cars go round a hall. */
const bend = (u: number): number => 1.1 * Math.cos(u) - 0.1 * Math.cos(3 * u);
function spot(k: number, u: number, off: number, out: [number, number]): void {
	const [a, b] = wayOf(k);
	out[0] = (a + off) * bend(u);
	out[1] = (b + off) * bend(u - TAU / 4);
}
const MARKS = 1440;
/** How long the way is up to every angle, so that equal shares are equally long. */
const measured = [0, CARS.outer].map((k) => {
	const [n, sums, p, q] = [MARKS, [0], [0, 0], [0, 0]] as [
		number,
		number[],
		[number, number],
		[number, number]
	];
	for (let i = 1; i <= n; i++) {
		spot(k, ((i - 1) / n) * TAU, 0, p);
		spot(k, (i / n) * TAU, 0, q);
		sums.push(sums[i - 1]! + Math.hypot(q[0] - p[0], q[1] - p[1]));
	}
	return sums;
});
const roundOf = (k: number): number[] => measured[outside(k) ? 0 : 1]!;
export const around = (k: number): number => roundOf(k)[MARKS]!;
/** The angle at which `s` metres are behind one. */
function angleAt(k: number, s: number): number {
	const sums = roundOf(k);
	const rest = within(s, sums[MARKS]!);
	let [low, high] = [0, MARKS];
	while (high - low > 1) {
		const mid = (low + high) >> 1;
		if (sums[mid]! <= rest) low = mid;
		else high = mid;
	}
	return ((low + (rest - sums[low]!) / Math.max(sums[high]! - sums[low]!, 1e-6)) / MARKS) * TAU;
}

/** Off and on again with the current: 0 while all stand. */
const lively = (time: number): number => {
	const t = within(time, CARS.cycle) - CARS.stands;
	return Math.min(soft(t / 9), soft((GOES - t) / 11));
};
/** Metres a car is ahead of its even place, at most as far as its bumper reaches the next. */
export function ahead(k: number, time: number): number {
	const n = outside(k) ? CARS.outer : CARS.inner;
	const most = (around(k) / n - CARS.long) / 2;
	const t = within(time, CARS.cycle);
	const [a, b] = [0.13 + (k % 4) * 0.021, 0.25 + (k % 3) * 0.031];
	// Pushed against the limit now and then: there it touches, and rubber takes the knock.
	const wish = 1.15 * Math.sin(t * a + k * 2.4) + 0.5 * Math.sin(t * b + k * 1.7);
	return (most * lively(time) * wish) / (1 + wish ** 8) ** 0.125;
}
const aside = (k: number, time: number): number => {
	const t = within(time, CARS.cycle);
	return 1.25 * lively(time) * Math.sin(t * (0.23 + (k % 5) * 0.031) + k * 1.9);
};
const [here, there]: [[number, number], [number, number]] = [
	[0, 0],
	[0, 0]
];
function place(k: number, time: number, on: number, out: [number, number]): void {
	const n = outside(k) ? CARS.outer : CARS.inner;
	const long = around(k);
	const far = run(within(time, CARS.cycle) - CARS.stands, GOES, wayOf(k)[2] * long, 3, 4);
	const s = far + ((outside(k) ? k : k - CARS.outer + 0.5) / n) * long + ahead(k, time) + on;
	spot(k, angleAt(k, s), aside(k, time), out);
}
/** Metres between the bumpers of a car and the next one. */
export function gapTo(k: number, time: number): number {
	const n = outside(k) ? CARS.outer : CARS.inner;
	const first = outside(k) ? 0 : CARS.outer;
	const next = first + ((k - first + 1) % n);
	return around(k) / n + ahead(next, time) - ahead(k, time) - CARS.long;
}
export const bumperAt =
	(k: number): Body['at'] =>
	(time, out) => {
		place(k, time, -0.6, here);
		place(k, time, 0.6, there);
		const turn = Math.atan2(there[0] - here[0], there[1] - here[1]);
		// A knock from behind or before nods the car for the wink of an eye.
		const knock = Math.exp(-((gapTo(k, time) / 0.3) ** 2)) * lively(time);
		const steer = 0.13 * lively(time) * Math.sin(time * 1.1 + k * 2.2);
		place(k, time, 0, here);
		return out
			.makeRotationY(turn + steer + knock * 0.035 * Math.sin(time * 13))
			.setPosition(here[0], HALL.floor, here[1]);
	};

export const CAR_SEAT = { side: 0.25, up: 0.4, back: -0.34 } as const;
/** The steering wheel over the cushion of whoever drives: its height, how far it is ahead, half its
 * width, and the lean of its face towards the eyes. */
export const WHEEL = { up: 0.36, ahead: 0.55, r: 0.16, lean: 0.85 } as const;
export function carsRide(): Riding {
	const list = Array.from({ length: count }, (_, k) => k);
	const kept = (k: number) => outside(k) && k % 2 === 0;
	const roundNo = (time: number) => Math.floor((time - 9) / CARS.cycle);
	const { side, up, back } = CAR_SEAT;
	const { w, d, floor } = HALL;
	return {
		...{ name: 'cars', kind: 'fair bumper', sign: 'Selbstfahrer' },
		carriers: list.filter(kept).map(
			(k): Carrier => ({
				...{ id: `bumper ${k}`, at: bumperAt(k) },
				open: (time) => {
					const t = within(time, CARS.cycle);
					return t > 0.6 && t < CARS.stands - 4;
				},
				room: nook({
					// The walker has the wheel.
					...{ seat: [side, up, back], size: [CARS.wide, 1.6, CARS.long], deep: 0.34, turn: 2.1 },
					doors: [
						{ at: [-0.6, 0.06, back + 0.3], wide: 0.9, side: -1, takes: 2.6 },
						{ at: [0.6, 0.06, back + 0.3], wide: 0.9, side: 1 }
					]
				})
			})
		),
		mates: list.flatMap((k): Mate[] => {
			const one = { body: { at: bumperAt(k) }, round: roundNo };
			const guest: Mate = { ...one, seat: [-side, up, back], seed: 8001 + k * 2, pose: 'rest' };
			// Beside the walker somebody always sits; the others drive themselves.
			if (kept(k)) return [{ ...guest, sure: true }];
			return [
				{ ...{ ...one, seat: [side, up, back], seed: 8000 + k * 2 }, pose: 'wheel', sure: true },
				guest
			] as Mate[];
		}),
		decks: [
			flat([-w - 1, w + 1], [-d - 1, d + 1], floor),
			slope([-w, w], [d + 1, d + 2.4], floor, 0)
		],
		blocks: [
			box([-w - 1, w + 1], [-d - 1.1, -d - 0.7], 5),
			...[-1, -0.5, 0, 0.5, 1].flatMap((x) =>
				[-d, d].map((z) => box([x * w - 0.15, x * w + 0.15], [z - 0.15, z + 0.15], 5))
			)
		],
		numbers: {
			// A real one does 13 km/h at the most, and so does the quickest of these as it gains.
			...{ high: 5, pace: 3.6, lasts: CARS.cycle - 9 },
			felt: 1.25
		},
		holds: {
			// At a quarter to three on the wheel.
			hands: { at: [WHEEL.r, WHEEL.up, WHEEL.ahead], way: [0, 0.75, 0.66], thick: 0.015 },
			feet: [0.12, -0.27, 0.62]
		},
		way: [
			[3, 0, 17.4],
			[3, 0, 16.2],
			[3, floor, 13],
			// Over the steel floor to the nearest car that nobody has taken.
			[-3.1, floor, 11.4]
		]
	};
}
