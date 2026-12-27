// What people at the wave do with their bodies: wait with a board, ride, sit on a kerb, lean on a
// parapet. Every pose is a row of numbers around the feet, facing north; motion is added later.
import { poseOf } from './body/skeleton';

const { PI } = Math;
/** Waiting with a board: under the right or the left arm, upright beside one, or before the chest. */
export const WAIT = {
	underRight: poseOf({
		...{ at: [-0.02, 0.945, 0.01], hips: [0, 0.02, -0.04], back: [-0.03, -0.05, 0] },
		...{ left: [-0.235, 0.9, -0.05, 0.25, 0.1, 0], right: [0.305, 0.885, -0.03, 0.3, 0, 0] },
		...{ footL: [-0.12, 0.085, 0.03, -0.25, 0, 0.1], footR: [0.13, 0.085, -0.05, 0.3, 0, 0.12] },
		thing: [0.238, 1.045, -0.06, 0.03, 0.16, -PI / 2 - 0.06]
	}),
	underLeft: poseOf({
		...{ at: [0.03, 0.945, 0.01], hips: [0, 0.02, 0.04], back: [-0.02, 0.05, 0] },
		...{ left: [-0.31, 0.885, -0.03, 0.3, 0, 0], right: [0.22, 1.0, -0.2, 0.3, 0, 0.3] },
		...{ footL: [-0.13, 0.085, -0.04, -0.3, 0, 0.12], footR: [0.12, 0.085, 0.04, 0.2, 0, 0.1] },
		thing: [-0.24, 1.045, -0.07, 0, 0.12, PI / 2 + 0.06]
	}),
	upright: poseOf({
		...{ at: [-0.02, 0.95, 0.01], hips: [0, 0, -0.03], back: [-0.02, -0.02, 0] },
		...{ left: [-0.23, 0.9, -0.05, 0.2, 0, 0], right: [0.3, 1.2, -0.3, 0.12, 0.1, 0.5] },
		...{ footL: [-0.12, 0.085, 0.02, -0.25, 0, 0.1], footR: [0.12, 0.085, -0.02, 0.25, 0, 0.1] },
		thing: [0.52, 0.96, -0.36, -0.75, -PI / 2 + 0.05, 0]
	}),
	hugged: poseOf({
		...{ at: [0, 0.95, 0.015], hips: [0, -0.02, 0], back: [0.05, 0, 0], head: [0, 0.1, 0] },
		...{ left: [-0.33, 0.86, -0.17, 0.4, 0.2, 0.2], right: [0.3, 1.12, -0.17, 0.75, 0.3, -0.7] },
		...{ footL: [-0.11, 0.085, 0.01, -0.2, 0, 0.1], footR: [0.11, 0.085, -0.01, 0.25, 0, 0.1] },
		thing: [0.02, 0.95, -0.25, PI / 2, 0.98, -PI / 2]
	}),
	folded: poseOf({
		...{ at: [0.02, 0.945, 0.01], hips: [0, -0.02, 0.03], back: [0.04, 0.03, 0] },
		...{ left: [0.1, 1.17, -0.19, 0.55, 0, 1.3], right: [-0.12, 1.2, -0.215, 0.55, 0, 1.3] },
		...{ footL: [-0.13, 0.085, 0.02, -0.3, 0, 0.1], footR: [0.12, 0.085, -0.03, 0.3, 0, 0.1] },
		thing: [0.42, 0.96, 0.04, -0.6, -PI / 2 - 0.12, 0]
	})
} as const;

/** Standing on the board, left foot ahead, seen from the board: its nose looks north. Feet stand
 * across it; the hips sit low, arms out for balance, eyes where it goes. */
export const RIDE = {
	/** Deep in a turn, arms out. */
	low: poseOf({
		...{ at: [-0.13, 0.71, 0.02], hips: [1.15, 0.42, 0.05], back: [0.46, 0, -0.32] },
		head: [-0.62, -0.42, 0],
		...{ left: [-0.16, 0.77, -0.6, 0.55, -0.1, 1.3], right: [0.4, 0.74, 0.4, 0.65, 0.1, 0.35] },
		...{ footL: [-0.03, 0.12, -0.31, 1.0, 0, 0.2], footR: [0.0, 0.12, 0.36, 1.5, 0, -0.28] }
	}),
	/** Running out on to the green: the front hand points the way, the other one is held back. As
	 * the rider of November 2022. */
	reach: poseOf({
		...{ at: [-0.11, 0.76, 0.02], hips: [1.0, 0.3, 0.04], back: [0.3, 0, -0.35] },
		head: [-0.7, -0.2, 0],
		...{ left: [0.02, 1.17, -0.74, 0.15, 0.05, 1.2], right: [0.24, 1.0, 0.36, 0.7, 0.2, 0.6] },
		...{ footL: [-0.03, 0.12, -0.31, 1.0, 0, 0.2], footR: [0.0, 0.12, 0.36, 1.5, 0, -0.28] }
	}),
	/** Gliding: the arms hang, the back stays bent. As the rider in the photograph of May 2014. */
	tall: poseOf({
		...{ at: [-0.08, 0.79, 0.03], hips: [1.1, 0.38, 0.03], back: [0.4, 0, -0.26] },
		head: [-0.6, -0.3, 0],
		...{ left: [0.18, 0.74, -0.44, 0.35, 0, 0.7], right: [0.32, 0.71, 0.2, 0.45, 0, 0.3] },
		...{ footL: [-0.03, 0.12, -0.25, 1.0, 0, 0.16], footR: [0, 0.12, 0.27, 1.5, 0, -0.16] }
	})
} as const;

/** Sitting on an edge: feet hang or stand lower, forearms rest on the knees. The seat is y 0. */
export const SIT = {
	knees: poseOf({
		...{ at: [0, 0.1, 0], hips: [0, 0.12, 0], back: [0.6, 0, 0], head: [0, -0.3, 0] },
		...{ left: [-0.17, 0.33, -0.44, 0.9, 0.95, 0.4], right: [0.17, 0.33, -0.44, 0.9, 0.95, 0.4] },
		...{
			footL: [-0.19, -0.1, -0.32, -0.2, -0.05, 0.4],
			footR: [0.19, -0.1, -0.32, 0.2, -0.05, 0.4]
		}
	}),
	back: poseOf({
		...{ at: [0, 0.1, 0], hips: [0, -0.1, 0], back: [0.1, 0.05, 0], head: [0, -0.05, 0] },
		...{ left: [-0.27, 0.03, 0.16, 0.5, -1.1, 0], right: [0.27, 0.03, 0.16, 0.5, -1.1, 0] },
		...{
			footL: [-0.11, -0.36, -0.44, -0.1, -0.1, 0.1],
			footR: [0.11, -0.36, -0.44, 0.1, -0.1, 0.1]
		}
	}),
	hugging: poseOf({
		...{ at: [0, 0.1, 0], hips: [0, 0.05, 0], back: [0.5, 0, 0.1], head: [0, -0.3, 0] },
		...{ left: [0.08, 0.26, -0.47, 0.7, 0.2, 1.1], right: [-0.05, 0.3, -0.49, 0.7, 0.2, 1.1] },
		...{ footL: [-0.1, -0.12, -0.48, -0.1, 0.1, 0.12], footR: [0.1, -0.12, -0.48, 0.1, 0.1, 0.12] }
	})
} as const;

/** Leaning with the forearms on a parapet one metre high that stands before the chest. */
export const LEAN = {
	arms: poseOf({
		...{ at: [0, 0.9, 0.28], hips: [0, 0.3, 0.03], back: [0.4, 0, 0], head: [0, -0.35, 0] },
		...{ left: [0.05, 1.07, -0.2, 1.0, 0, 1.2], right: [-0.03, 1.1, -0.24, 1.0, 0, 1.2] },
		...{ footL: [-0.12, 0.085, 0.5, -0.1, 0, 0.05], footR: [0.1, 0.085, 0.3, 0.15, 0, 0.1] }
	}),
	phone: poseOf({
		...{ at: [0, 0.94, 0.12], hips: [0, 0.05, 0], back: [0.12, 0, 0], head: [0, 0.02, 0] },
		...{ left: [-0.085, 1.5, -0.3, 0.4, -0.2, 0.9], right: [0.085, 1.5, -0.3, 0.4, -0.2, 0.9] },
		...{ footL: [-0.12, 0.085, 0.14, -0.15, 0, 0.05], footR: [0.12, 0.085, 0.08, 0.2, 0, 0.05] },
		thing: [0, 1.6, -0.36, 0, 0.1, PI / 2]
	}),
	pockets: poseOf({
		...{
			at: [0.02, 0.945, 0.01],
			hips: [0, -0.02, 0.03],
			back: [0.06, 0.02, 0],
			head: [0, 0.12, 0]
		},
		...{ left: [-0.2, 0.95, -0.12, 0.75, 0, 0.6], right: [0.2, 0.95, -0.12, 0.75, 0, 0.6] },
		...{ footL: [-0.12, 0.085, 0.02, -0.2, 0, 0.05], footR: [0.12, 0.085, -0.02, 0.25, 0, 0.05] }
	})
} as const;

/** A child on somebody's shoulders, and whoever carries it. The child's zero is its seat. */
export const CARRY = {
	child: poseOf({
		...{ at: [0, 0.12, 0.02], hips: [0, 0.16, 0], back: [0.18, 0, 0], head: [0, 0.05, 0] },
		...{ left: [-0.13, 0.46, -0.22, 0.7, -0.3, 0.6], right: [0.13, 0.46, -0.22, 0.7, -0.3, 0.6] },
		...{ footL: [-0.17, -0.42, -0.3, -0.3, 0.5, 0.35], footR: [0.17, -0.42, -0.3, 0.3, 0.5, 0.35] }
	}),
	father: poseOf({
		...{ at: [0, 0.945, 0.02], hips: [0, 0, 0], back: [0.02, 0, 0], head: [0, 0.12, 0] },
		...{ left: [-0.15, 1.3, -0.23, 0.6, -0.2, 0.9], right: [0.15, 1.3, -0.23, 0.6, -0.2, 0.9] },
		...{ footL: [-0.13, 0.085, 0.02, -0.25, 0, 0.05], footR: [0.13, 0.085, -0.02, 0.25, 0, 0.05] }
	})
} as const;

/** Off the wave and back: under and out of the water, over the kerb. y 0 is a man's height below
 * his shoulders' water line in SWIM, and the kerb in the others. */
export const OUT = {
	swim: poseOf({
		...{ at: [0, 0.82, 0.42], hips: [0, 0.95, 0], back: [0.25, 0, 0], head: [0, -0.75, 0] },
		...{ left: [-0.3, 1.2, -0.42, 1.0, 0, 0.8], right: [0.42, 1.28, -0.3, 1.0, 0, 0.8] },
		...{ footL: [-0.12, 0.35, 0.95, 0, -0.9, 0.1], footR: [0.12, 0.3, 0.85, 0, -0.9, 0.1] },
		thing: [0.62, 1.27, -0.15, 0.15, -0.04, 0.05]
	}),
	press: poseOf({
		...{ at: [0, 0.42, 0.28], hips: [0, 0.7, 0], back: [0.4, 0, 0], head: [0, -0.5, 0] },
		...{ left: [-0.27, 0.06, -0.22, 0.9, -1.0, 0.8], right: [0.27, 0.06, -0.22, 0.9, -1.0, 0.8] },
		...{ footL: [-0.13, 0.085, 0.1, -0.2, -0.3, 0.5], footR: [0.14, -0.3, 0.45, 0.2, -0.4, 0.3] },
		thing: [0.75, 0.08, -0.35, 0.2, 0, 0.1]
	}),
	crouch: poseOf({
		...{ at: [0, 0.46, 0.12], hips: [0, 0.55, 0], back: [0.5, 0.1, 0.1], head: [0, -0.3, 0] },
		...{ left: [-0.2, 0.42, -0.35, 0.6, 0, 0.3], right: [0.4, 0.26, -0.2, 0.6, 0, 0.3] },
		...{ footL: [-0.13, 0.085, -0.08, -0.2, 0, 0.3], footR: [0.13, 0.1, 0.2, 0.2, -0.5, 0.3] },
		thing: [0.5, 0.3, -0.2, 0.1, 0.05, -1.1]
	}),
	thrown: poseOf({
		...{
			at: [0.2, 0.75, 0.1],
			hips: [1.3, -0.4, 0.5],
			back: [-0.35, 0.3, 0.3],
			head: [0.2, 0.3, 0]
		},
		...{ left: [-0.35, 1.5, -0.4, 1.0, 0, 0], right: [0.75, 1.35, 0.35, 1.1, 0, 0] },
		...{ footL: [-0.35, 0.25, -0.35, 1.0, 0.4, 0.4], footR: [-0.1, 0.3, 0.45, 1.5, 0.3, 0.2] }
	})
} as const;
