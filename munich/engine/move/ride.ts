// The plain type for whatever carries people: a thing with a pose at a second, doors and seats. A
// tram, a bus, a U-Bahn, an S-Bahn or a lift describes itself this way, and whoever walks, boards,
// sits by a window or gets off needs to know nothing else about it.
//
// Every place inside is told in the frame of its own body: metres to its left, up from the ground it
// rolls on, and ahead of its middle. The models of the traffic use the same frame.

/** To the left, up, ahead. */
export type Local = readonly [left: number, up: number, ahead: number];

/** Where a rigid body is: its middle on the ground (or the rails) and its way forward, unit length. */
export type Pose = {
	x: number;
	y: number;
	z: number;
	fx: number;
	fy: number;
	fz: number;
	/** How far the front wheels turn to the left, and how far the body leans to its left: radians. */
	steer: number;
	lean?: number;
};

export type Door = {
	/** The middle of the sill, where a foot comes down. */
	at: Local;
	wide: number;
	/** 1 opens to the left of the body, -1 to its right. */
	side: 1 | -1;
};

export type Seat = {
	/** The floor under it. */
	at: Local;
	/** Where its eyes look first: radians to the left of ahead, so a window seat looks out. */
	face: number;
	/** False for a place to stand by a window. */
	sit: boolean;
	/** True where one sits with the back to the driver: the seat is turned round. */
	back?: boolean;
	/** True for a single seat; every other one has a second beside it, towards the aisle. */
	single?: boolean;
};

/** The inside of one rigid body. A body without a floor (a car, a bicycle) is only for its driver. */
export type Cabin = {
	/** The outer shell, so nobody walks through it. */
	length: number;
	width: number;
	height: number;
	/** What can be walked on: half its width, from the back to the front, the height of the floor. */
	/** `bench` is how far a row of seats from wall to wall reaches in from its back end. */
	floor: {
		half: number;
		back: number;
		front: number;
		up: number;
		ceiling: number;
		bench?: number;
	};
	doors: readonly Door[];
	seats: readonly Seat[];
	/** Whether one can walk on into the body in front and the one behind. */
	open: { front: boolean; back: boolean };
	/** Upright poles a hand can hold, where they meet the floor. */
	poles?: readonly Local[];
	/** The floor under whoever drives, looking ahead. */
	driver?: Local;
};

/** What passengers want to know at a second. It is written into an object the asker keeps. */
export type Trip = {
	line: string;
	to: string;
	/** The stop it stands at, or the next one; '' when nobody knows. */
	stop: string;
	/** Metres a second. */
	speed: number;
	/** 0 shut, 1 open, and which side opens: 1 left, -1 right, 0 both. */
	doors: number;
	side: 1 | -1 | 0;
	/** Stops it has behind it on this way, and metres to the next one: who gets off gets up. */
	leg?: number;
	goal?: number;
	/** All stops of its run in order, where that is known; `leg` counts along them. */
	halts?: readonly { name: string }[];
};

export type Kind = 'tram' | 'bus' | 'ubahn' | 'sbahn' | 'train' | 'lift';

export type Ride = {
	/** The same thing keeps its name for as long as it runs. */
	readonly id: string;
	readonly kind: Kind;
	/** Rigid bodies from front to back: one for a bus, four for a tram, six for a U-Bahn. */
	readonly cabins: readonly Cabin[];
	/** Where one of them is. False while it is out of sight, in a depot or at the end of the line. */
	pose(time: number, body: number, out: Pose): boolean;
	trip(time: number, out: Trip): void;
	/**
	 * Seconds until it shuts its doors at the last stop there is and leaves this city; Infinity while
	 * that is not the next one. Left out by whatever never leaves.
	 */
	ends?(time: number): number;
};

/** Whoever runs vehicles: the streets, the U-Bahn, the S-Bahn. */
export type Rides = {
	/**
	 * Brings them to a second of an hour. It is asked before the camera is placed, so that a window
	 * and what it is fixed to never part; asking twice for the same second changes nothing.
	 */
	to(time: number, hour: number): void;
	/** Those with a body closer than `r` to a place, written into `out`; returns how many. */
	near(time: number, x: number, y: number, z: number, r: number, out: Ride[]): number;
};

export const newPose = (): Pose => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, steer: 0, lean: 0 });
export const newTrip = (): Trip => ({ line: '', to: '', stop: '', speed: 0, doors: 0, side: 0 });

type Out = { x: number; y: number; z: number };

/** From a place inside a body to the city. */
export function outward(p: Pose, left: number, up: number, ahead: number, out: Out): Out {
	const k = 1 / Math.max(Math.hypot(p.fx, p.fz), 1e-6);
	const [lx, lz] = [p.fz * k, -p.fx * k];
	const [ux, uy, uz] = [p.fy * lz, p.fz * lx - p.fx * lz, -p.fy * lx];
	// Leaning to the left moves whatever is up towards the left.
	const [c, s] = [Math.cos(p.lean ?? 0), Math.sin(p.lean ?? 0)];
	const [l, u] = [left * c + up * s, up * c - left * s];
	out.x = p.x + lx * l + ux * u + p.fx * ahead;
	out.y = p.y + uy * u + p.fy * ahead;
	out.z = p.z + lz * l + uz * u + p.fz * ahead;
	return out;
}

/** From the city to a place inside a body: `x` is left, `y` up and `z` ahead. */
export function inward(p: Pose, x: number, y: number, z: number, out: Out): Out {
	const [dx, dy, dz] = [x - p.x, y - p.y, z - p.z];
	const k = 1 / Math.max(Math.hypot(p.fx, p.fz), 1e-6);
	const [lx, lz] = [p.fz * k, -p.fx * k];
	const [ux, uy, uz] = [p.fy * lz, p.fz * lx - p.fx * lz, -p.fy * lx];
	const [l, u] = [dx * lx + dz * lz, dx * ux + dy * uy + dz * uz];
	const [c, s] = [Math.cos(p.lean ?? 0), Math.sin(p.lean ?? 0)];
	out.x = l * c - u * s;
	out.y = l * s + u * c;
	out.z = dx * p.fx + dy * p.fy + dz * p.fz;
	return out;
}

/** Radians, 0 north and clockwise, the way the one zoom counts: where a body heads. */
export const headingOf = (p: Pose): number => Math.atan2(p.fx, -p.fz);
