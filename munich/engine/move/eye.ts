// Where the eye of a mover is: in their head, behind their vehicle, or as high over them as the one
// zoom says. Every change of it is soft, so nothing here ever jolts.
import { type View, WALK } from '../zoom';
import { between, viewCam } from './camera';
import type { Mover, Town } from './mover';
import { walkerCam } from './walk';
import { type Cam, clamp, newCam, share, swing } from './wish';

const ground = { x: 0, z: 0, soft: 0, all: (_x: number, _z: number) => 0 };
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

/** Brings the zoom towards `to` with a soft start and a soft end. */
export function sink(m: Mover, to: number, dt: number): number {
	const n = Math.max(1, Math.ceil(dt / 0.01));
	const h = dt / n;
	let { zoom } = m.view;
	for (let i = 0; i < n; i++) {
		const pull = clamp(100 * (to - zoom) - 20 * m.pace, -HASTE, HASTE);
		m.pace = clamp(m.pace + pull * h, -RUSH, RUSH);
		zoom += m.pace * h;
	}
	if (Math.abs(to - zoom) < 1e-5 && Math.abs(m.pace) < 1e-4) {
		m.pace = 0;
		return to;
	}
	return clamp(zoom, 0, 1);
}

const soon: View = { x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 };
const ahead: Cam = newCam();

/** The roofs lift the camera softly, not in the moment one comes over a wall. */
function lifted(m: Mover, to: number, dt: number): void {
	const w = to > m.lift ? 11 : 6;
	const n = Math.max(1, Math.ceil(dt / 0.01));
	const h = dt / n;
	for (let i = 0; i < n; i++) {
		m.rise += (w * w * (to - m.lift) - 2 * w * m.rise) * h;
		m.lift += m.rise * h;
	}
	if (m.lift < 0) m.lift = m.rise = 0;
}

export function footCam(m: Mover, dt: number, town: Town, out: Cam): void {
	const { view, walker: w } = m;
	if (view.zoom < 1e-4 && m.lift < 0.01) {
		walkerCam(w, out, m.calm);
		m.lift = m.rise = 0;
		return;
	}
	ground.x = view.zoom < WALK ? w.x : 1e9;
	ground.z = w.z;
	ground.soft = w.soft;
	ground.all = town.space.height;
	viewCam(view, underFeet, town.walls, out);
	viewCam(view, underFeet, undefined, plain);
	let lift = out.y - plain.y;
	if (m.pace) {
		// The roof that is a quarter of a second ahead already counts, so the eye rises in time.
		soon.x = view.x;
		soon.z = view.z;
		soon.yaw = view.yaw;
		soon.zoom = clamp(view.zoom + m.pace * 0.25, 0, 1);
		viewCam(soon, underFeet, town.walls, ahead);
		const low = ahead.y;
		viewCam(soon, underFeet, undefined, ahead);
		lift = Math.max(lift, Math.min(low - ahead.y, view.zoom > WALK ? 99 : 0));
	}
	lifted(m, lift, dt);
	out.y = plain.y + m.lift;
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
