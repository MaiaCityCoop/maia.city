// Where the camera stands. On the wall every thing fills its tile and has its foot on one shelf that
// runs through the whole row; opened, it stands there at true size and one goes around it.
import type { Look } from './link';

export type V3 = [number, number, number];
export type Box = { low: V3; high: V3 };
export type Pose = { eye: V3; look: V3; fov: number };

const RAD = Math.PI / 180;
/** The angle of every still picture, and where a thing begins to turn. */
export const STILL = 32;
/** A long lens, as in a catalogue: nothing bulges, and a shoe and a church look equally calm. */
export const LENS = 22;
const TILT = 11 * RAD;
/** Shares of half the picture: the shelf's height, and how far a thing may reach. */
const SHELF = -0.6;
const WIDE = 0.86;
const HIGH = 0.86;
const FRONT = -0.95;

/**
 * How much of its tile a thing may fill: a little less the smaller it really is. So a hydrant does
 * not stand as tall as a church, and yet one sees both. Two metres are the middle.
 */
const share = ({ low, high }: Box): number => {
	const size = Math.max(high[0] - low[0], high[1], high[2] - low[2], 0.01);
	return Math.min(Math.max(0.84 + 0.045 * Math.log2(size / 2), 0.62), 1);
};

const cornersOf = ({ low, high }: Box, turn: number): V3[] => {
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	const out: V3[] = [];
	for (const x of [low[0], high[0]])
		for (const z of [low[2], high[2]])
			for (const y of [Math.max(low[1], 0), high[1]]) out.push([x * c + z * s, y, z * c - x * s]);
	return out;
};

/**
 * The camera for a tile. The thing turns by `turn` degrees about its foot at 0,0,0; the camera
 * follows so that it fills the tile at every angle, and the foot stays where the shelf is.
 */
export function stand(box: Box, turn: number, aspect: number) {
	const angle = turn * RAD;
	const high = Math.tan((LENS / 2) * RAD);
	const wide = high * aspect;
	const [c, s] = [Math.cos(TILT), Math.sin(TILT)];
	// The camera looks at a point over the foot, `lift` metres high for each metre of distance.
	const lift = (-SHELF * high) / (c + SHELF * high * s);
	const deep = 1 + lift * s;
	let far = 0;
	for (const [x, y, z] of cornersOf(box, angle)) {
		const near = y * s + z * c;
		const up = y * c - z * s;
		far = Math.max(
			far,
			(Math.abs(x) / (WIDE * wide) + near) / deep,
			(up + HIGH * high * near) / (lift * c + HIGH * high * deep),
			(-up - FRONT * high * near) / (-FRONT * high * deep - lift * c)
		);
	}
	far /= share(box);
	const at = lift * far;
	return {
		shelf: SHELF,
		pose: { eye: [0, at + far * s, far * c], look: [0, at, 0], fov: LENS } as Pose,
		/** Where a point of the thing lands, -1 to 1 across and up. */
		project: ([px, y, pz]: V3): [number, number] => {
			const [x, z] = [
				px * Math.cos(angle) + pz * Math.sin(angle),
				pz * Math.cos(angle) - px * Math.sin(angle)
			];
			const depth = far - (y - at) * s - z * c;
			return [x / (depth * wide), ((y - at) * c - z * s) / (depth * high)];
		}
	};
}

/** How far one stands, as a share of where the whole thing is in view: 1 is close enough to touch. */
export const distance = (near: number): number =>
	0.045 ** Math.max(near, 0) * 2.2 ** -Math.min(near, 0);

/** How far a thing reaches in a square tile, -1 to 1 across and up. */
export type Seen = { left: number; right: number; top: number };

/**
 * Many boxes leave room for wings that are folded or for a crown in summer. This draws one in to
 * what a tile of it really shows, from the front and from the side, with a little air around.
 */
export function tightened(box: Box, front: Seen, side: Seen): Box {
	const AIR = 1.1;
	const lens = Math.tan((LENS / 2) * RAD);
	const sized = (turn: number, { left, right, top }: Seen) => {
		const { eye, look } = stand(box, turn, 1).pose;
		const half = lens * Math.hypot(eye[1] - look[1], eye[2]) * AIR;
		const up = (top * half) / Math.max(Math.cos(TILT) + top * lens * Math.sin(TILT), 0.1);
		return { low: Math.min(left, 0) * half, high: Math.max(right, 0) * half, tall: look[1] + up };
	};
	const [x, z] = [sized(0, front), sized(90, side)];
	const { low, high } = box;
	return {
		low: [Math.max(low[0], x.low), low[1], Math.max(low[2], z.low)],
		high: [
			Math.min(high[0], x.high),
			Math.min(high[1], Math.max(x.tall, z.tall)),
			Math.min(high[2], z.high)
		]
	};
}

/** How far away in the city one lands to have all of it in view, in metres. */
export const reachOf = ({ low, high }: Box): number =>
	3 + 1.5 * Math.max(high[0] - low[0], high[1], high[2] - low[2]);

/** Shares of the picture's width and height that something else lies over. */
export type Covered = { right: number; below: number };
const OPEN: Covered = { right: 0, below: 0 };

/** The camera around an opened thing, which stands in the middle of what is not covered. */
export function orbit(box: Box, look: Look, aspect: number, covered = OPEN, fov = 34): Pose {
	const { low, high } = box;
	const { right, below } = covered;
	const middle: V3 = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
	const size = [high[0] - low[0], high[1] - low[1], high[2] - low[2]] as const;
	const tall = Math.tan((fov / 2) * RAD);
	const across = Math.hypot(size[0], size[2]) / 2;
	const whole =
		1.2 *
			Math.max(size[1] / 2 / tall / (1 - below), (across * 0.92) / (tall * aspect) / (1 - right)) +
		across * 0.7;
	const far = whole * distance(look.near);
	const [turn, tilt] = [look.turn * RAD, look.tilt * RAD];
	// Going close one looks at what is at eye level, not at the middle of a tower.
	const close = Math.min(Math.max(look.near, 0) * 1.4, 1);
	const level = Math.min(middle[1], 1.5);
	const aside = right * tall * aspect * far;
	const x = middle[0] + Math.cos(turn) * aside;
	const y = middle[1] + (level - middle[1]) * close - below * tall * far;
	const z = middle[2] - Math.sin(turn) * aside;
	const flat = Math.cos(tilt) * far;
	return {
		eye: [
			x + Math.sin(turn) * flat,
			Math.max(y + Math.sin(tilt) * far, 0.12),
			z + Math.cos(turn) * flat
		],
		look: [x, y, z],
		fov
	};
}
