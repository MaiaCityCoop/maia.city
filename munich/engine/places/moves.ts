// How people sit where there is no chair: on a slope with the feet downhill or stretched out down
// it, on level grass with the arms round the knees, leaning back, lying down. The table is the beer garden's at the lake,
// with these moves in the rows of moves nobody here uses.
import { gardenPoses } from '../lake/seehaus/poses';
import { type Pose, solve } from '../people/motion/bones';
import { clip, CLIPS, WIDTH } from '../people/motion/clips';

/** Whose rows are used for what, by the names the people's own code knows. */
export const MOVE = {
	slope: 'dogStand',
	knees: 'walk2',
	lounge: 'dogWalk',
	lean: 'walk1',
	lie: 'walk0'
} as const;
/**
 * Pictures for the distance show everybody on a chair. Bodies on the grass are drawn this much
 * higher and stand as much lower, so the picture's chair height ends up in the ground.
 */
export const SUNK = 0.34;

const wave = (phase: number, shift = 0) => Math.sin((phase + shift) * Math.PI * 2);
/** Hips on the ground: metres down from standing. */
const DOWN = -0.775 + SUNK;

type Leg = { thigh: number; shin: number; foot: number };
/** Turns of a leg as they look from the side, without the lean of the hips it hangs from. */
const leg = (side: 'L' | 'R', hips: number, { thigh, shin, foot }: Leg, out = 0.1): Pose => {
	const w = side === 'L' ? 1 : -1;
	return {
		[`thigh${side}`]: [thigh - hips, out * w, 0],
		[`shin${side}`]: [shin - thigh, 0, 0],
		[`foot${side}`]: [foot - shin, 0, 0]
	};
};

/** Feet a hand's breadth lower than the seat, forearms on the knees, looking out over the park. */
function slope(phase: number): Pose {
	const breath = 0.008 * wave(phase);
	const hips = -0.1;
	return {
		shift: [0, DOWN, 0],
		hips: [hips, 0, 0],
		chest: [-0.3 + breath, 0, 0],
		head: [0.2, 0, 0],
		upperL: [0.62, 0, -0.1],
		foreL: [1.05, -0.55, 0],
		upperR: [0.55, 0, 0.1],
		foreR: [1.2, 0.6, 0],
		...leg('L', hips, { thigh: 1.92, shin: 0.22, foot: -0.32 }),
		...leg('R', hips, { thigh: 1.84, shin: 0.36, foot: -0.32 })
	};
}

/** On level grass, hands clasped before the shins. */
function knees(): Pose {
	const hips = -0.12;
	return {
		shift: [0, DOWN, 0],
		hips: [hips, 0, 0],
		chest: [-0.25, 0, 0],
		head: [0.18, 0, 0],
		upperL: [0.5, 0, -0.14],
		foreL: [1.15, -0.55, 0],
		upperR: [0.5, 0, 0.14],
		foreR: [1.15, 0.55, 0],
		...leg('L', hips, { thigh: 2.32, shin: 0.6, foot: 0 }),
		...leg('R', hips, { thigh: 2.25, shin: 0.5, foot: 0 })
	};
}

/** Leaning back on both hands, one leg long, the other drawn up. */
function lounge(): Pose {
	const hips = 0.26;
	return {
		shift: [0, DOWN, 0],
		hips: [hips, 0, 0],
		chest: [0.1, 0, 0],
		head: [-0.22, 0, 0],
		upperL: [-0.78, 0, -0.16],
		foreL: [0.1, 0, 0],
		handL: [-0.9, 0, 0],
		upperR: [-0.78, 0, 0.16],
		foreR: [0.1, 0, 0],
		handR: [-0.9, 0, 0],
		...leg('L', hips, { thigh: 1.58, shin: 1.44, foot: 1.35 }),
		...leg('R', hips, { thigh: 2.28, shin: 0.55, foot: 0 }, 0.16)
	};
}

/** The same on a slope that falls away before the feet: legs long and downhill, weight on the arms. */
function lean(): Pose {
	const [hips, fall] = [0.22, 0.4];
	return {
		shift: [0, DOWN, 0],
		hips: [hips, 0, 0],
		chest: [0.1, 0, 0],
		head: [-0.2, 0, 0],
		upperL: [-1.12, 0, -0.2],
		foreL: [0.16, 0, 0],
		handL: [-0.7, 0, 0],
		upperR: [-1.05, 0, 0.2],
		foreR: [0.12, 0, 0],
		handR: [-0.7, 0, 0],
		...leg('L', hips, { thigh: 1.6 - fall, shin: 1.42 - fall, foot: 1.3 - fall }, 0.14),
		...leg('R', hips, { thigh: 1.98 - fall, shin: 1 - fall, foot: 0.3 - fall }, 0.12)
	};
}

/** On the back, a hand under the head. */
function lie(): Pose {
	const hips = 1.5;
	return {
		shift: [0, DOWN - 0.03, 0],
		hips: [hips, 0, 0],
		chest: [-0.02, 0, 0],
		head: [-0.35, 0, 0],
		upperL: [0.25, 0, -0.3],
		foreL: [0.9, -0.6, 0],
		upperR: [2.5, 0, 0.75],
		foreR: [2.1, 0.5, 0],
		...leg('L', hips, { thigh: 1.6, shin: 1.5, foot: 1.2 }),
		...leg('R', hips, { thigh: 2.3, shin: 0.6, foot: 0 })
	};
}

const OWN: Record<keyof typeof MOVE, (phase: number) => Pose> = { slope, knees, lounge, lean, lie };

/** The table of poses for everybody at the two places. */
export function placePoses(): Float32Array {
	const out = gardenPoses();
	for (const [name, at] of Object.entries(OWN)) {
		const { row, poses } = CLIPS[clip(MOVE[name as keyof typeof MOVE])]!;
		for (let k = 0; k < poses; k++)
			solve(at(k / poses)).forEach(({ elements: e }, i) => {
				for (let r = 0; r < 3; r++)
					for (let c = 0; c < 4; c++) out[((row + k) * WIDTH + i * 3 + r) * 4 + c] = e[c * 4 + r]!;
			});
	}
	return out;
}
export const POSES = OWN;
