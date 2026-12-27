// On foot: walking and running with a little weight, over kerbs and stairs, carried by escalators,
// slipping along walls. The eye floats over the feet on a soft spring, so stairs are felt and not
// seen as jumps, and it nods with each step by a centimetre, less than a real head does.
import { type Space, STEP } from './space';
import { type Cam, clamp, share, type Wish } from './wish';

/** Eyes of somebody 1.8 m tall; the one zoom uses the same height. */
export const EYE = 1.7;
export const TALL = 1.8;
export const GIRTH = 0.3;
/** Metres a second: a brisk Munich walk, and a run that crosses Marienplatz in 20 seconds. */
export const WALKING = 1.5;
export const RUNNING = 5;
const G = 9.81;
/** Metres of one step, walking and running. */
const PACES = [0.74, 1.35] as const;
/** How far the head nods in a step, in metres. */
const NOD = [0.011, 0.024] as const;

export type Walker = {
	/** The feet. */
	x: number;
	y: number;
	z: number;
	vx: number;
	vz: number;
	/** Speed of a fall. */
	fall: number;
	yaw: number;
	pitch: number;
	/** The height the eye believes the feet to be at, and how fast that changes. */
	soft: number;
	sink: number;
	/** Steps taken, and how much the head nods now. */
	steps: number;
	nod: number;
};

export function standing(x: number, y: number, z: number, yaw = 0, pitch = 0): Walker {
	return { x, y, z, vx: 0, vz: 0, fall: 0, yaw, pitch, soft: y, sink: 0, steps: 0, nod: 0 };
}

const at = { x: 0, y: 0, z: 0 };

/** One small step of the feet; false when a wall took all of it. */
function tread(w: Walker, dx: number, dz: number, space: Space): boolean {
	at.x = w.x + dx;
	at.y = w.y;
	at.z = w.z + dz;
	if (space.push(at, GIRTH, TALL) && space.free(at.x, at.y, at.z, GIRTH - 0.01, TALL)) {
		w.x = at.x;
		w.z = at.z;
		return true;
	}
	// An inside only says yes or no: feel along its wall for the nearest way that is free.
	const long = Math.hypot(dx, dz);
	for (const turn of ALONG) {
		const [c, s] = [Math.cos(turn), Math.sin(turn)];
		at.x = w.x + (dx * c - dz * s) * Math.abs(c);
		at.z = w.z + (dx * s + dz * c) * Math.abs(c);
		if (long < 1e-6 || !space.free(at.x, at.y, at.z, GIRTH, TALL)) continue;
		w.x = at.x;
		w.z = at.z;
		return true;
	}
	return false;
}
const ALONG = [0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.45, -1.45] as const;

/** Feet and eyes find the floor: up a step at once, down a step at once, down a drop by falling. */
function settle(w: Walker, dt: number, space: Space): void {
	const floor = space.floor(w.x, w.y, w.z);
	if (w.y > floor + STEP) {
		w.fall += G * dt;
		w.y = Math.max(w.y - w.fall * dt, floor);
	} else w.y = floor;
	if (w.y === floor) w.fall = 0;
	// A spring without a bounce: about a fifth of a second behind, whatever the frame rate.
	const n = Math.max(1, Math.ceil(dt / 0.02));
	const h = dt / n;
	for (let i = 0; i < n; i++) {
		w.sink += (324 * (w.y - w.soft) - 36 * w.sink) * h;
		w.soft += w.sink * h;
	}
	w.soft = clamp(w.soft, w.y - 0.5, w.y + 0.5);
}

/** Moves a walker on by `dt`. Everything it needs to know of the city it asks `space`. */
export function walk(w: Walker, wish: Wish, dt: number, space: Space): Walker {
	w.yaw += wish.turn + wish.spin * dt * 1.5;
	w.pitch = clamp(w.pitch + wish.tilt, -1.35, 1.35);
	const push = Math.min(Math.hypot(wish.ahead, wish.side), 1);
	const top = WALKING + (RUNNING - WALKING) * wish.fast;
	// Backwards and sideways nobody runs.
	const facing = push ? clamp(wish.ahead / push, -1, 1) : 1;
	const speed = push * Math.min(top, facing > 0.3 ? top : WALKING * 1.4);
	const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
	const k = push ? speed / Math.hypot(wish.ahead, wish.side) : 0;
	const goX = (sin * wish.ahead + cos * wish.side) * k;
	const goZ = (sin * wish.side - cos * wish.ahead) * k;
	// A body needs a moment to get going and half a step to stand.
	const rate = share(dt, push ? 0.16 : 0.11);
	w.vx += (goX - w.vx) * rate;
	w.vz += (goZ - w.vz) * rate;
	const [fromX, fromZ] = [w.x, w.z];
	const way = Math.hypot(w.vx, w.vz) * dt;
	// Never more than half a body at a time, so nobody jumps through a thin wall.
	const parts = Math.max(1, Math.ceil(way / (GIRTH * 0.5)));
	for (let i = 0; i < parts; i++) {
		tread(w, (w.vx * dt) / parts, (w.vz * dt) / parts, space);
		if (way > 1e-5) settle(w, dt / parts, space);
	}
	if (way <= 1e-5) settle(w, dt, space);
	const [stoodX, stoodZ] = [w.x, w.z];
	at.x = w.x;
	at.y = w.y;
	at.z = w.z;
	space.carry(at, dt);
	if (at.x !== w.x || at.z !== w.z) tread(w, at.x - w.x, at.z - w.z, space);
	const went = Math.hypot(stoodX - fromX, stoodZ - fromZ);
	const pace = dt > 0 ? went / dt : 0;
	if (dt > 0 && went < way * 0.98) {
		// What the wall took is gone from the speed as well.
		w.vx = (stoodX - fromX) / dt;
		w.vz = (stoodZ - fromZ) / dt;
	}
	const run = clamp((pace - WALKING) / (RUNNING - WALKING), 0, 1);
	w.steps += went / (PACES[0] + (PACES[1] - PACES[0]) * run);
	const nod = clamp(pace / WALKING, 0, 1) * (NOD[0] + (NOD[1] - NOD[0]) * run);
	w.nod += (nod - w.nod) * share(dt, 0.25);
	return w;
}

/** Where the eyes are. `calm` 0 stills the nodding for people whom it makes sick. */
export function walkerCam(w: Walker, out: Cam, calm = 1): Cam {
	const [up, over] = [Math.cos(w.steps * Math.PI * 2), Math.sin(w.steps * Math.PI)];
	const sway = over * w.nod * 0.6 * calm;
	out.x = w.x + Math.cos(w.yaw) * sway;
	out.y = w.soft + EYE + up * w.nod * calm;
	out.z = w.z + Math.sin(w.yaw) * sway;
	out.yaw = w.yaw;
	out.pitch = w.pitch;
	out.roll = 0;
	out.fov = 62;
	return out;
}
