// Where the eye of a mover is: in their head, behind their vehicle, or as high over them as the one
// zoom says. Every change of it is soft, so nothing here ever jolts.
import type { Walls } from '../../city/outlines';
import { reach, type View, WALK } from '../zoom';
import { between, viewCam } from './camera';
import { lends } from './lent';
import type { Mover, Town } from './mover';
import { walkerCam } from './walk';
import { type Cam, clamp, newCam, share, swing } from './wish';

const nowhere = (_x: number, _z: number) => 0;
const ground = { x: 0, z: 0, soft: 0, all: nowhere };
lends(() => (ground.all = nowhere));
/** Near the walker the ground is what the feet feel; farther off it is the city's. */
const underFeet = (x: number, z: number) =>
	Math.abs(x - ground.x) < 3 && Math.abs(z - ground.z) < 3 ? ground.soft : ground.all(x, z);
const plain: Cam = newCam();

/** The eyes follow something that leaves the hand, before the picture goes along with it. */
export function gaze(eye: Cam, at: { x: number; y: number; z: number }, dt: number): void {
	const [dx, dy, dz] = [at.x - eye.x, at.y - eye.y, at.z - eye.z];
	const far = Math.hypot(dx, dz);
	const k = share(dt, 0.14);
	eye.pitch += (Math.atan2(dy, far) - eye.pitch) * k;
	if (far > 0.05) eye.yaw += swing(eye.yaw, Math.atan2(dx, -dz)) * k;
}

/** The most the zoom covers in a second: from the skyline to the street in two. */
const RUSH = 0.62;
/** And how fast it gets there. */
const HASTE = 4;

/** Brings the zoom towards `to` with a soft start and a soft end, no faster than `most`. */
export function sink(m: Mover, to: number, dt: number, most = RUSH): number {
	const n = Math.max(1, Math.ceil(dt / 0.01));
	const h = dt / n;
	let { zoom } = m.view;
	for (let i = 0; i < n; i++) {
		const pull = clamp(100 * (to - zoom) - 20 * m.pace, -HASTE, HASTE);
		const was = m.pace;
		m.pace = clamp(was + pull * h, -RUSH, RUSH);
		// Too fast for this height: it brakes, but not all at once.
		if (Math.abs(m.pace) > most)
			m.pace = Math.sign(m.pace) * Math.max(Math.abs(was) - HASTE * h, most);
		zoom += m.pace * h;
	}
	if (Math.abs(to - zoom) < 1e-5 && Math.abs(m.pace) < 1e-4) {
		m.pace = 0;
		return to;
	}
	return clamp(zoom, 0, 1);
}

const near: View = { x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 };
const high: Cam = newCam();
/** The roofs may lift the eye by about the way it has gone back, and by less at first: so it rises
 * with the zoom and not all at once. */
const rises = (back: number) => (1.25 * back * back) / (back + 2);
/** Metres over the ground up to which a wall behind one is looked for. */
const AMONG = 110;
/** Near the ground every step of the eye shows, high up hardly any: for each metre of its height
 * so much harder may walls and roofs pull it. */
const GENTLE = 170;
/** Seconds the eye looks ahead of itself, rising and sinking. */
const SOON = 0.25;
const SINKS = 0.4;

type Pull = { w: number; most: number; dt: number };
/** A soft way to where something wants to be: no jolt at either end, and never pulled harder than
 * `most` metres for a second and a second. */
function drawn(is: number, speed: number, to: number, { w, most, dt }: Pull): [number, number] {
	const n = Math.max(1, Math.ceil(dt / 0.01));
	const h = dt / n;
	for (let i = 0; i < n; i++) {
		speed += clamp(w * w * (to - is) - 2 * w * speed, -most, most) * h;
		is += speed * h;
	}
	return is < 0 ? [0, 0] : [is, speed];
}

/** Metres straight back from a place to the first wall higher than the eye, from `on` to `far`. */
function room({ x, z, yaw }: View, y: number, walls: Walls, on: number, far: number): number {
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	const step = Math.max(0.6, far / 60);
	for (let s = on + step; s < far + 1; s += step) {
		const roof = walls.roof(x - sin * s, z + cos * s);
		if (roof !== null && roof + 1.5 > y) return Math.max(s - step - 0.5, 0);
	}
	return Infinity;
}

/** A way back that comes to rest before a wall instead of ending at it. */
const short = (way: number, free: number) =>
	way <= free / 2 ? way : free * (1 - free / (4 * Math.max(way, 1e-3)));

/** How much the roofs lift an eye that hangs `pull` metres nearer than its zoom says. One that sinks
 * stays over a house until it has left it. */
function roofs(v: View, zoom: number, pull: number, town: Town, sinks: boolean): number {
	near.x = v.x + Math.sin(v.yaw) * pull;
	near.z = v.z - Math.cos(v.yaw) * pull;
	near.yaw = v.yaw;
	near.tilt = v.tilt;
	near.zoom = zoom;
	viewCam(near, underFeet, town.walls, high);
	const { x, y, z } = high;
	viewCam(near, underFeet, undefined, high);
	const over = sinks && (town.walls?.roof(x, z) ?? null) !== null;
	return over ? y - high.y : Math.min(y - high.y, rises(reach(near.zoom)));
}

/** What the roofs ask for on the way the zoom takes in the next moments, not only at its end: there
 * a sinking eye may be down in the street already, behind the house it had to pass over. */
function roofsAhead(m: Mover, pull: number, town: Town): number {
	const { view, pace, aim } = m;
	let most = 0;
	for (let t = SINKS / 4; t < SINKS + 0.01; t += SINKS / 4) {
		const zoom = Math.max(view.zoom + pace * t - (HASTE * t * t) / 2, aim, 0);
		most = Math.max(most, roofs(view, zoom, reach(zoom) * pull, town, true));
	}
	return most;
}

/** What the roofs ask for that lie where the eye is going, whatever draws it there. */
function onItsWay({ drift: { was, v } }: Mover, y: number, walls?: Walls): number {
	let most = 0;
	for (let t = 0; t < 0.45; t += 0.1) {
		const roof = walls?.roof(was.x + v.x * t, was.z + v.z * t) ?? null;
		if (roof !== null) most = Math.max(most, roof + 1.5 - y);
	}
	return most;
}

/**
 * The eye over somebody on foot. Rising from a street it would back into the house behind; so it
 * stops before that wall, climbs along it, and only over the roofs goes back as far as it should.
 */
export function footCam(m: Mover, dt: number, town: Town, out: Cam): void {
	const { view, walker: w } = m;
	if (view.zoom < 1e-4 && m.lift < 0.01) {
		walkerCam(w, out, m.calm);
		m.lift = m.rise = m.pull = m.tug = 0;
		return;
	}
	ground.x = view.zoom < WALK ? w.x : 1e9;
	ground.z = w.z;
	ground.soft = w.soft;
	ground.all = town.space.height;
	viewCam(view, underFeet, undefined, out);
	const back = Math.hypot(out.x - view.x, out.z - view.z);
	const up = out.y - underFeet(view.x, view.z);
	const { walls } = town;
	// Whatever keeps the eye from its way is seen a moment ahead, so that it yields in time.
	const zoom = clamp(view.zoom + m.pace * (m.pace < 0 ? SINKS : SOON), 0, 1);
	Object.assign(near, view, { zoom });
	viewCam(near, underFeet, undefined, high);
	const far = Math.max(Math.hypot(high.x - view.x, high.z - view.z), back);
	const sinks = m.aim < view.zoom - 1e-3;
	const y = sinks ? high.y : out.y + m.lift;
	const most = GENTLE * Math.max(up + m.lift, 2);
	// Rising, only what lies behind it is in its way; sinking, what lies between it and the street.
	const is = sinks ? 0 : back * (1 - m.pull);
	const free = walls && up < AMONG ? room(view, y, walls, is, far) : Infinity;
	const held = far > 0.01 ? 1 - (is + short(far - is, free - is)) / far : 0;
	const soft = { w: 10, most: most / Math.max(back, 2), dt };
	[m.pull, m.tug] = drawn(m.pull, m.tug, held, soft);
	m.pull = Math.min(m.pull, 1);
	// What the wall takes from the way back is added to the height.
	const on = back * (1 - m.pull);
	const climbs = Math.sqrt(Math.max(back * back + up * up - on * on, 0)) - up;
	const now = roofs(view, view.zoom, back - on, town, sinks);
	const then = sinks ? roofsAhead(m, m.pull, town) : roofs(view, zoom, far * m.pull, town, sinks);
	const drawnOn = m.grip?.at || sinks ? onItsWay(m, Math.min(out.y, high.y), walls) : 0;
	const to = Math.max(now, then, climbs, drawnOn);
	// A glide that only begins shows nothing yet of where it leads: that may be high at once.
	if (m.glide <= 0 && to > m.lift) [m.lift, m.rise] = [to, 0];
	[m.lift, m.rise] = drawn(m.lift, m.rise, to, { w: to > m.lift ? 8 : 6, most, dt });
	out.x += Math.sin(view.yaw) * (back - on);
	out.z -= Math.cos(view.yaw) * (back - on);
	out.y += m.lift;
	// Whatever happens on the way down, no eye goes through a roof.
	const roof = sinks ? (walls?.roof(out.x, out.z) ?? null) : null;
	if (roof !== null && out.y < roof + 0.5) {
		m.lift += roof + 0.5 - out.y;
		out.y = roof + 0.5;
	}
	if (view.zoom < WALK) out.y += Math.cos(w.steps * Math.PI * 2) * w.nod * m.calm;
}

/** The eye inside a vehicle, before the zoom pulls it out. */
export const seat: Cam = newCam();

/** Behind a vehicle the same zoom hangs on it; at 0 one sits inside. */
export function tied(
	m: Mover,
	x: number,
	y: number,
	z: number,
	yaw: number,
	dt: number,
	town: Town
): void {
	const v = m.view;
	v.zoom = sink(m, m.aim, dt);
	m.chase = dt ? m.chase + swing(m.chase, yaw) * share(dt, 0.4) : yaw;
	v.x = x;
	v.z = z;
	v.yaw = m.chase;
	v.tilt = seat.pitch * 0.6;
	const { cam } = m;
	Object.assign(cam, seat);
	if (v.zoom > 1e-3) {
		ground.x = x;
		ground.z = z;
		ground.soft = y;
		ground.all = town.space.height;
		viewCam(v, underFeet, town.walls, plain);
		between(seat, plain, v.zoom / 0.14, cam);
	}
}
