// Everybody at the edge of the grass: substitutes on both benches, coaches who cannot sit still,
// ball boys on their stools, and on days without a match one groundsman with his fork.
import { chance } from '../../people/random';
import { PITCHSIDE } from '../plan/ground';
import { type Body, clamp, ease, look, mix } from './body/gait';
import type { Pose } from './body/rig';
import { BOYS } from './play/restart';

export type Beside = {
	what: 0 | 1 | 2 | 3;
	team: 0 | 1;
	x: number;
	z: number;
	heading: number;
	/** Height of the seat, or 0 for whoever stands. */
	seat: number;
};

/** Toes in front of the bench, everybody facing the pitch. */
export const BESIDE: readonly Beside[] = [
	...PITCHSIDE.benches.flatMap((bench, team) => [
		...Array.from({ length: 9 }, (_, i): Beside => {
			const x = bench.x + ((i + 0.5) / 9 - 0.5) * (bench.long - 0.8);
			return {
				what: i % 4 === 3 ? 1 : 0,
				team: team as 0 | 1,
				x,
				z: bench.z + 0.12,
				heading: 0,
				seat: 0.45
			};
		}),
		{ what: 1, team: team as 0 | 1, x: bench.x + 1.8, z: 36.7, heading: 0, seat: 0 } as Beside,
		{ what: 1, team: team as 0 | 1, x: bench.x - 2.4, z: 37.1, heading: 0, seat: 0 } as Beside
	]),
	...BOYS.map(([x, z], i): Beside => {
		const heading = Math.abs(x) > 50 ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? 0 : Math.PI;
		return { what: 2, team: (i % 2) as 0 | 1, x, z, heading, seat: 0.42 };
	})
];

/** Sits with the forearms on the thighs, leans back, or stands with folded arms and shouts. */
export function beside(
	b: Body,
	pose: Pose,
	who: Beside,
	eyes: { x: number; y: number; z: number },
	warm: number
): void {
	const own = (n: number) => chance(b.id * 31, n);
	const slow = Math.sin(b.second * (0.25 + 0.2 * own(1)) + b.id * 2);
	const k = 1 / b.scale;
	pose.spine[0] = pose.spine[2] = 0;
	pose.spine[1] = 1;
	for (let i = 0; i < 3; i++) pose.lean[i] = pose.chest[i] = pose.head[i] = 0;
	for (const [limb, arm, side] of [
		[pose.footL, pose.armL, -1],
		[pose.footR, pose.armR, 1]
	] as const) {
		limb.pitch = 0;
		limb.yaw = -side * (0.12 + 0.2 * own(2));
		limb.at[1] = 0.085;
		if (who.seat) {
			limb.at[0] = side * (0.13 + 0.1 * own(3));
			limb.at[2] = -0.4 - 0.12 * own(4 + side) + 0.04;
			const fore = own(5) > 0.45;
			pose.lean[0] = fore ? -0.28 : 0.12;
			pose.chest[0] = fore ? -0.3 : 0.02;
			arm.held = 1;
			arm.at[0] = side * (fore ? 0.07 : 0.14);
			arm.at[1] = who.seat * k + (fore ? 0.2 : 0.17);
			arm.at[2] = fore ? -0.52 : -0.34;
			arm.pole[0] = side * 0.9;
			arm.pole[1] = -0.3;
			arm.pole[2] = 0.4;
		} else {
			limb.at[0] = side * 0.14;
			limb.at[2] = side * 0.05;
			arm.held = 0;
			// Folded arms, a hand that points, both hands at the mouth: whatever the game asks for.
			const shouts = ease(0.55, 0.8, Math.sin(b.second * 0.37 + own(6) * 9)) * (0.4 + warm);
			arm.swing = mix(0.55, side > 0 ? 0.95 : 0.6, clamp(shouts, 0, 1));
			arm.out = -0.05 + 0.3 * shouts;
			arm.turn = -0.55 * (1 - shouts);
			arm.bend = mix(1.75, 0.85 + 0.6 * own(7), clamp(shouts, 0, 1));
		}
	}
	pose.hips[0] = 0.02 * slow;
	pose.hips[1] = who.seat ? who.seat * k + 0.1 : 0.93;
	pose.hips[2] = who.seat ? 0.02 : 0;
	pose.chest[1] = 0.08 * slow;
	// Up from the bench when a goal is near.
	look(b, pose, eyes);
}
