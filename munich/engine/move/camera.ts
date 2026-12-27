// Between two ways of moving the eye glides: no cut, no jolt. And the bridge between a camera
// anywhere in the air and the one zoom, which has to find itself in it.
import type { HeightAt } from '../../city/height';
import { EYE, place, reach, type View } from '../zoom';
import type { Walls } from '../../city/outlines';
import { type Cam, clamp, ease, newCam, share, swing } from './wish';

const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
/** How far the one zoom looks down at a height; the same curve as in engine/zoom.ts. */
const downAt = (zoom: number) => 0.96 * smooth(0, 0.8, zoom);

/** A camera on the way from `a` to `b`; `t` runs evenly from 0 to 1. */
export function between(a: Cam, b: Cam, t: number, out: Cam): Cam {
	const u = ease(t);
	const yaw = a.yaw + swing(a.yaw, b.yaw) * u;
	out.x = a.x + (b.x - a.x) * u;
	out.y = a.y + (b.y - a.y) * u;
	out.z = a.z + (b.z - a.z) * u;
	out.yaw = yaw;
	out.pitch = a.pitch + (b.pitch - a.pitch) * u;
	out.roll = a.roll + swing(a.roll, b.roll) * u;
	out.fov = a.fov + (b.fov - a.fov) * u;
	return out;
}

/** How the eye moves by itself, kept so that a glide can go on from there. */
export type Drift = { was: Cam; v: { x: number; y: number; z: number }; on: Drift['v'] };
export const newDrift = (): Drift => ({
	was: newCam(),
	v: { x: 0, y: 0, z: 0 },
	on: { x: 0, y: 0, z: 0 }
});

/** The eye that a glide starts from rolls on for a moment, so it never stops dead. */
export function coast(d: Drift, from: Cam, dt: number): void {
	const k = share(dt, 0.15);
	for (const axis of AXES) {
		from[axis] += d.on[axis] * dt;
		d.on[axis] -= d.on[axis] * k;
	}
}

/** Notes how the eye has just moved. A leap across the map is no movement. */
export function noted(d: Drift, cam: Cam, dt: number): void {
	const { was, v } = d;
	const far = Math.hypot(cam.x - was.x, cam.y - was.y, cam.z - was.z);
	for (const axis of AXES) {
		v[axis] = dt && far < 8 ? (cam[axis] - was[axis]) / dt : 0;
		was[axis] = cam[axis];
	}
}
const AXES = ['x', 'y', 'z'] as const;

/** The one zoom's camera as this folder tells cameras. */
export function viewCam(view: View, ground: HeightAt, walls: Walls | undefined, out: Cam): Cam {
	const { eye, look, fov } = place(view, ground, walls);
	out.x = eye[0];
	out.y = eye[1];
	out.z = eye[2];
	const flat = Math.hypot(look[0] - eye[0], look[2] - eye[2]);
	out.yaw = view.yaw;
	out.pitch = Math.atan2(look[1] - eye[1], flat);
	out.roll = 0;
	out.fov = fov;
	return out;
}

/** The view of the one zoom that stands where a camera is and looks the same way. */
export function viewFrom(cam: Cam, ground: HeightAt): View {
	const [sin, cos] = [Math.sin(cam.yaw), Math.cos(cam.yaw)];
	const at = (zoom: number) => {
		const back = reach(zoom) * Math.cos(downAt(zoom));
		return [cam.x + sin * back, cam.z - cos * back] as const;
	};
	let [low, high] = [0, 1];
	for (let i = 0; i < 40; i++) {
		const zoom = (low + high) / 2;
		const [x, z] = at(zoom);
		if (ground(x, z) + EYE + reach(zoom) * Math.sin(downAt(zoom)) < cam.y) low = zoom;
		else high = zoom;
	}
	const zoom = (low + high) / 2 < 1e-6 ? 0 : (low + high) / 2;
	const [x, z] = at(zoom);
	return { x, z, zoom, yaw: cam.yaw, tilt: clamp(downAt(zoom) + cam.pitch, -0.8, 1.2) };
}

type V3 = [number, number, number];
const eye: V3 = [0, 0, 0];
const look: V3 = [0, 0, 0];
const placed = { eye, look, fov: 62 };

/** What the city's camera takes. It is the same object every time. */
export function placedAt(cam: Cam): { eye: V3; look: V3; fov: number } {
	const flat = Math.cos(cam.pitch) * 12;
	eye[0] = cam.x;
	eye[1] = cam.y;
	eye[2] = cam.z;
	look[0] = cam.x + Math.sin(cam.yaw) * flat;
	look[1] = cam.y + Math.sin(cam.pitch) * 12;
	look[2] = cam.z - Math.cos(cam.yaw) * flat;
	placed.fov = cam.fov;
	return placed;
}
