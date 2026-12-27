// A dog that waits beside its people on the west bank: it sits, looks after whoever rides, pants
// when it is warm, and sweeps the ground with its tail.
import { landAt } from '../../../eisbach/plan';
import { type Grown, type Hold, Mesh, THING } from '../body/grow';
import { PAINT } from '../body/paint';
import { STILL } from '../body/seat';
import { B, type Bones, FLOATS, JOINT, newBones, solve, turnOf, type V3 } from '../body/skeleton';
import type { Figures, Stage } from '../look/figures';
import { ROW } from '../look/shader';
import { clamp, drift, swing } from './dice';
import { stageAt } from './motion';
import { eyesOn } from './round';

/** Metres east and south, and which way it faces. */
export const DOG = { at: [899.15, -681.35], turn: 1.6 } as const;
const GROUND = landAt(...DOG.at);
/** The neck of the sitting dog; its head is grown around the joint of a head. */
const NECK: V3 = [0, 0.47, -0.17];
const FROM = JOINT[B.head]!;
const ON_NECK: Hold = [[B.head, 1]];
const TAIL: Hold = [[B.handR, 1]];

const fur = (m: Mesh, path: V3[], thick: number[], hold: Hold, sides = 12, flat = 1) =>
	m.tube(path, thick, { hold, paint: PAINT.fur, sides, flat, last: 2, mark: 0 });

function trunkAndLegs(m: Mesh): void {
	// From the haunches up to the neck, the back slanting as it does when a dog sits.
	const back: V3[] = [
		...([
			[0, 0.05, 0.2],
			[0, 0.1, 0.2],
			[0, 0.17, 0.165],
			[0, 0.25, 0.105]
		] as const),
		...([
			[0, 0.33, 0.035],
			[0, 0.4, -0.05],
			[0, 0.455, -0.11],
			[0, 0.5, -0.16],
			[0, 0.54, -0.18]
		] as const)
	];
	fur(m, back, [0.045, 0.1, 0.125, 0.122, 0.118, 0.112, 0.092, 0.07, 0.05], THING, 16, 0.86);
	for (const s of [-1, 1]) {
		fur(
			m,
			[
				[s * 0.065, 0.4, -0.09],
				[s * 0.07, 0.24, -0.135],
				[s * 0.066, 0.12, -0.145],
				[s * 0.066, 0.03, -0.155],
				[s * 0.066, 0.018, -0.2]
			],
			[0.05, 0.036, 0.024, 0.024, 0.02],
			THING,
			8
		);
		fur(
			m,
			[
				[s * 0.09, 0.16, 0.13],
				[s * 0.12, 0.13, 0.05],
				[s * 0.115, 0.06, 0.0],
				[s * 0.11, 0.025, -0.02],
				[s * 0.11, 0.02, -0.09]
			],
			[0.075, 0.075, 0.045, 0.026, 0.02],
			THING,
			8
		);
	}
}

const head = (x: number, y: number, z: number): V3 => [FROM[0] + x, FROM[1] + y, FROM[2] + z];
function skull(m: Mesh): void {
	fur(
		m,
		[
			head(0, -0.05, 0.05),
			head(0, 0.02, 0.045),
			head(0, 0.055, 0.0),
			head(0, 0.045, -0.06),
			head(0, 0.022, -0.1),
			head(0, 0.012, -0.15),
			head(0, 0.008, -0.178)
		],
		[0.055, 0.07, 0.074, 0.062, 0.042, 0.034, 0.022],
		ON_NECK,
		14,
		0.92
	);
	for (const s of [-1, 1]) {
		fur(
			m,
			[
				head(s * 0.045, 0.105, 0.015),
				head(s * 0.078, 0.1, 0.01),
				head(s * 0.09, 0.05, 0.0),
				head(s * 0.085, 0.005, -0.012)
			],
			[0.012, 0.024, 0.026, 0.01],
			ON_NECK,
			8,
			0.45
		);
		m.tube([head(s * 0.03, 0.075, -0.066), head(s * 0.031, 0.072, -0.074)], [0.01, 0.007], {
			hold: ON_NECK,
			paint: PAINT.lens,
			sides: 6
		});
	}
	m.tube([head(0, 0.028, -0.172), head(0, 0.024, -0.19)], [0.015, 0.009], {
		hold: ON_NECK,
		paint: PAINT.dark,
		sides: 8
	});
}

/** Bars of fur, thick and thin along their way. */
export function growDog(): Grown {
	const m = new Mesh(solve(STILL, newBones()), { at: () => 1 } as never);
	trunkAndLegs(m);
	skull(m);
	const hand = JOINT[B.handR]!;
	fur(
		m,
		[0, 1, 2, 3, 4].map((i): V3 => [hand[0], hand[1] - 0.012 * i, hand[2] + 0.065 * i]),
		[0.028, 0.032, 0.034, 0.026, 0.008],
		TAIL,
		8
	);
	return m.done();
}

const bones: Bones = newBones();
const stage: Stage = new Float64Array(12);
/** Puts one bone somewhere: which way it looks, how far down, and its joint. */
function put(bone: number, at: V3, yaw: number, lean: number, roll = 0): void {
	const o = bone * FLOATS;
	turnOf(bones, yaw, lean, roll, o);
	for (let i = 0; i < 3; i++) bones[o + 9 + i] = at[i]!;
}

export class Dog {
	constructor(
		private readonly figures: Pick<Figures, 'show' | 'pose' | 'set'>,
		private readonly row: number
	) {
		figures.set(row, ROW.top, 0x7a5532, 0);
		figures.set(row, ROW.state, [0.5, 0.5, 0], 0.6);
		solve(STILL, bones);
	}

	update(time: number, there: boolean, fine: (x: number, y: number, z: number) => number): void {
		const [x, z] = DOG.at;
		const model = there ? fine(x, GROUND, z) : -1;
		this.figures.show(this.row, model);
		if (model < 0) return;
		const after = clamp(swing(DOG.turn, Math.atan2(eyesOn.x - x, z - eyesOn.z)), -1.2, 1.2);
		const pant = Math.sin(time * 16) * 0.006;
		put(B.thing, [0, 0, 0], 0, 0.012 * Math.sin(time * 2.1));
		const up = 0.04 * drift(time, 5, 0.6);
		put(B.head, [NECK[0], NECK[1] + pant, NECK[2]], after, -0.05 + up, 0.22 * drift(time, 9, 0.35));
		const wag = Math.max(drift(time, 12, 0.5), 0) * Math.sin(time * 9);
		put(B.handR, [0, 0.055, 0.26], 0.5 * wag, 0);
		this.figures.pose(this.row, bones, stageAt(stage, x, GROUND, z, DOG.turn, 1));
	}
}
