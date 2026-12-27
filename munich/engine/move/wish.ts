// What a person asks for in one step, whatever it came from: keys, a mouse, a finger or a gamepad.
// And what every way of moving gives back: a camera.

export type Wish = {
	/** -1 to 1: forward and back, right and left, up and down, turn right and left. */
	ahead: number;
	side: number;
	up: number;
	spin: number;
	/** Radians the head turned to the right and tipped up since the last step. */
	turn: number;
	tilt: number;
	/** 0 to 1: running, racing, full power. */
	fast: number;
	/** The turn comes from a finger: then a vehicle goes where one looks (lead.ts). */
	leads?: boolean;
	/** The handbrake; on foot nothing. */
	hold: boolean;
	/** The one key was pressed in this step. */
	act: boolean;
	/** The one key, or its button, is down now. */
	down?: boolean;
	/** A click or a tap on the picture: the way from the eye to what lies there. For games. */
	points?: { yaw: number; pitch: number } | null;
};

export const newWish = (): Wish => ({
	ahead: 0,
	side: 0,
	up: 0,
	spin: 0,
	turn: 0,
	tilt: 0,
	fast: 0,
	hold: false,
	act: false
});

/** An eye in the city: absolute metres; radians, 0 north and clockwise, up, and head to the right. */
export type Cam = {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	roll: number;
	/** Degrees from the lower to the upper edge of the picture. */
	fov: number;
};

export const newCam = (): Cam => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 62 });

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : Math.min(v, b));
/** The share of a gap that closes in `dt` when it closes in about `tau` seconds. */
export const share = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
/** The shorter way round from one angle to another. */
export const swing = (from: number, to: number): number => {
	const d = (to - from) % (Math.PI * 2);
	return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};
/** 0 to 1 without a jolt at either end. */
export const ease = (t: number): number => {
	const u = clamp(t, 0, 1);
	return u * u * u * (u * (u * 6 - 15) + 10);
};
