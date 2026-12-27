// How one sits at a beer table: forearms on the boards, leaning in to be heard, a mug that goes up
// now and then, a head on a hand. The city's own people sit upright in café chairs, so the garden
// has a table of poses of its own in the same places of the same shape; the shaders do not notice.
import { Matrix4 } from 'three';
import { B, moved, type Pose, solve, type Turn } from '../../people/motion/bones';
import { bakePoses, CLIPS, WIDTH } from '../../people/motion/clips';

const wave = (phase: number, times: number, shift = 0) =>
	Math.sin((phase * times + shift) * Math.PI * 2);
/** Rises from 0 to 1 and falls again between two moments of a round. */
const swell = (phase: number, from: number, up: number, down: number, to: number) => {
	const ease = (t: number) => {
		const c = Math.min(Math.max(t, 0), 1);
		return c * c * (3 - 2 * c);
	};
	return ease((phase - from) / (up - from)) * (1 - ease((phase - down) / (to - down)));
};

/** Hips on a bench 47 cm high, knees under the table, feet drawn back a little. */
const seated: Pose = {
	shift: [0, -0.395, 0.03],
	hips: [-0.05, 0, 0],
	thighL: [1.6, 0.13, 0],
	shinL: [-1.72, 0, 0],
	footL: [0.17, 0, 0],
	thighR: [1.58, -0.1, 0],
	shinR: [-1.4, 0, 0],
	footR: [-0.12, 0, 0]
};

/** Arms on the boards: folded, or a hand at the handle of the mug. Found by a search for the pose
 * that brings the palm there with the elbow just over the table. */
const FOLDED = {
	upperL: [0.78, -0.41, -0.67],
	foreL: [1.31, -0.48, 0.21],
	upperR: [0.95, -0.43, 0.13],
	foreR: [1.46, 1.29, 0.02]
} as const satisfies Pose;
const GRIP = { upperR: [0.87, -0.03, 0.48], foreR: [1.28, 0.49, -0.16] } as const satisfies Pose;
const AT_MOUTH = { upperR: [1.3, -0.4, 0.13], foreR: [2, 0.68, -0.08] } as const satisfies Pose;
const CHEEK = { upperL: [1.18, 0, 0.03], foreL: [2.29, -0.73, -0.01] } as const satisfies Pose;

const between = (a: Turn, b: Turn, t: number): Turn => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];

/** Listening: both forearms on the boards, the head follows whoever speaks. */
function listen(phase: number): Pose {
	const nod = Math.max(wave(phase, 1, 0.6), 0) * wave(phase, 7);
	return {
		...seated,
		...FOLDED,
		chest: [-0.22 + 0.01 * wave(phase, 3), 0.04 * wave(phase, 1), 0.02 * wave(phase, 1, 0.3)],
		head: [0.13 + 0.05 * nod, 0.42 * wave(phase, 1, 0.15) + 0.12 * wave(phase, 2), 0.03]
	};
}

/** Telling: one hand speaks along, the body leans in for the end of the story. */
function tell(phase: number): Pose {
	const beat = swell(phase, 0.05, 0.16, 0.55, 0.7) * (0.7 + 0.3 * wave(phase, 6));
	const lean = swell(phase, 0.3, 0.5, 0.7, 0.95);
	return {
		...seated,
		...FOLDED,
		chest: [-0.22 - 0.1 * lean, 0.08 * wave(phase, 1), 0.03 * wave(phase, 2)],
		head: [0.12 + 0.1 * lean + 0.04 * wave(phase, 5), 0.24 * wave(phase, 2, 0.1), 0.05 * beat],
		upperR: between(FOLDED.upperR, [0.85, 0.05, 0.42], beat),
		foreR: between(FOLDED.foreR, [1.7, 0.1, -0.1], beat),
		handR: [0.15 * beat, 0, 0.35 * beat]
	};
}

/** The mug: a hand at its handle on the table, then up, a long draught, and down again. */
export function drink(phase: number): Pose {
	const up = lifted(phase);
	return {
		...seated,
		chest: [-0.2 + 0.16 * up, 0, 0],
		head: [0.12 + 0.12 * up, 0.24 * wave(phase, 1, 0.45) * (1 - up), 0],
		upperL: FOLDED.upperL,
		foreL: FOLDED.foreL,
		upperR: between(GRIP.upperR, AT_MOUTH.upperR, up),
		foreR: between(GRIP.foreR, AT_MOUTH.foreR, up)
	};
}
const lifted = (phase: number) => swell(phase, 0.12, 0.24, 0.42, 0.55);

/** Where the mug is while somebody drinks: its handle in the palm, tipped when at the lips. */
export function mugAt(phase: number): Matrix4 {
	const palm = moved(solve(drink(phase))[B.handR]!, [0.182, 0.795, -0.035]);
	const tip = new Matrix4().makeRotationX(1.12 * swell(phase, 0.2, 0.28, 0.38, 0.47));
	return new Matrix4()
		.makeTranslation(palm.x, palm.y, palm.z)
		.multiply(tip)
		.multiply(new Matrix4().makeTranslation(-0.078, -0.09, 0));
}

/** Laughing: the head goes back and the shoulders shake, else the cheek rests in a hand. */
function laugh(phase: number): Pose {
	const joy = swell(phase, 0.3, 0.4, 0.62, 0.78);
	const shake = joy * wave(phase, 5) * 0.02;
	return {
		...seated,
		chest: [-0.3 + 0.24 * joy + shake, 0.08 * (1 - joy), 0.05 * (1 - joy)],
		head: [0.2 + 0.24 * joy + shake, 0.22, 0.12 * (1 - joy)],
		upperL: between(CHEEK.upperL, FOLDED.upperL, joy),
		foreL: between(CHEEK.foreL, FOLDED.foreL, joy),
		upperR: FOLDED.upperR,
		foreR: FOLDED.foreR
	};
}

const OWN: Record<string, (phase: number) => Pose> = {
	sit: listen,
	talk: tell,
	dine: drink,
	rest: laugh
};

/** The city's table with the garden's poses in the places of its café guests. */
export function gardenPoses(): Float32Array {
	const out = bakePoses();
	for (const { name, row, poses } of CLIPS) {
		const at = OWN[name];
		if (!at) continue;
		for (let k = 0; k < poses; k++) {
			const bones = solve(at(k / poses));
			// The bone that carries prams elsewhere carries the mug here.
			if (name === 'dine') bones[B.prop] = mugAt(k / poses);
			bones.forEach((m, i) => {
				for (let r = 0; r < 3; r++)
					for (let c = 0; c < 4; c++)
						out[((row + k) * WIDTH + i * 3 + r) * 4 + c] = m.elements[c * 4 + r]!;
			});
		}
	}
	return out;
}
