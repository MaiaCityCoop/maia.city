// How a camera is carried. Nobody holds one still and nothing that rolls or floats runs true: each
// way of carrying has a small movement of its own, worked out from the second alone, so a film
// shakes alike whenever it is played.
export type Carriage = 'tripod' | 'dolly' | 'shoulder' | 'drone' | 'boat' | 'tram';

/** Metres to the right, up and ahead; radians to the right, up, and tipped to the left. */
export type Sway = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };

const TURN = Math.PI * 2;
const hash = (n: number) => {
	const v = Math.sin(n * 91.3458 + 4.1) * 47453.5453;
	return v - Math.floor(v);
};
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/**
 * Between -1 and 1, around a rhythm but never quite in it: three waves whose lengths share no
 * common measure, so nobody sees them come round again.
 */
function wave(second: number, hertz: number, seed: number): number {
	const t = second * hertz * TURN;
	const a = Math.sin(t + hash(seed) * TURN);
	const b = Math.sin(t * 0.618 + hash(seed + 0.3) * TURN);
	const c = Math.sin(t * 1.7321 + hash(seed + 0.7) * TURN);
	return (a + 0.7 * b + 0.4 * c) / 2.1;
}

type Going = { second: number; gone: number; pace: number; seed: number };
type Way = (at: Going, out: Sway) => void;

/** Metres of one step, and between two joints of a rail. */
const STEP = 0.74;
const RAIL = 15;

/** Rubber wheels on boards: only as long as they roll. */
const dolly: Way = ({ second: t, pace, seed }, out) => {
	const roll = smooth(0, 0.4, pace);
	out.y = 0.0016 * roll * wave(t, 1.1, seed) + 0.0004 * roll * wave(t, 4.3, seed + 1);
	out.x = 0.001 * roll * wave(t, 0.7, seed + 2);
	out.roll = 0.0007 * roll * wave(t, 0.6, seed + 3);
	out.pitch = 0.0004 * roll * wave(t, 1.3, seed + 4);
};

/** A body breathes, shifts its weight, trembles a little, and nods with every step. */
const shoulder: Way = ({ second: t, gone, pace, seed }, out) => {
	const walks = smooth(0.25, 1, pace);
	const step = (gone / STEP) * TURN;
	out.x = 0.012 * wave(t, 0.33, seed) + 0.011 * walks * Math.cos(step / 2);
	out.y = 0.005 * wave(t, 0.26, seed + 1) + 0.014 * walks * Math.cos(step);
	out.z = 0.006 * wave(t, 0.29, seed + 2);
	out.yaw = 0.0035 * wave(t, 0.41, seed + 3) + 0.0004 * wave(t, 6.1, seed + 4);
	out.pitch = 0.003 * wave(t, 0.47, seed + 5) + 0.0005 * wave(t, 5.3, seed + 6);
	out.pitch += 0.0022 * walks * Math.cos(step + 0.8);
	out.roll = 0.004 * wave(t, 0.31, seed + 7) + 0.004 * walks * Math.cos(step / 2 + 0.5);
};

/** It hangs in the wind and corrects itself; the head under it stays level. */
const drone: Way = ({ second: t, seed }, out) => {
	out.x = 0.08 * wave(t, 0.13, seed);
	out.y = 0.05 * wave(t, 0.17, seed + 1);
	out.z = 0.06 * wave(t, 0.11, seed + 2);
	out.yaw = 0.0025 * wave(t, 0.19, seed + 3);
	out.pitch = 0.0012 * wave(t, 0.23, seed + 4);
	out.roll = 0.0025 * wave(t, 0.21, seed + 5);
};

/** Small water: the boat rolls most, and everybody in it leans with it. */
const boat: Way = ({ second: t, seed }, out) => {
	out.y = 0.032 * wave(t, 0.34, seed);
	out.x = 0.03 * wave(t, 0.12, seed + 1);
	out.z = 0.02 * wave(t, 0.4, seed + 2);
	out.roll = 0.021 * wave(t, 0.29, seed + 3);
	out.pitch = 0.011 * wave(t, 0.37, seed + 4);
	out.yaw = 0.012 * wave(t, 0.08, seed + 5);
};

/** A seat in a tram: the springs, the sway between the rails, and a knock at every joint. */
const tram: Way = ({ second: t, gone, pace, seed }, out) => {
	const runs = smooth(0.3, 4, pace);
	const since = (((gone % RAIL) + RAIL) % RAIL) / Math.max(pace, 0.5);
	const knock = Math.sin(since * TURN * 5) * Math.exp(-since * 9) * (1 - Math.exp(-since * 60));
	out.y = runs * (0.0045 * wave(t, 1.4, seed) + 0.0009 * wave(t, 6.7, seed + 1) + 0.004 * knock);
	out.x = runs * 0.007 * wave(t, 0.8, seed + 2);
	out.roll = runs * 0.0045 * wave(t, 0.7, seed + 3);
	out.pitch = runs * (0.0015 * wave(t, 1.2, seed + 4) + 0.0009 * knock);
};

export const SWAYS: Record<Carriage, Way> = {
	tripod: () => {},
	dolly,
	shoulder,
	drone,
	boat,
	tram
};

const sway: Sway = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };

/**
 * The movement at a second, after `gone` metres at `pace` metres a second. The object is the same
 * every time.
 */
export function swayAt(
	how: Carriage,
	second: number,
	gone: number,
	pace: number,
	seed: number
): Readonly<Sway> {
	sway.x = sway.y = sway.z = sway.yaw = sway.pitch = sway.roll = 0;
	SWAYS[how]({ second, gone, pace, seed }, sway);
	return sway;
}
