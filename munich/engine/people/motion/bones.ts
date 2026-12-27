// The skeleton everyone shares, dogs included. A body is modelled standing upright, face to the
// north (-z), right hand to the east (+x), its arms hanging; a pose turns the bones from there.
import { Euler, Matrix4, Vector3 } from 'three';

export const BONES = [
	'hips',
	'chest',
	'head',
	'upperL',
	'foreL',
	'handL',
	'upperR',
	'foreR',
	'handR',
	'thighL',
	'shinL',
	'footL',
	'thighR',
	'shinR',
	'footR',
	/** What stands on the ground and goes along: a pram, a wheelchair, a trolley case. */
	'prop',
	/** What is held upright in the right hand, free of how the arm turns: an umbrella. */
	'held'
] as const;
export type Bone = (typeof BONES)[number];
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<Bone, number>;

const PARENT: Partial<Record<Bone, Bone>> = {
	chest: 'hips',
	head: 'chest',
	upperL: 'chest',
	foreL: 'upperL',
	handL: 'foreL',
	upperR: 'chest',
	foreR: 'upperR',
	handR: 'foreR',
	thighL: 'hips',
	shinL: 'thighL',
	footL: 'shinL',
	thighR: 'hips',
	shinR: 'thighR',
	footR: 'shinR'
};

/** The joints of a body of 1.76 m, in metres. */
export const JOINT = {
	hips: [0, 0.95, 0.005],
	chest: [0, 1.1, 0.012],
	head: [0, 1.5, 0.012],
	upperL: [-0.186, 1.43, 0.008],
	foreL: [-0.192, 1.142, 0.012],
	handL: [-0.194, 0.892, 0.0],
	upperR: [0.186, 1.43, 0.008],
	foreR: [0.192, 1.142, 0.012],
	handR: [0.194, 0.892, 0.0],
	thighL: [-0.092, 0.9, 0.0],
	shinL: [-0.09, 0.483, 0],
	footL: [-0.09, 0.085, 0],
	thighR: [0.092, 0.9, 0.0],
	shinR: [0.09, 0.483, 0],
	footR: [0.09, 0.085, 0],
	prop: [0, 0, 0],
	held: [0, 0, 0]
} as const satisfies Record<Bone, readonly [number, number, number]>;

/** Turns in radians: x leans back or swings a limb forward, y turns left, z leans to the left. */
export type Turn = readonly [number, number, number];
export type Pose = Partial<Record<Bone, Turn>> & {
	/** Where the hips are moved to from standing, in metres. */
	shift?: readonly [number, number, number];
	/** The held thing's own place and turn, free of the skeleton. */
	hold?: { at: readonly [number, number, number]; turn: Turn };
};

// Yaw first, then pitch, then roll, as a head or a hip is described.
const spinOf = ([x, y, z]: Turn) => new Matrix4().makeRotationFromEuler(new Euler(x, y, z, 'YXZ'));

/** The matrix of every bone for a pose, from the standing body to where it is now. */
export function solve(pose: Pose): Matrix4[] {
	const out: Matrix4[] = [];
	for (const [i, bone] of BONES.entries()) {
		const [x, y, z] = JOINT[bone];
		const local = new Matrix4().makeTranslation(x, y, z);
		if (bone === 'prop' || bone === 'held') {
			const held = bone === 'held' && pose.hold;
			out[i] = held
				? new Matrix4().makeTranslation(...held.at).multiply(spinOf(held.turn))
				: new Matrix4();
			continue;
		}
		if (bone === 'hips' && pose.shift)
			local.premultiply(new Matrix4().makeTranslation(...pose.shift));
		local.multiply(spinOf(pose[bone] ?? [0, 0, 0]));
		local.multiply(new Matrix4().makeTranslation(-x, -y, -z));
		const parent = PARENT[bone];
		out[i] = parent ? out[B[parent]]!.clone().multiply(local) : local;
	}
	return out;
}

/** Where a point of the standing body is in a pose. */
export const moved = (m: Matrix4, p: readonly [number, number, number]) =>
	new Vector3(...p).applyMatrix4(m);
