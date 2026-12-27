// The chain carousel: its crown lifts forty-eight seats off the boards, turns twelve times and lets
// them down again. How far a seat flies out follows from the pace and from nothing else.
import { type Matrix4, Vector3 } from 'three';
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

export const FLYER = {
	...{ cycle: 118, stands: 32, floor: 0.35, chain: 5.2, seats: 48, turns: 12 },
	/** The hooks of the outer and the inner ring, and their height at rest and in flight. */
	...{ rings: [6.1, 4.4], rest: 6.07, high: 9.3 }
} as const;
const { cycle: CYCLE, stands: STANDS, chain: CHAIN, turns: TURNS } = FLYER;
const [GOES, ON] = [CYCLE - STANDS, 16] as const;

export const angle = (time: number): number =>
	run(within(time, CYCLE) - STANDS, GOES, TURNS * TAU, ON);
/** Radians a second. */
export const spins = (time: number): number =>
	paceOf(within(time, CYCLE) - STANDS, GOES, TURNS * TAU, ON);
/** Metres the crown stands over the ground at the hooks. */
export function hooks(time: number): number {
	const t = within(time, CYCLE) - STANDS;
	const up = Math.min(soft(t / 11), soft((GOES - t) / 11));
	return FLYER.rest + (FLYER.high - FLYER.rest) * up;
}
/** The last answer for each ring: all its seats ask for the same. */
const leans = new Map<number, readonly [w: number, lean: number]>();
/** How far a chain leans out: its weight against the pull of the round. */
export function leanOf(w: number, r: number): number {
	const known = leans.get(r);
	if (known && known[0] === w) return known[1];
	let a = 0;
	for (let i = 0; i < 24; i++) a = (a + Math.atan((w * w * (r + CHAIN * Math.sin(a))) / G)) / 2;
	leans.set(r, [w, a]);
	return a;
}
const ringOf = (i: number): number => FLYER.rings[i % 3 === 2 ? 1 : 0]!;

const [side, up, ahead] = [new Vector3(), new Vector3(), new Vector3()];
export const seatAt =
	(i: number): Body['at'] =>
	(time, out) => {
		const [w, r] = [spins(time), ringOf(i)];
		const a = (i / FLYER.seats) * TAU + angle(time);
		const free = Math.min(w / 0.5, 1);
		const lean = leanOf(w, r) + free * 0.018 * Math.sin(time * 1.9 + i * 2.3);
		const [c, s] = [Math.cos(a), Math.sin(a)];
		// The wind of the ride holds a seat back a little.
		const back = 0.07 * free * free + free * 0.02 * Math.sin(time * 1.3 + i * 1.1);
		up.set(-c * Math.sin(lean), Math.cos(lean), -s * Math.sin(lean));
		ahead.set(-s, 0, c).multiplyScalar(Math.cos(back)).addScaledVector(up, Math.sin(back));
		side.crossVectors(up, ahead).normalize();
		up.crossVectors(ahead, side);
		return out.makeBasis(side, up, ahead).setPosition(c * r, hooks(time), s * r);
	};

const kept = (i: number): boolean => i % 6 === 0;
export function flyerRide(): Riding {
	const pace = Math.max(...Array.from({ length: 60 }, (_, k) => spins(STANDS + k)));
	const lean = leanOf(pace, FLYER.rings[0]);
	const wide = FLYER.rings[0] + CHAIN * Math.sin(lean);
	const roundOf = (time: number) => Math.floor((time - 8) / CYCLE);
	const seats = Array.from({ length: FLYER.seats }, (_, i) => i);
	return {
		...{ name: 'chains', kind: 'fair flyer', sign: 'Kettenflieger' },
		carriers: seats.filter(kept).map(
			(i): Carrier => ({
				...{ id: `flyer ${i}`, at: seatAt(i) },
				open: (time) => {
					const t = within(time, CYCLE);
					return t > 1.2 && t < STANDS - 5;
				},
				room: nook({
					...{ seat: [0, -CHAIN, 0], size: [0.9, 1.6, 0.9], deep: 0.46 },
					// From the outer side, one hand on the chain.
					doors: [{ at: [0.4, -CHAIN - 0.52, 0.12], wide: 0.7, side: 1 }]
				})
			})
		),
		mates: seats
			.filter((i) => !kept(i))
			.map(
				(i): Mate => ({
					...{ body: { at: seatAt(i) }, seat: [0, -CHAIN, 0], seed: 2000 + i, round: roundOf },
					...{ pose: 'chain', cheers: (time) => spins(time) > 0.9 && (i * 7) % 5 === 1 }
				})
			),
		decks: [round(9, FLYER.floor), slope([-2.5, 2.5], [8.6, 9.8], FLYER.floor, 0)],
		blocks: [{ x: 0, z: 0, w: 1.6, d: 1.6, from: 0, to: 9 }, ...fence([13, 13], [-2.5, 2.5])],
		numbers: {
			...{ high: FLYER.high - CHAIN * Math.cos(lean) + 0.8, pace: pace * wide },
			...{ lasts: CYCLE - 8, felt: 1 / Math.cos(lean) }
		},
		holds: {
			hands: { at: [0.264, 0.5, 0.105], way: [0, 0.98, -0.2], thick: 0.011 },
			feet: [0.12, -0.42, 0.33]
		},
		way: [
			[0, 0, 15],
			[0, 0, 10.4],
			[0.6, FLYER.floor, 7.6]
		]
	};
}
export const flyerWorld = (time: number, m: Matrix4): Matrix4 =>
	m.makeRotationY(-angle(time)).setPosition(0, hooks(time) + 0.75, 0);
