// The big wheel: it stops ten times to let people out and in, four cabins at a time, and then goes
// round once without a stop. Whoever gets in goes round twice.
import { AXLE } from '../rides/wheel';
import { WHEEL } from '../site';
import { box, type Carrier, flat, type Mate, nook, type Riding, slope } from './kinds';
import { G, paceOf, run, soft, TAU, within } from './pace';

const { r, cabins } = WHEEL;
const [STOPS, STANDS, MOVES, FREE] = [10, 11.5, 10.5, 118] as const;
const EACH = STANDS + MOVES;
export const WHEELS = { cycle: STOPS * EACH + FREE, stops: STOPS, floor: 0.87 } as const;

/** How far it has turned, radians; the front goes down on the left. */
export function turned(time: number): number {
	const t = within(time, WHEELS.cycle);
	if (t >= STOPS * EACH) return TAU + run(t - STOPS * EACH, FREE, TAU, 14);
	const k = Math.floor(t / EACH);
	return (k + run(t - k * EACH - STANDS, MOVES, 1, 4.8)) * (TAU / STOPS);
}
/** Where cabin `i` hangs: radians from the right, counted upwards. */
export const angleOf = (i: number, time: number): number =>
	-Math.PI / 2 + ((i + 0.5) / cabins) * TAU - turned(time);

/** The second within a cycle at which a cabin stands at the platform. */
const stopOf = (i: number): number => (Math.floor((i + 1) / 4) % STOPS) * EACH;
export const roundOf = (i: number, time: number): number =>
	Math.floor((time - stopOf(i) - 6) / WHEELS.cycle);

/** From the pin a cabin hangs on down to its floor. */
export const FLOOR = -2.6;
const SEATS = [
	[0, 0.7, Math.PI],
	[0.72, 0.1, -Math.PI / 2],
	[-0.72, 0.1, Math.PI / 2],
	[0.54, 0.62, -2.4]
] as const;

const cabinAt = (i: number): Carrier['at'] => {
	const cos = Math.cos;
	return (time, out) => {
		const a = angleOf(i, time);
		// A gondola hangs on its pin and swings after every start and stop, a little for the wind.
		const sway = 0.026 * Math.sin(time * 1.55 + i * 1.7) * (0.6 + 0.4 * cos(time * 0.21 + i));
		// While people get in somebody holds it.
		const held = 1 - 0.88 * holdOf(i, time);
		return out.makeRotationZ(sway * held).setPosition(Math.cos(a) * r, AXLE + Math.sin(a) * r, 0);
	};
};
function holdOf(i: number, time: number): number {
	const t = within(time - stopOf(i) + 3, WHEELS.cycle);
	return Math.min(soft(t / 3), soft((STANDS + 4 - t) / 3));
}

/** One of the two in the middle of the platform. */
const serves = (i: number): boolean => i % 4 === 0;
const open =
	(i: number): Carrier['open'] =>
	(time) => {
		const t = within(time - stopOf(i), WHEELS.cycle);
		return serves(i) && t > 0.4 && t < STANDS - 3;
	};

export function wheelRide(): Riding {
	const all = Array.from({ length: cabins }, (_, i) => cabinAt(i));
	const mates: Mate[] = all.flatMap((at, i) =>
		SEATS.flatMap(([x, z, face], k): Mate[] =>
			k === 0 && serves(i)
				? []
				: [
						{
							...{ body: { at }, seat: [x, FLOOR + 0.45, z], face, seed: 1000 + i * 8 + k },
							...{ round: (time) => roundOf(i, time), pose: 'rest' }
						}
					]
		)
	);
	const pace = paceOf(FREE / 2, FREE, TAU, 14) * r;
	return {
		...{ name: 'wheel', kind: 'fair wheel', sign: 'Riesenrad', mates },
		carriers: all.flatMap((at, i): Carrier[] =>
			serves(i)
				? [
						{
							...{ id: `wheel ${i}`, at, open: open(i) },
							room: nook({
								...{
									seat: [0, FLOOR + 0.45, 0.7],
									face: Math.PI,
									size: [2.5, 2.4, 2.5],
									turn: 2.7
								},
								doors: [{ at: [0, FLOOR, -1.08], wide: 0.95, side: 1, turn: Math.PI, high: 2.02 }]
							})
						}
					]
				: []
		),
		decks: [
			flat([-8.5, 8.5], [-4.6, -1.3], WHEELS.floor),
			flat([-8.5, 8.5], [1.3, 4.6], WHEELS.floor),
			slope([-2.4, 2.4], [-6.6, -4.6], 0, WHEELS.floor),
			slope([-2.4, 2.4], [4.6, 6.6], WHEELS.floor, 0)
		],
		blocks: [
			...[-1, 1].flatMap((s) => [
				box([-8.5, -2.4], [s * 4.55, s * 4.65], 2),
				box([2.4, 8.5], [s * 4.55, s * 4.65], 2),
				box([5.4, 7.8], [s * 2.1, s * 4.3], 5),
				box([-7.8, -5.4], [s * 2.1, s * 4.3], 5)
			])
		],
		numbers: { high: 50, pace, lasts: WHEELS.cycle, felt: 1 + (pace * pace) / r / G },
		holds: { feet: [0.13, -0.45, 0.42] },
		way: [
			[0, 0, -9],
			[0, 0, -6.8],
			[1.8, WHEELS.floor, -3.4],
			[1.8, WHEELS.floor, -2]
		]
	};
}
/** How far the little gate of a cabin stands open, 0 to 1. */
export function leaves(i: number, time: number): number {
	const t = within(time - stopOf(i), WHEELS.cycle);
	return Math.min(soft((t - 0.1) / 0.7), soft((STANDS - 1.6 - t) / 0.8));
}
