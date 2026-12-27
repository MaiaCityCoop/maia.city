// What somebody is doing, told so that a body can follow: where the eye is, what one stands on,
// and what the hands are for. Whoever moves the walker fills this in; the body reads nothing else.
import { Matrix4, Vector3 } from 'three';
import { headingOf, type Local, newPose, outward, type Pose } from '../../move/ride';
import { type Cam, newCam } from '../../move/wish';

export type Does =
	/** Hangs, swings along, lies in the lap. */
	| 'hang'
	/** Closes around something round: a pole, a rail, a handlebar, an oar. */
	| 'hold'
	/** Pushes with one finger. */
	| 'press'
	/** Lies flat on an edge, a table, the side of a boat, the waist of whoever rides in front. */
	| 'rest'
	/** Out over the kerb with the thumb up. */
	| 'thumb'
	| 'wave';
export type Grasp = {
	does: Does;
	/** Another number means another thing: the hand lets go and reaches again. */
	id: number;
	/** On the thing, in the frame of the floor: left, up, ahead. */
	at: [number, number, number];
	/** Along something round; out of something flat. */
	way: [number, number, number];
	/** Half its thickness in metres. */
	thick: number;
};
export type Sit = {
	/** The floor under the seat, radians to the left of ahead, and how high one sits over it. */
	at: Local;
	face: number;
	high: number;
	/** Where the feet belong, right one first: pedals, pegs, stretchers. Null: on the floor. */
	feet: readonly [Local, Local] | null;
};

export type Doing = {
	/** The eye in the city, as the picture shows it. */
	eye: Cam;
	/** The name of what one is on, '' for the ground, and where it is. */
	on: string;
	floor: Pose;
	/** Height of the floor under a foot, in the floor's own frame. */
	up(left: number, ahead: number): number;
	/** Where one stands and how fast one goes there, metres and m/s in that frame. */
	left: number;
	ahead: number;
	goLeft: number;
	goAhead: number;
	/** Steps taken, as the nodding of the eye counts them; -1 lets the body count. */
	steps: number;
	sits: Sit | null;
	/** Right and left. */
	hands: readonly [Grasp, Grasp];
	/** How the ride pushes, m/s² to the left and ahead. */
	pushLeft: number;
	pushAhead: number;
	/** 0 to 1: how much of one's breath is seen. */
	cold: number;
	/** 0 under the sky, 1 under a roof with windows, 2 with lamps on the ceiling as well. */
	roof: 0 | 1 | 2;
};
export type DoingNow = Doing & {
	/** Puts the eye over a place of the floor, looking the way the floor heads. */
	eyeAt(left: number, up: number, ahead: number): void;
	frame(): Matrix4;
};

const newGrasp = (): Grasp => ({ does: 'hang', id: 0, at: [0, 1, 0], way: [0, 1, 0], thick: 0 });

/** The frame of a floor as a matrix: x to the right, y up, z back. */
export function frameOf(p: Pose, out: Matrix4): Matrix4 {
	outward(p, -1, 0, 0, X);
	outward(p, 0, 1, 0, Y);
	outward(p, 0, 0, -1, Z);
	O.set(p.x, p.y, p.z);
	return out.makeBasis(X.sub(O), Y.sub(O), Z.sub(O)).setPosition(O);
}
const [X, Y, Z, O] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

export function newDoing(): DoingNow {
	const floor: Pose = { ...newPose(), fz: -1 };
	const frame = new Matrix4();
	const doing: DoingNow = {
		eye: { ...newCam(), y: 1.7 },
		on: '',
		floor,
		up: () => 0,
		...{ left: 0, ahead: 0, goLeft: 0, goAhead: 0, steps: -1, sits: null },
		hands: [newGrasp(), newGrasp()],
		...{ pushLeft: 0, pushAhead: 0, cold: 0, roof: 0 },
		eyeAt(left, up, ahead) {
			outward(doing.floor, left, up, ahead, doing.eye);
			doing.eye.yaw = headingOf(doing.floor);
		},
		frame: () => frameOf(doing.floor, frame)
	};
	return doing;
}
