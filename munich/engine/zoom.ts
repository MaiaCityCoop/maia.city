// One camera, one zoom. Far out it hangs over the city like a planner's view; scrolling in, it
// sinks and levels until it stands in the street as your own eyes. There is no switch between the
// two: every value in between is a valid view.
import type { HeightAt } from '../city/height';
import type { Walls } from '../city/outlines';

export const EYE = 1.7;
const FAR = 2400;
const NEAR = 2;
/** Below this zoom you walk; above it you hover. */
export const WALK = 0.12;

export type View = {
	x: number;
	z: number;
	/** 0 is standing in the street, 1 is the whole city. */
	zoom: number;
	/** Radians; 0 looks north, turning clockwise. */
	yaw: number;
	/** How far your eyes look up or down from the zoom's own angle. */
	tilt: number;
};
type V3 = [number, number, number];
export type Placed = { eye: V3; look: V3; fov: number };

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Metres between the camera and the point it hovers around. */
export const reach = (zoom: number) =>
	zoom <= 0 ? 0 : (NEAR * (FAR / NEAR) ** zoom - NEAR) * (FAR / (FAR - NEAR));

/** How far one pinch goes near the street, over the roofs, and where the city is a map. Fingers
 * that close fivefold lead from the eyes to above the towers; up there they are finer. */
const LOW = 4;
const HIGH = 2;
const MAP = 0.9;

/** The zoom after two fingers moved apart by this factor; below 1 they came closer. */
export function pinched(zoom: number, apart: number): number {
	// In small shares, so that a slow phone with few pictures a second goes just as far.
	const n = Math.max(1, Math.ceil(Math.abs(Math.log(apart)) / 0.05));
	const share = Math.log(apart) / n / Math.log(FAR / NEAR);
	for (let i = 0; i < n; i++) {
		const gain = mix(mix(LOW, HIGH, smooth(0.4, 0.66, zoom)), MAP, smooth(0.66, 0.8, zoom));
		zoom = Math.min(Math.max(zoom - share * gain, 0), 1);
	}
	return zoom;
}

/** Degrees from the lower to the upper edge on a picture of this shape. Upright, a phone would see
 * the city through a slit; so it sees more sky and ground, and with them more to both sides. */
export function fovOn(fov: number, aspect: number): number {
	if (!(aspect < 0.75)) return fov;
	return (Math.atan(Math.tan((fov * Math.PI) / 360) * (0.75 / aspect) ** 0.6) * 360) / Math.PI;
}

/** How far the zoom looks down by itself. */
export const downAt = (zoom: number): number => mix(0, 0.96, smooth(0, 0.8, zoom));

/** Radians an eye has to look further up, so that nothing but sky is in its picture. */
export const raised = (pitch: number, fov: number): number => (fov * Math.PI) / 360 + 0.04 - pitch;

/** Absolute positions (heights included) for a view. */
export function place(view: View, ground: HeightAt, walls?: Walls): Placed {
	const zoom = Math.min(Math.max(view.zoom, 0), 1);
	const back = reach(zoom);
	const down = downAt(zoom);
	const pitch = Math.min(Math.max(down - view.tilt, -1.35), 1.45);
	const [sin, cos] = [Math.sin(view.yaw), Math.cos(view.yaw)];
	const x = view.x - sin * back * Math.cos(down);
	const z = view.z + cos * back * Math.cos(down);
	const y = ground(view.x, view.z) + EYE + back * Math.sin(down);
	const eye: V3 = [
		x,
		Math.max(y, clear([x, z, sin, -cos], ground, walls, back, Math.tan(pitch))),
		z
	];
	const ahead = Math.max(back, 12);
	return {
		eye,
		look: [
			eye[0] + sin * Math.cos(pitch) * ahead,
			eye[1] - Math.sin(pitch) * ahead,
			eye[2] - cos * Math.cos(pitch) * ahead
		],
		fov: mix(62, 38, smooth(0, 0.6, zoom))
	};
}

/** The lowest the eye may be here: over the ground, and over the roofs around it once it hovers. */
function clear(
	[x, z, dx, dz]: readonly [number, number, number, number],
	ground: HeightAt,
	walls: Walls | undefined,
	back: number,
	fall: number
): number {
	const floor = ground(x, z) + EYE;
	if (!walls || back < 0.5) return floor;
	let low = floor;
	const near = Math.min(back * 0.5, 14);
	for (let i = 0; i < 9; i++) {
		const angle = (i / 8) * Math.PI * 2;
		const r = i ? near : 0;
		const roof = walls.roof(x + Math.cos(angle) * r, z + Math.sin(angle) * r);
		if (roof !== null) low = Math.max(low, roof + 2.5 - (r / 14) * 1.5);
	}
	// No wall may stand right before the lens: the first metres of the look pass over the roofs.
	for (let r = 3; r <= Math.min(back * 0.6, 15); r += 3) {
		const roof = walls.roof(x + dx * r, z + dz * r);
		if (roof !== null) low = Math.max(low, roof + 1 + r * Math.max(fall, 0));
	}
	return low;
}

/** A step in the street or a pan over the city, whichever the zoom is; walls stop a walker. */
export function move(
	view: View,
	ahead: number,
	side: number,
	dt: number,
	fast: boolean,
	walls?: Walls
): View {
	const speed = (view.zoom < WALK ? 1.6 : 0) + reach(view.zoom) * 0.75;
	const step = speed * (fast ? (view.zoom < WALK ? 4 : 2) : 1) * dt;
	const [sin, cos] = [Math.sin(view.yaw), Math.cos(view.yaw)];
	const dx = (sin * ahead + cos * side) * step;
	const dz = (-cos * ahead + sin * side) * step;
	const free = (x: number, z: number) => view.zoom >= WALK || !walls?.blocks(x, z);
	if (free(view.x + dx, view.z + dz)) return { ...view, x: view.x + dx, z: view.z + dz };
	// Along the wall instead of stopping dead at it.
	if (free(view.x + dx, view.z)) return { ...view, x: view.x + dx };
	if (free(view.x, view.z + dz)) return { ...view, z: view.z + dz };
	return view;
}

/** Zooming in over a roof lands beside the house, not in its cellar. */
export function settle(view: View, walls?: Walls): View {
	if (view.zoom >= WALK || !walls?.blocks(view.x, view.z)) return view;
	for (let r = 1; r < 90; r += 1)
		for (let a = 0; a < 16; a++) {
			const x = view.x + Math.cos((a / 8) * Math.PI) * r;
			const z = view.z + Math.sin((a / 8) * Math.PI) * r;
			if (!walls.blocks(x, z, 0.6)) return { ...view, x, z };
		}
	return view;
}
