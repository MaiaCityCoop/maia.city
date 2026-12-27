// On days without a match one man is on the grass with his fork: from one torn spot to the next,
// lifting the turf and treading it down. Ten minutes long, over and over.
import { type Body, clamp, ease, gait, mix } from './body/gait';
import type { Pose } from './body/rig';
import { RATE, Tape } from './play/tape';

/** Where the studs dig deepest: before both goals, on the wings, in the middle. */
const SPOTS: readonly (readonly [number, number])[] = [
	...[
		[-46, 1],
		[-44, -4],
		[-41, 3],
		[-30, 14],
		[-14, 24],
		[-3, 12]
	],
	...[
		[1, 0],
		[12, -9],
		[27, -20],
		[41, -6],
		[46, -1],
		[43, 5]
	],
	...[
		[28, 17],
		[8, 27],
		[-20, 9]
	]
] as [number, number][];
const [SPEED, STOP] = [1.2, 17];
const LEGS = SPOTS.map((from, i) => {
	const to = SPOTS[(i + 1) % SPOTS.length]!;
	const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
	return { from, to, long, lasts: long / SPEED + 1 };
});
export const ROUND = LEGS.reduce((sum, l) => sum + l.lasts + STOP, 0);

/** He is there from eight in the morning until the light goes. */
export const works = (hour: number): boolean => hour >= 8 && hour < 19;
export const workSecond = (hour: number, time: number): number =>
	(((Math.round(hour * 100) * 36 + time) % ROUND) + ROUND) % ROUND;

function at(second: number) {
	let left = second;
	let i = 0;
	for (; i < LEGS.length - 1 && left > LEGS[i]!.lasts + STOP; i++) left -= LEGS[i]!.lasts + STOP;
	const { from, to, lasts } = LEGS[i]!;
	const before = LEGS[(i + LEGS.length - 1) % LEGS.length]!;
	const [a, b] = [before, LEGS[i]!].map((l) =>
		Math.atan2(l.to[0] - l.from[0], l.from[1] - l.to[1])
	);
	// First he works, then he turns and walks on.
	const turn =
		Math.atan2(Math.sin(b! - a!), Math.cos(b! - a!)) * ease(STOP - 1.6, STOP - 0.2, left);
	const u = clamp((left - STOP) / lasts, 0, 1);
	const go = u + (ease(0, 1, u) - u) * 0.12;
	const way = a! + turn;
	return {
		...{
			x: mix(from[0], to[0], go),
			z: mix(from[1], to[1], go),
			work: 1 - ease(STOP - 2.6, STOP - 1.8, left)
		},
		...{ fx: Math.sin(way), fz: -Math.cos(way), left }
	};
}

export function groundTape(): Tape {
	const count = Math.ceil(ROUND * RATE);
	const tape = new Tape(1, count, 0);
	for (let i = 0; i <= count; i++) tape.write({ players: [{ id: 0, ...at(i / RATE) }] });
	return tape;
}

/** Leans on the fork, pushes it in, lifts, treads the grass flat. Returns how deep the fork is. */
export function dig(b: Body, pose: Pose): number {
	gait(b, pose);
	const { work, left } = at(b.second);
	const much = work * ease(0.3, 1.2, left);
	const push = Math.max(Math.sin(left * 1.7), 0) * much;
	const { armL, armR, footR } = pose;
	for (const [arm, side] of [
		[armL, -1],
		[armR, 1]
	] as const) {
		if (side < 0 && much < 0.5) continue;
		arm.held = 1;
		arm.at[0] = mix(0.27, 0.05 + side * 0.03, much);
		arm.at[1] = mix(1, 1.02 - 0.1 * push + side * 0.03, much);
		arm.at[2] = mix(-0.24, -0.4, much);
		arm.pole[0] = side * 0.8;
		arm.pole[1] = -0.5;
		arm.pole[2] = 0.4;
	}
	pose.lean[0] -= 0.22 * much;
	pose.chest[0] -= 0.28 * much;
	pose.hips[1] -= 0.03 * much;
	pose.head[0] -= 0.3 * much;
	footR.at[1] += 0.14 * Math.max(Math.sin(left * 1.7 + 1.9), 0) * much;
	return -0.08 * push;
}
