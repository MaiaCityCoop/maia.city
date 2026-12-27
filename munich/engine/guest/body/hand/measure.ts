// A right hand in numbers, in millimetres: the origin is the middle of the wrist, x points away
// from the thumb, y to the fingertips and z out of the back of the hand. The left hand is its
// mirror image. Lengths follow the means of adult hands (188 mm long, 84 mm broad); every finger
// lies straight, so that all its bends come from the bones.
export type V3 = readonly [number, number, number];

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(a[0], a[1], a[2]) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'] as const;
export type FingerName = (typeof FINGERS)[number];

/** One finger: its first joint, the way it points, which way its nail looks, and its three bones. */
export type Finger = {
	name: FingerName;
	base: V3;
	way: V3;
	/** Out of the nail, and across from the thumb's side to the other. */
	up: V3;
	side: V3;
	/** From joint to joint, and from the last joint to the tip. */
	bones: readonly [number, number, number];
	/** Thickness against the middle finger's. */
	thick: number;
};

function finger(
	name: FingerName,
	base: V3,
	way: V3,
	nail: V3,
	bones: Finger['bones'],
	thick: number
): Finger {
	const along = unit(way);
	const up = unit(add(nail, along, -dot(nail, along)));
	return { name, base, way: along, up, side: cross(along, up), bones, thick };
}

const turned = (degrees: number, dip = 0): V3 => {
	const a = (degrees * Math.PI) / 180;
	return [-Math.sin(a), Math.cos(a), dip];
};

/** Where the thumb's own long hand bone begins, at the wrist. */
export const THUMB_ROOT: V3 = [-17, 18, -10];
const THUMB_WAY = unit([-0.63, 0.73, -0.27]);
/** Length of that bone. */
export const THUMB_BONE = 46;

export const HAND: readonly Finger[] = [
	finger(
		'thumb',
		add(THUMB_ROOT, THUMB_WAY, THUMB_BONE),
		THUMB_WAY,
		[-0.62, -0.2, 0.72],
		[34, 30, 0],
		1.2
	),
	finger('index', [-25, 91, 1.5], turned(7), [-0.1, 0, 1], [41, 24.5, 22.5], 0.98),
	finger('middle', [-3, 95.5, 3.5], turned(0.5), [0, 0, 1], [45.5, 28.5, 23.5], 1),
	finger('ring', [17.5, 89.5, 1.5], turned(-6.5), [0.1, 0, 1], [42, 27, 23.5], 0.95),
	finger('little', [35, 79, -2.5], turned(-15), [0.22, 0, 1], [33.5, 19.5, 21], 0.84)
];

/** Metres from the first joint to the tip. */
export const longOf = (f: Finger): number => f.bones[0] + f.bones[1] + f.bones[2];
/** Where a finger's joints lie, measured from the first one. The thumb has one bone less. */
export const jointsOf = (f: Finger): number[] =>
	f.bones[2] ? [0, f.bones[0], f.bones[0] + f.bones[1]] : [0, f.bones[0]];

export type Spot = [across: number, along: number, up: number];
/** A place of the hand as a finger sees it: across, along from its first joint, towards its nail. */
export function onFinger(f: Finger, p: V3, out: Spot): Spot {
	const [x, y, z] = [p[0] - f.base[0], p[1] - f.base[1], p[2] - f.base[2]];
	out[0] = x * f.side[0] + y * f.side[1] + z * f.side[2];
	out[1] = x * f.way[0] + y * f.way[1] + z * f.way[2];
	out[2] = x * f.up[0] + y * f.up[1] + z * f.up[2];
	return out;
}
export const fromFinger = (f: Finger, across: number, along: number, up: number): V3 =>
	add(add(add(f.base, f.side, across), f.way, along), f.up, up);
