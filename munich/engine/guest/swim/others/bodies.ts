// The bodies of those who bathe: grown by the same code as the people at the wave, in swimwear.
// Four models, everybody else wears one of them in other colours. No one is a real person.
import { type Hair, HAIR, hair } from '../../../play/surf/body/hair';
import { type Grown, Mesh } from '../../../play/surf/body/grow';
import { PAINT } from '../../../play/surf/body/paint';
import {
	arms,
	feet,
	fieldsOf,
	GRASP,
	hands,
	head,
	legs,
	trunk
} from '../../../play/surf/body/parts';
import { type Bones, newBones, type Pose, poseOf, solve } from '../../../play/surf/body/skeleton';

/** What a bather does with the body: rows of numbers around the feet, facing north. */
export const POSES = {
	/** Up to the hips in the water, arms a little away from the cold. */
	wades: poseOf({
		...{ at: [0.01, 0.945, 0.01], hips: [0.05, 0.04, 0.02], back: [0.06, 0.02, 0.05] },
		...{ left: [-0.36, 1.0, -0.16, 0.45, 0.2, 0.3], right: [0.34, 0.98, -0.2, 0.45, 0.2, 0.3] },
		...{ footL: [-0.13, 0.085, -0.1, -0.12, 0, 0.1], footR: [0.12, 0.085, 0.09, 0.14, 0, 0.1] }
	}),
	/** Stands and looks, hands on the hips. */
	stands: poseOf({
		...{ at: [-0.03, 0.95, 0.01], hips: [0, 0, -0.05], back: [-0.02, -0.03, 0.04] },
		...{ left: [-0.17, 1.0, -0.02, 0.95, 0.3, 0.9], right: [0.23, 0.9, -0.05, 0.2, 0, 0.1] },
		...{ footL: [-0.12, 0.085, 0.02, -0.25, 0, 0.1], footR: [0.14, 0.085, -0.05, 0.3, 0, 0.12] }
	}),
	/** On the back, feet ahead, as one lets the river take one along: the body lies along -z. */
	drifts: poseOf({
		...{ at: [0, 0, 0], hips: [0, -1.28, 0], back: [0.32, 0, 0], head: [0, 0.42, 0] },
		...{ left: [-0.62, -0.05, 0.36, 0.4, -1.2, 0.5], right: [0.6, -0.03, 0.4, 0.4, -1.2, 0.5] },
		...{ footL: [-0.13, 0.02, -0.82, -0.2, 0.5, 0.2], footR: [0.12, -0.05, -0.8, 0.25, 0.5, 0.2] }
	}),
	/** On the chest, arms ahead: the glide of a breaststroke. */
	swims: poseOf({
		...{ at: [0, 0, 0], hips: [0, 1.36, 0], back: [-0.2, 0, 0], head: [0, -1.0, 0] },
		...{ left: [-0.14, 0.0, -1.0, 0.3, 1.3, 0.2], right: [0.14, 0.0, -1.0, 0.3, 1.3, 0.2] },
		...{ footL: [-0.12, -0.12, 0.86, -0.1, -1.2, 0.1], footR: [0.12, -0.12, 0.86, 0.1, -1.2, 0.1] }
	}),
	pulls: poseOf({
		...{ at: [0, -0.03, 0], hips: [0, 1.22, 0], back: [-0.3, 0, 0], head: [0, -0.92, 0] },
		...{ left: [-0.4, -0.06, -0.72, 0.6, 0.9, 0.2], right: [0.4, -0.06, -0.72, 0.6, 0.9, 0.2] },
		...{ footL: [-0.3, -0.3, 0.5, -0.6, -0.6, 0.6], footR: [0.3, -0.3, 0.5, 0.6, -0.6, 0.6] }
	})
} as const;

export type Build = { woman: boolean; hair: keyof typeof HAIR; pose: Pose; girth?: number };
export const BUILDS: readonly Build[] = [
	{ woman: false, hair: 'short', pose: POSES.wades },
	{ woman: true, hair: 'tail', pose: POSES.wades, girth: 0.98 },
	{ woman: false, hair: 'mop', pose: POSES.swims, girth: 1.04 },
	{ woman: true, hair: 'long', pose: POSES.stands }
];

export type Model = { grown: Grown; bind: Bones };

/** A body in swimming trunks, or in a one-piece suit. */
export function bather({ woman, hair: cut, pose, girth = 1 }: Build, seed: number): Model {
	const bones = solve(pose, newBones());
	const frame = { woman, girth };
	const skin = fieldsOf(frame, bones);
	const m = new Mesh(bones, skin.shade);
	const bare = { paint: PAINT.bare };
	head(m, skin, { paint: PAINT.head });
	trunk(m, skin.trunk, bare);
	arms(m, skin, bare);
	legs(m, skin, bare);
	feet(m, skin, bare);
	hands(m, skin, bare, [GRASP.open, GRASP.open]);
	hair(m, HAIR[cut] as Hair, seed);
	if (woman) {
		const suit = fieldsOf(frame, bones, 0.0035, 0.014);
		trunk(m, suit.trunk, { paint: PAINT.top }, { to: 1.375 }, 0.01);
	} else {
		const cloth = fieldsOf(frame, bones, 0.009, 0.018);
		trunk(m, cloth.trunk, { paint: PAINT.bottom }, { to: 1.005 }, 0.02);
		const wide = ({ 1: y }: readonly [number, number, number]) => Math.max(0.86 - y, 0) * 0.05;
		legs(m, cloth, { paint: PAINT.bottom, push: wide }, { from: 0.62 }, 0.03);
	}
	return { grown: m.done(), bind: solve(pose, newBones()) };
}
