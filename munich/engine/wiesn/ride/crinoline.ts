// The crinoline of 1924: a ring of little carriages that turns and sways like a skirt in a waltz.
// Four men once pushed it round by hand; a band still plays in its middle.
import { Matrix4, Vector3 } from 'three';
import {
	type Body,
	type Carrier,
	fence,
	type Mate,
	nook,
	type Riding,
	round,
	slope
} from './kinds';
import { G, paceOf, run, soft, TAU, within } from './pace';

export const SKIRT = { r: 7, cycle: 108, stands: 28, turns: 7, cars: 16, floor: 0.35 } as const;
const GOES = SKIRT.cycle - SKIRT.stands;
const TILT = 0.088;

export const waltz = (time: number): number =>
	run(within(time, SKIRT.cycle) - SKIRT.stands, GOES, SKIRT.turns * TAU, 13);
const paceNow = (time: number): number =>
	paceOf(within(time, SKIRT.cycle) - SKIRT.stands, GOES, SKIRT.turns * TAU, 13);

const [flatTurn, tip] = [new Matrix4(), new Matrix4()];
const axis = new Vector3();
/** The whole ring: its turn, its tilt that wanders round, and how high it hangs. */
export function skirtAt(time: number, out: Matrix4): Matrix4 {
	const t = within(time, SKIRT.cycle) - SKIRT.stands;
	const sways = Math.min(soft((t - 3) / 14), soft((GOES - 2 - t) / 14));
	const way = waltz(time) * 0.43 + 1.2 * Math.sin(t * 0.21);
	const lean = TILT * sways * (0.86 + 0.14 * Math.sin(t * 0.37));
	axis.set(Math.cos(way), 0, Math.sin(way));
	tip.makeRotationAxis(axis, lean);
	flatTurn.makeRotationY(-waltz(time));
	return out.multiplyMatrices(tip, flatTurn).setPosition(0, 0.42 + 0.72 * sways, 0);
}
const own = new Matrix4();
export const carriageAt =
	(i: number): Body['at'] =>
	(time, out) => {
		const a = (i / SKIRT.cars) * TAU;
		own.makeRotationY(-a).setPosition(Math.cos(a) * SKIRT.r, 0, Math.sin(a) * SKIRT.r);
		return skirtAt(time, out).multiply(own);
	};
/** Two benches that face each other: to the left, over the ring, ahead, and where one looks. */
export const BENCHES = [
	[0.27, 0.5, -0.62, 0],
	[-0.27, 0.5, -0.62, 0],
	[0.27, 0.5, 0.62, Math.PI],
	[-0.27, 0.5, 0.62, Math.PI]
] as const;
/** The band in the middle: they sit round the mast with their backs to it and sway in the bar. */
export const PLAYERS = 4;
export const playerAt =
	(k: number): Body['at'] =>
	(time, out) => {
		const a = (k / PLAYERS) * TAU + 0.5;
		const sway = 0.035 * Math.sin(time * 2.2 + k * 0.4);
		return out
			.makeRotationY(a)
			.multiply(tip.makeRotationZ(sway))
			.setPosition(Math.sin(a) * 1.25, SKIRT.floor + 1.61, Math.cos(a) * 1.25);
	};
export function crinolineRide(): Riding {
	const list = Array.from({ length: SKIRT.cars }, (_, i) => i);
	const kept = (i: number) => i % 4 === 0;
	const pace = paceNow(SKIRT.stands + GOES / 2) * SKIRT.r;
	const roundOf = (time: number) => Math.floor((time - 8) / SKIRT.cycle);
	return {
		...{ name: 'crinoline', kind: 'fair crinoline', sign: 'Reifrock' },
		carriers: list.filter(kept).map(
			(i): Carrier => ({
				...{ id: `crinoline ${i}`, at: carriageAt(i) },
				open: (time) => {
					const t = within(time, SKIRT.cycle);
					return t > 0.8 && t < SKIRT.stands - 5;
				},
				room: nook({
					...{ seat: [0.27, 0.5, -0.62], size: [1.3, 1.9, 2.1], deep: 0.44, turn: 2.2 },
					doors: [{ at: [0.64, 0.08, 0], wide: 0.8, side: 1 }]
				})
			})
		),
		mates: [
			...Array.from(
				{ length: PLAYERS },
				(_, k): Mate => ({
					...{ body: { at: playerAt(k) }, seat: [0, 0, 0], seed: 9080 + k, sure: true },
					...{ round: () => 0, pose: 'horn' }
				})
			),
			...list.flatMap((i) =>
				BENCHES.flatMap(([x, y, z, face], k): Mate[] =>
					k === 0 && kept(i)
						? []
						: [
								{
									...{ body: { at: carriageAt(i) }, seat: [x, y, z], face, seed: 9100 + i * 4 + k },
									...{ round: roundOf, pose: 'rest' }
								}
							]
				)
			)
		],
		decks: [round(9, SKIRT.floor), slope([-2.6, 2.6], [8.5, 9.6], SKIRT.floor, 0)],
		blocks: [{ x: 0, z: 0, w: 2, d: 2, from: 0, to: 6 }, ...fence([9.7, 9.7], [-2.8, 2.8])],
		numbers: {
			...{ high: 0.42 + 0.72 + SKIRT.r * Math.sin(TILT) + 1.3, pace, lasts: SKIRT.cycle - 9 },
			felt: Math.hypot(1, (pace * pace) / SKIRT.r / G) + 0.03
		},
		holds: {
			hands: { at: [0.3, 0.24, 0.3], way: [0, 0, 1], thick: 0.02 },
			feet: [0.12, -0.42, 0.36]
		},
		way: [
			[0, 0, 11.4],
			[0, 0, 10],
			[0.3, SKIRT.floor, 8.4]
		]
	};
}
