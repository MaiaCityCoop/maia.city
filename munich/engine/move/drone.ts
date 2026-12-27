// The small drone: a quarter of a kilogram, palm-sized, flown the way such machines fly. It has no
// brakes and no wings: to go anywhere it leans, and the lean pulls it along; air holds it back and
// wind carries it. The camera hangs in a gimbal and stays level. In racing mode the same machine
// leans three times as far, flies where you look and lets the horizon tip into the curve.
//
// Numbers from the data sheets of 249 g camera drones and of a small racing one: 12 m/s in normal
// flight, 27 m/s flat out, 5 m/s up, wind up to 10.7 m/s. The drag follows from lean and top speed.
import type { Air } from '../part';
import { newTouch } from './solids';
import type { Space } from './space';
import { type Cam, clamp, share, swing, type Wish } from './wish';

const G = 9.81;
/** Half its width with propellers: 17 cm. */
export const REACH = 0.17;
/** m/s² of drag for each (m/s)², from 16 m/s at a lean of 35 degrees. */
export const DRAG = 0.0268;
const RAD = Math.PI / 180;

/** What differs between a calm flight and a race; everything between the two is a valid flight. */
type Temper = {
	lean: number;
	speed: number;
	up: number;
	/** Seconds: how soft the sticks are, how fast a wrong speed is put right, how the view turns. */
	stick: number;
	grip: number;
	view: number;
	/** How quickly the body can change its lean, in radians a second. */
	quick: number;
	fov: number;
};
const CALM: Temper = {
	lean: 25,
	speed: 12,
	up: 4,
	stick: 0.3,
	grip: 0.5,
	view: 0.24,
	quick: 8,
	fov: 50
};
const RACE: Temper = {
	lean: 62,
	speed: 27,
	up: 11,
	stick: 0.07,
	grip: 0.22,
	view: 0.07,
	quick: 20,
	fov: 66
};

export type Drone = {
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	vz: number;
	yaw: number;
	pitch: number;
	/** Where the pilot wants to look; the gimbal follows softly. */
	yawTo: number;
	pitchTo: number;
	/** How far the body leans to the east and to the south, as a slope, and how fast that changes. */
	leanX: number;
	leanZ: number;
	tipX: number;
	tipZ: number;
	/** The sticks after their springs: ahead, side, up, each twice. */
	sticks: Float64Array;
	/** The pull of the wind as the machine has learnt it. */
	windX: number;
	windZ: number;
	/** The place it holds when nobody touches the sticks. */
	holds: boolean;
	holdX: number;
	holdY: number;
	holdZ: number;
	/** 0 calm, 1 racing; and the tip of the horizon. */
	race: number;
	roll: number;
	/** Seconds in the air, and set while it brings itself down. */
	age: number;
	/** Whether it left from a hand. */
	hand: boolean;
	landing: boolean;
};

/** Seconds the rotors take before it leaves the hand. */
const SPIN = 0.45;

/**
 * Lifts off from an open hand in front of the eyes and rises to look around. Without a hand it
 * takes over in the air, right where the eye hovers.
 */
export function launch(
	x: number,
	eye: number,
	z: number,
	yaw: number,
	pitch: number,
	space: Space,
	hand = true
): Drone {
	const d: Drone = {
		x,
		y: hand ? eye - 0.28 : eye,
		z,
		vx: 0,
		vy: 0,
		vz: 0,
		yaw,
		pitch,
		yawTo: yaw,
		pitchTo: Math.min(pitch, 0.06),
		leanX: 0,
		leanZ: 0,
		tipX: 0,
		tipZ: 0,
		sticks: new Float64Array(6),
		windX: 0,
		windZ: 0,
		holds: true,
		holdX: x,
		holdY: hand ? eye + 0.9 : eye,
		holdZ: z,
		race: 0,
		roll: 0,
		age: hand ? 0 : SPIN,
		hand,
		landing: false
	};
	if (!hand) return d;
	for (const far of [0.55, 0.4, 0.25, 0.1]) {
		at.x = x + Math.sin(yaw) * far;
		at.y = d.y;
		at.z = z - Math.cos(yaw) * far;
		if (space.nearest(at, REACH + 0.05, near)) continue;
		[d.x, d.z] = [at.x, at.z];
		break;
	}
	d.holdX = d.x + Math.sin(yaw) * 0.6;
	d.holdZ = d.z - Math.cos(yaw) * 0.6;
	return d;
}

const at = { x: 0, y: 0, z: 0 };
const near = newTouch();
const now = { ...CALM };
const wind = { x: 0, y: 0, z: 0 };

/** The wind at a place and second: slower near the ground, with gusts that wander over the city. */
export function windAt(
	air: Pick<Air, 'wind' | 'windTo'>,
	time: number,
	x: number,
	above: number,
	z: number,
	out = wind
) {
	const w = air.wind * clamp(0.3 + above / 28, 0.3, 1.15);
	const [ox, oz] = [x * 0.021, z * 0.017];
	const gust =
		0.16 * Math.sin(time * 0.71 + ox) +
		0.1 * Math.sin(time * 1.93 + oz * 2.3) +
		0.05 * Math.sin(time * 5.1 + ox * 7);
	const veer = 0.13 * Math.sin(time * 0.53 + oz) + 0.07 * Math.sin(time * 2.37 + ox * 3.1);
	const [tx, tz] = air.windTo;
	out.x = w * (tx * (1 + gust) - tz * veer);
	out.z = w * (tz * (1 + gust) + tx * veer);
	out.y = w * 0.05 * Math.sin(time * 1.3 + ox + oz);
	return out;
}

/** The speed asked for, in `want`: from the sticks, or back to the held place. */
const want = { x: 0, y: 0, z: 0 };
function ask(d: Drone, wish: Wish, above: number, h: number): void {
	const s = d.sticks;
	const k = share(h, now.stick / 2);
	const touched = wish.ahead !== 0 || wish.side !== 0 || wish.up !== 0;
	// Whoever touches the sticks is flying again.
	if (touched) d.landing = false;
	let idle = !touched;
	for (let i = 0; i < 3; i++) {
		s[i]! += ((i === 0 ? wish.ahead : i === 1 ? wish.side : wish.up) - s[i]!) * k;
		s[i + 3]! += (s[i]! - s[i + 3]!) * k;
		if (Math.abs(s[i + 3]!) > 0.02) idle = false;
	}
	if (idle || d.landing) {
		const moving = Math.hypot(d.vx, d.vy, d.vz);
		if (!d.holds) {
			// It brakes first and then keeps the place where it has come to rest.
			want.x = want.y = want.z = 0;
			if (moving > 0.35) return;
			d.holds = true;
			[d.holdX, d.holdY, d.holdZ] = [d.x, d.y, d.z];
		}
		const [ex, ey, ez] = [d.holdX - d.x, d.holdY - d.y, d.holdZ - d.z];
		const far = Math.hypot(ex, ez);
		const most = d.landing ? 7 : 1.3;
		const pull = far > 1e-6 ? Math.min(far * 1.5, most) / far : 0;
		want.x = ex * pull;
		want.z = ez * pull;
		// Coming home it first gets over the place and then goes down.
		want.y = d.landing && far > 1.2 ? 0 : clamp(ey * 1.6, d.landing ? -6 : -1.3, 1.5);
		return;
	}
	d.holds = false;
	// Low over the street it flies at the pace of a bicycle, over the roofs at full speed.
	const calm = 0.45 + 0.55 * clamp((above - 3) / 30, 0, 1);
	const v = now.speed * (calm + (1 - calm) * d.race);
	const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
	// Racing, it goes where it looks: down a tower and up again.
	const dive = d.race * d.pitch;
	const flat = s[3]! * Math.cos(dive);
	want.x = (sin * flat + cos * s[4]!) * v;
	want.z = (sin * s[4]! - cos * flat) * v;
	want.y = s[5]! * now.up + s[3]! * Math.sin(dive) * v;
}

/** Slows whatever would end in a wall. A racer has to look out alone. */
function mind(d: Drone, space: Space): void {
	const careful = 1 - d.race;
	if (careful < 0.05) return;
	const v = Math.hypot(d.vx, d.vy, d.vz);
	const see = 0.9 + (v * v) / 7;
	if (!space.nearest(d, Math.min(see, 9), near, !d.landing)) return;
	const gap = Math.max(Math.min(see, 9) - near.depth - REACH - 0.25, 0);
	const into = -(want.x * near.nx + want.y * near.ny + want.z * near.nz);
	const over = (into - Math.sqrt(5 * gap)) * careful;
	if (over <= 0) return;
	want.x += near.nx * over;
	want.y += near.ny * over;
	want.z += near.nz * over;
}

/** Leans the body towards the push that is needed, as fast as propellers can turn it. */
function lean(d: Drone, h: number): void {
	const most = Math.tan(now.lean * RAD);
	let x = ((want.x - d.vx) / now.grip - d.windX) / G;
	let z = ((want.z - d.vz) / now.grip - d.windZ) / G;
	const k = Math.min(most / Math.max(Math.hypot(x, z), 1e-6), 1);
	x *= k;
	z *= k;
	const w = now.quick;
	d.tipX += (w * w * (x - d.leanX) - 2 * w * d.tipX) * h;
	d.tipZ += (w * w * (z - d.leanZ) - 2 * w * d.tipZ) * h;
	d.leanX += d.tipX * h;
	d.leanZ += d.tipZ * h;
}

/** Metres a second at which a crown lets go of whoever is inside. */
const TWIGS = 1.5;

/** Moves by a small way at a time and glances off whatever is there. */
function fly(d: Drone, h: number, space: Space): void {
	const way = Math.hypot(d.vx, d.vy, d.vz) * h;
	const parts = Math.max(1, Math.ceil(way / (REACH * 0.5)));
	// Twigs push it back as far as it comes and a little more. Called home it comes down through them.
	const brush = d.landing ? 0 : way / parts + TWIGS * h;
	for (let i = 0; i < parts; i++) {
		at.x = d.x + (d.vx * h) / parts;
		at.y = d.y + (d.vy * h) / parts;
		at.z = d.z + (d.vz * h) / parts;
		if (!space.pushBall(at, REACH, brush)) {
			d.vx *= -0.2;
			d.vy *= -0.2;
			d.vz *= -0.2;
			return;
		}
		[d.x, d.y, d.z] = [at.x, at.y, at.z];
		const t = space.touched;
		if (t.depth === 0) continue;
		const into = d.vx * t.nx + d.vy * t.ny + d.vz * t.nz;
		if (into >= 0) continue;
		d.vx = (d.vx - 1.25 * into * t.nx) * 0.985;
		d.vy = (d.vy - 1.25 * into * t.ny) * 0.985;
		d.vz = (d.vz - 1.25 * into * t.nz) * 0.985;
	}
}

export function flyDrone(
	d: Drone,
	wish: Wish,
	dt: number,
	space: Space,
	air: Pick<Air, 'wind' | 'windTo'>,
	time: number
): Drone {
	// On the open hand the rotors come up to speed first.
	if (d.age < SPIN) {
		d.age += dt;
		return d;
	}
	d.yawTo += wish.turn;
	d.pitchTo = clamp(d.pitchTo + wish.tilt, -1.5, 0.7);
	const n = Math.max(1, Math.ceil(dt / 0.01));
	const h = dt / n;
	for (let i = 0; i < n; i++) {
		d.race += (wish.fast - d.race) * share(h, 0.35);
		if (wish.fast === 0 && d.race < 1e-3) d.race = 0;
		for (const key in now) {
			const k = key as keyof Temper;
			now[k] = CALM[k] + (RACE[k] - CALM[k]) * d.race;
		}
		d.yawTo += wish.spin * h * (1.1 + 1.1 * d.race);
		d.yaw += swing(d.yaw, d.yawTo) * share(h, now.view);
		d.pitch += (d.pitchTo - d.pitch) * share(h, now.view);
		const floor = space.floor(d.x, d.y, d.z);
		const above = d.y - floor;
		ask(d, wish, above, h);
		if (!d.landing && d.race < 0.5) want.y = Math.max(want.y, -1.6 * (above - 0.45));
		mind(d, space);
		lean(d, h);
		const w = windAt(air, time - dt + (i + 1) * h, d.x, above, d.z);
		const [ax, ay, az] = [d.vx - w.x, d.vy - w.y, d.vz - w.z];
		const drag = -DRAG * Math.hypot(ax, ay, az);
		// It feels the wind by how far it is off, and learns the push within half a second.
		d.windX += (drag * ax - d.windX) * share(h, 0.45);
		d.windZ += (drag * az - d.windZ) * share(h, 0.45);
		d.vx += (G * d.leanX + drag * ax) * h;
		d.vz += (G * d.leanZ + drag * az) * h;
		const climb = 7 + 14 * d.race;
		d.vy += (clamp((want.y - d.vy) / 0.32, -climb, climb) + drag * ay) * h;
		fly(d, h, space);
	}
	d.age += dt;
	const side = Math.atan(d.leanX * Math.cos(d.yaw) + d.leanZ * Math.sin(d.yaw));
	d.roll += (side * 0.6 * d.race - d.roll) * share(dt, 0.09);
	if (d.race === 0) d.roll = 0;
	return d;
}

/** Sends it down to a place where somebody can stand. */
export function bringDown(d: Drone, x: number, z: number, eye: number): void {
	d.landing = d.holds = true;
	[d.holdX, d.holdY, d.holdZ] = [x, eye, z];
}

export function droneCam(d: Drone, out: Cam): Cam {
	out.x = d.x;
	out.y = d.y;
	out.z = d.z;
	out.yaw = d.yaw;
	out.pitch = d.pitch;
	out.roll = d.roll;
	out.fov = CALM.fov + (RACE.fov - CALM.fov) * d.race;
	return out;
}
