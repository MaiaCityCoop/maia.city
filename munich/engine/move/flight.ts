// The two ways of the zoom for whoever does not pinch: down to a place somebody pointed at, where
// there is room to stand and something to see, and up until the skyline lies in the picture.
import { reach, type View, WALK } from '../zoom';
import { faces, LEFT, level, slide, toward, touched } from './grip';
import { freeSpot, glide, type Mover, release, stand, type Town, zoomTo } from './mover';
import type { Space, Spot } from './space';
import { GIRTH, TALL } from './walk';
import { clamp, share } from './wish';

/** A place to stand on and the way one looks there. */
export type Landing = Spot & { yaw: number };
export type Flight = Landing & { down: boolean; aspect: number };

/** From here the towers stand against the sky, and how far up one looks for that. */
export const SKYLINE = 0.66;
const LOOK = 0.56;
/** Metres one wants to see ahead, and the least with which one is content after a while. */
const VIEW = 12;
/** Metres in which nobody lands on a carriageway. */
const KERB = 25;
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.4, -2.4, Math.PI] as const;

/** The heading nearest to `yaw` in which the way is free, and how many metres it is. */
function outlook(space: Space, { x, y, z }: Spot, yaw: number): { yaw: number; far: number } {
	const best = { yaw, far: 0 };
	for (const turn of TURNS) {
		const [sin, cos] = [Math.sin(yaw + turn), Math.cos(yaw + turn)];
		let far = 0;
		while (far < VIEW) {
			const [u, v] = [x + sin * (far + 1), z - cos * (far + 1)];
			if (!space.free(u, space.floor(u, y, v), v, GIRTH, TALL)) break;
			far++;
		}
		if (far > best.far) Object.assign(best, { yaw: yaw + turn, far });
		if (far >= VIEW) break;
	}
	return best;
}

/**
 * The nearest open ground around a place: under the sky, clear of walls and water, beside the
 * carriageway rather than on it, and with a view. Null where there is none within `most` metres.
 */
export function landing(town: Town, x: number, z: number, yaw: number, most = 90): Landing | null {
	const { space, walls } = town;
	let best: Landing | null = null;
	let seen = 0;
	for (let r = 0; r < most; r += r < 12 ? 0.8 : 1.6) {
		for (let a = 0; a < (r ? 16 : 1); a++) {
			const [u, v] = [x + Math.cos((a / 8) * Math.PI) * r, z + Math.sin((a / 8) * Math.PI) * r];
			const y = space.height(u, v);
			if (!space.free(u, y, v, GIRTH + 0.2, TALL) || space.under(u, y, v)) continue;
			if (walls?.blocks(u, v, 0.6)) continue;
			const here = { x: u, y: space.floor(u, y, v), z: v };
			const out = outlook(space, here, yaw);
			const road = space.driven(u, v) ? 0.5 : 1;
			if (out.far >= VIEW && (road === 1 || r > KERB)) return { ...here, yaw: out.yaw };
			if (out.far * road <= seen) continue;
			seen = out.far * road;
			best = { ...here, yaw: out.yaw };
		}
		if (best && r > KERB) break;
	}
	return best;
}

/** Down to the place under a point of the picture; false when there is nothing to stand on. */
export function dive(m: Mover, x: number, y: number, aspect: number, town: Town): boolean {
	if (m.way !== 'foot' || m.view.zoom < WALK) return false;
	const at = touched(m.cam, x, y, aspect, town);
	const land = at && landing(town, at.x, at.z, m.view.yaw);
	if (!land) return false;
	zoomTo(m, 0, town);
	m.flight = { ...land, down: true, aspect };
	return true;
}

/** From this zoom on the way to another place leads over all the roofs, and one sees it. */
const SMOOTH = 0.62;

/** To a place on the map, from wherever one is, at the same zoom. */
export function goTo(m: Mover, x: number, z: number, town: Town): void {
	if (m.way !== 'foot') release(m, town);
	m.grip = m.flight = null;
	const at = { x, y: town.space.height(x, z), z };
	const { zoom, yaw } = m.view;
	// From above the place lies in the middle of the picture, however one looked before.
	if (zoom >= WALK) {
		if (zoom > SMOOTH) glide(m, 1.2);
		m.view = { ...m.view, x, z, tilt: 0 };
	} else {
		freeSpot(at, town.space);
		stand(m, at.x, at.y, at.z, yaw);
	}
}

/** Up over the roofs, from wherever one is; the place one leaves stays in the picture. */
export function rise(m: Mover, aspect: number, town: Town): void {
	const { x, y, z, yaw } = m.cam;
	const over = m.way === 'foot' && m.view.zoom >= WALK;
	const at = (over && touched(m.cam, 0, 0, aspect, town)) || { x, y: y - 1.7, z };
	zoomTo(m, Math.max(SKYLINE, m.aim), town);
	m.flight = { ...at, yaw, down: false, aspect };
}

/** One step of either, after the zoom has gone from `was` to where it is. */
export function fly(m: Mover, was: number, dt: number, town: Town): void {
	const f = m.flight;
	if (!f) return;
	const v: View = m.view;
	if (f.down) {
		level(v, was);
		toward(v, f, was);
		faces(v, f.yaw, was);
		return;
	}
	const { x, z } = v;
	v.tilt += (LOOK - v.tilt) * share(dt, 0.3);
	// While a wall holds the eye back, nothing shoves it into that wall.
	const firm = clamp((reach(v.zoom) - 12) / 40, 0, 1) * clamp(1 - 2.5 * m.pull, 0, 1);
	slide(m, f, { ...LEFT, aspect: f.aspect }, share(dt, 0.25) * firm, town);
	const calm = Math.hypot(v.x - x, v.z - z) < 0.01 * dt * reach(v.zoom);
	if (calm && Math.abs(m.aim - v.zoom) < 2e-3 && LOOK - v.tilt < 0.02) m.flight = null;
}
