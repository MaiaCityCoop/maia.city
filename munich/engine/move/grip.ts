// A finger on the city, seen from above: the place it touched stays under it through every zoom,
// turn and slide. Close over the street the same finger names the place where one will stand.
import { WORLD } from '../../city/geo';
import { downAt, fovOn, reach, type View, WALK } from '../zoom';
import { viewCam } from './camera';
import { type Landing, landing } from './flight';
import type { Mover, Town } from './mover';
import type { Spot } from './space';
import { type Cam, clamp, newCam, swing } from './wish';

export type Grip = {
	/** Where it lies on the picture, -1 to 1 to the right and up, and the picture's shape. */
	x: number;
	y: number;
	aspect: number;
	/** The place it touched, looked for in the first step. */
	at: Spot | null;
	/** Where one stood when the same fingers began in the street. */
	left: Spot | null;
	/** Where one lands if the zoom goes on down to the street. */
	land: Landing | null;
	/** After a flick: where on the picture the finger would be by now. */
	flies: { x: number; y: number } | null;
};
export const newGrip = (x: number, y: number, aspect: number): Grip => ({
	...{ x, y, aspect, at: null, left: null, land: null, flies: null }
});

/** Between these the hold grows firm: in the street the eye stays with the feet. */
const LOOSE = 0.3;
const FIRM = 0.42;
/** By this zoom one looks along the way one will stand in. */
const TURNED = 0.2;
/** And whoever comes from below is held from here on. */
const HIGH = 0.64;
/** A finger near the horizon touches what lies this far down, metres in a metre: a small move up
 * there would throw the city about. */
const FLAT = 0.2;
/** So small a part of a movement on the picture that the ground under it is as good as even. */
const SHARE = 0.02;
/** How far down one looks once over the roofs: the skyline is in the picture, and only from much
 * higher up one looks down on a map. And from where on that is so. */
const SKY = 0.32;
const MAP = 0.62;
const OVER = 0.6;
/** Where on the picture the place lies that one has left: below the middle, over the buttons. */
export const LEFT = { x: 0, y: -0.3 };

const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
const cam: Cam = newCam();
const ray = { x: 0, y: 0, z: 0 };

/** The way from the eye through a point of the picture, never flatter than `FLAT`. */
function through(eye: Cam, x: number, y: number, aspect: number): typeof ray {
	const wide = Math.tan((fovOn(eye.fov, aspect) * Math.PI) / 360);
	const [side, up] = [x * wide * aspect, y * wide];
	const [sin, cos] = [Math.sin(eye.yaw), Math.cos(eye.yaw)];
	const [rise, flat] = [Math.sin(eye.pitch), Math.cos(eye.pitch)];
	// Above the zenith's edge of the picture "ahead" would turn round.
	const ahead = Math.max(flat - up * rise, 0.05);
	ray.x = sin * ahead + cos * side;
	ray.z = sin * side - cos * ahead;
	ray.y = Math.min(rise + up * flat, -FLAT * Math.hypot(ray.x, ray.z));
	return ray;
}

/** The roof, wall or ground under a point of the picture. */
export function touched(eye: Cam, x: number, y: number, aspect: number, town: Town): Spot | null {
	const { height } = town.space;
	const way = through(eye, x, y, aspect);
	const deep = (t: number) => {
		const [u, v] = [eye.x + way.x * t, eye.z + way.z * t];
		const roof = town.walls?.roof(u, v) ?? null;
		return eye.y + way.y * t - Math.max(height(u, v), roof ?? -Infinity);
	};
	let [near, far] = [0, 0];
	for (let i = 0; i < 1500; i++) {
		near = far;
		far += Math.max(1, far * 0.006);
		if (deep(far) > 0) continue;
		for (let k = 0; k < 12; k++) {
			const mid = (near + far) / 2;
			if (deep(mid) > 0) near = mid;
			else far = mid;
		}
		return { x: eye.x + way.x * far, y: eye.y + way.y * far, z: eye.z + way.z * far };
	}
	return null;
}

/** Moves the view so that `at` comes to lie under a point of the picture, by `share` of the way. */
export function slide(
	m: Mover,
	at: Spot,
	{ x, y, aspect }: Pick<Grip, 'x' | 'y' | 'aspect'>,
	share: number,
	town: Town
): void {
	const v = m.view;
	viewCam(v, town.space.height, undefined, cam);
	cam.x += (v.x - cam.x) * m.pull;
	cam.z += (v.z - cam.z) * m.pull;
	const over = cam.y + m.lift - at.y;
	if (over < 1) return;
	const way = through(cam, x, y, aspect);
	const t = over / -way.y;
	v.x = clamp(v.x + (at.x - cam.x - way.x * t) * share, WORLD.minX, WORLD.maxX);
	v.z = clamp(v.z + (at.z - cam.z - way.z * t) * share, WORLD.minZ, WORLD.maxZ);
}

/** How far up one looks at a zoom over the roofs, against the zoom's own angle. */
export const lifted = (zoom: number): number =>
	downAt(zoom) - SKY - (MAP - SKY) * smooth(0.74, 0.95, zoom);

/** Rising one looks up to the skyline, sinking one comes to look along the street. */
export function level(v: View, was: number): void {
	const { zoom } = v;
	if (zoom > was && was < OVER)
		v.tilt += (lifted(OVER) - v.tilt) * Math.min((zoom - was) / (OVER - was), 1);
	// Whoever has tipped the view keeps what they have tipped it by.
	const more = lifted(Math.max(zoom, OVER)) - lifted(Math.max(was, OVER));
	v.tilt = clamp(v.tilt + more, -0.8, 1.2);
	// One looks at the place one comes down to, long before one stands there.
	if (zoom < was && was < OVER)
		v.tilt -= v.tilt * clamp((was - zoom) / Math.max(was - LOOSE, 1e-4), 0, 1);
}

/** While one rises out of the street the hold comes late: a place far down the street would drag the
 * eye away at a breakneck pace, and nothing may shove it into the wall it rises along. */
function freed({ pace, pull, view }: Mover): number {
	const low = 1 - smooth(FIRM, HIGH, view.zoom);
	return 1 - Math.max(clamp(2.5 * pull, 0, 1), low) * clamp(pace / 0.15, 0, 1);
}

/** Holds what the finger touched, after the zoom has gone from `was` to where it is. */
export function hold(m: Mover, was: number, dt: number, town: Town): void {
	const g = m.grip;
	if (!g) return;
	const v = m.view;
	const [back, before] = [reach(v.zoom), reach(was)];
	const firm = smooth(LOOSE, FIRM, v.zoom) * freed(m);
	level(v, was);
	if (back > before && was < LOOSE) g.left ??= { x: v.x, y: town.space.height(v.x, v.z), z: v.z };
	if (g.left && back >= before) {
		// Out of the street what one has left stays in the picture, wherever the fingers are.
		const soft = clamp((back - 12) / 40, 0, 1) * clamp(1 - 2.5 * m.pull, 0, 1);
		slide(m, g.left, { ...LEFT, aspect: g.aspect }, (1 - Math.exp(-dt / 0.25)) * soft, town);
		return;
	}
	if (g.left) g.at = g.left = null;
	if (!firm && back >= before) {
		g.at = null;
		return;
	}
	g.at ??= touched(m.cam, g.x, g.y, g.aspect, town);
	if (!g.at) return;
	if (firm < 1 && back < before) {
		g.land ??= landing(town, g.at.x, g.at.z, v.yaw) ?? { ...g.at, yaw: v.yaw };
		// And one comes to look where the way is free, not at the wall beside it.
		faces(v, g.land.yaw, was);
		toward(v, g.land, was, 1 - firm);
	}
	const share = 1 - (1 - firm) ** (dt * 60);
	// The ground under the view changes with it; the second look is good to a finger's breadth.
	for (let i = 0; i < (firm === 1 ? 3 : 1); i++) slide(m, g.at, g, share, town);
}

/** How many times its own height the eye may cover in a second on its way down, how much of its
 * way each part of the zoom takes, and the least the zoom sinks in a second. */
const HEIGHTS = 8;
const PART = 9;
const LEAST = 0.36;

/** The fastest the zoom may sink now: a place far off, held by two fingers, would pull the eye
 * there at a pace at which nobody sees where they are going. */
export function gently({ aim, view, flight, grip, cam: eye }: Mover): number {
	const to = flight?.down ? flight : (grip?.land ?? grip?.at);
	if (!to || aim >= view.zoom) return Infinity;
	const over = Math.max(eye.y - to.y, 2);
	const far = Math.hypot(eye.x - to.x, over, eye.z - to.z);
	return Math.max((HEIGHTS * over) / (far * PART), LEAST);
}

/** After a flick the ground goes on as fast as it went under the finger. Towards the horizon the
 * finger itself would pass over kilometres within a hand's breadth. */
export function glides(m: Mover, g: Grip, x: number, y: number): void {
	const was = g.flies ?? g;
	const [dx, dy] = [(x - was.x) * SHARE, (y - was.y) * SHARE];
	g.flies = { x, y };
	const over = m.cam.y - (g.at?.y ?? Infinity);
	if (!g.at || over < 1) return;
	const on = (u: number, v: number) => {
		const way = through(m.cam, u, v, g.aspect);
		return [(way.x * over) / -way.y, (way.z * over) / -way.y] as const;
	};
	const [a, b] = [on(g.x, g.y), on(g.x + dx, g.y + dy)];
	g.at.x -= (b[0] - a[0]) / SHARE;
	g.at.z -= (b[1] - a[1]) / SHARE;
}

/** The last hair's breadth, once walls and roofs have had their say in where the eye is. */
export function pin(m: Mover): void {
	const { grip: g, cam: eye, view: v } = m;
	if (!g?.at || m.flight || m.glide < 1 || m.way !== 'foot' || v.zoom < FIRM - 0.08) return;
	const firm = smooth(FIRM - 0.08, FIRM, v.zoom) * freed(m);
	const over = eye.y - g.at.y;
	if (over < 1) return;
	const way = through(eye, g.x, g.y, g.aspect);
	const t = over / -way.y;
	const [x, z] = [v.x, v.z];
	v.x = clamp(x + (g.at.x - eye.x - way.x * t) * firm, WORLD.minX, WORLD.maxX);
	v.z = clamp(z + (g.at.z - eye.z - way.z * t) * firm, WORLD.minZ, WORLD.maxZ);
	eye.x += v.x - x;
	eye.z += v.z - z;
}

/** Comes closer to a place in the measure in which the zoom sinks; at eye level one stands there. */
export function toward(v: View, to: { x: number; z: number }, was: number, share = 1): void {
	const low = reach(WALK);
	const [now, before] = [Math.max(reach(v.zoom) - low, 0), Math.max(reach(was) - low, 1e-6)];
	const k = clamp(1 - now / before, 0, 1) * share;
	v.x += (to.x - v.x) * k;
	v.z += (to.z - v.z) * k;
}

/** Turns to where one will look down there, and has done so before one is among the houses. */
export function faces(v: View, yaw: number, was: number): void {
	v.yaw += swing(v.yaw, yaw) * clamp((was - v.zoom) / Math.max(was - TURNED, 1e-4), 0, 1);
}

/** Pulls the ground along under a hovering eye, by pixels of the picture: for a mouse. */
export function pan(m: Mover, dx: number, dy: number): void {
	const v = m.view;
	if ((!dx && !dy) || m.way !== 'foot' || v.zoom < WALK) return;
	const scale = (reach(v.zoom) + 3) * 0.0011;
	const [sin, cos] = [Math.sin(v.yaw), Math.cos(v.yaw)];
	// Right is (cos, sin), ahead is (sin, -cos).
	v.x -= (cos * dx - sin * dy) * scale;
	v.z -= (sin * dx + cos * dy) * scale;
}
