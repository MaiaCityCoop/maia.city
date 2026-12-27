// The eyes help a little. When something matters and whoever looks keeps still, the head turns a few
// degrees towards it, slowly, and never on: it stops as soon as they look for themselves. And a
// head is on a neck: looking down it comes forward, rowing it swings with the back. All of it is
// added to the camera after it is placed, so nothing here can add up.
import { type Cam, clamp, share, swing } from '../../move/wish';

export type Glance = {
	/** Radians and radians a second that are added now, to the right and up. */
	yaw: number;
	pitch: number;
	goYaw: number;
	goPitch: number;
	/** Seconds nobody has turned the head. */
	still: number;
	/** Metres the head is ahead of where it was placed, and down. */
	ahead: number;
	down: number;
	/** How far it swings back and forth with the back, metres, softly. */
	swings: number;
	/** The way one looked last, without anything added. */
	wasYaw: number;
	wasPitch: number;
	known: boolean;
};
export const newGlance = (): Glance => ({
	...{ yaw: 0, pitch: 0, goYaw: 0, goPitch: 0, still: 0, ahead: 0, down: 0, swings: 0 },
	...{ wasYaw: 0, wasPitch: 0, known: false }
});

/** Twelve degrees at the most, at eight a second, begun after a second of stillness. */
export const MOST = 0.21;
export const RATE = 0.14;
const WAITS = 1;
/** Something farther to the side than this is not looked at: it would not come into view. */
const AWAY = 1.3;
/** Metres the eyes come forward and down when the chin is on the chest. */
const NECK = { ahead: 0.085, down: 0.035 } as const;

export type Spot = { x: number; y: number; z: number };

function follow(g: Glance, k: 'yaw' | 'pitch', to: number, dt: number): void {
	const go = k === 'yaw' ? 'goYaw' : 'goPitch';
	const n = Math.max(1, Math.ceil(dt / 0.02));
	const h = dt / n;
	for (let i = 0; i < n; i++) {
		g[go] += (9 * (to - g[k]) - 6 * g[go]) * h;
		g[go] = clamp(g[go], -RATE, RATE);
		g[k] = clamp(g[k] + g[go] * h, -MOST, MOST);
	}
}

/**
 * Adds the glance to a camera. `matters` is what is worth a look, `swings` how far the back has
 * bent the head ahead of its place (metres, along the way `face` in the city), `calm` 0 keeps all of
 * it still for whoever wants no such thing.
 */
export function glance(
	g: Glance,
	cam: Cam,
	matters: Spot | null,
	swings: number,
	face: number,
	dt: number,
	calm = 1
): Cam {
	const turned = Math.abs(swing(g.wasYaw, cam.yaw)) + Math.abs(cam.pitch - g.wasPitch);
	const still = !g.known || turned < 0.0012;
	g.known = true;
	g.wasYaw = cam.yaw;
	g.wasPitch = cam.pitch;
	g.still = still ? g.still + dt : 0;
	let [yaw, pitch] = [0, 0];
	if (matters && g.still > WAITS && calm > 0) {
		const [dx, dy, dz] = [matters.x - cam.x, matters.y - cam.y, matters.z - cam.z];
		const off = swing(cam.yaw, Math.atan2(dx, -dz));
		if (Math.abs(off) < AWAY) {
			// Half the way is enough: it says where to look, and leaves the looking to them.
			yaw = clamp(off * 0.6, -MOST, MOST);
			pitch = clamp((Math.atan2(dy, Math.hypot(dx, dz)) - cam.pitch) * 0.4, -MOST / 2, MOST / 2);
		}
	}
	// While somebody turns their head what was added stays; it only goes once they rest.
	if (still) {
		follow(g, 'yaw', yaw * calm, dt);
		follow(g, 'pitch', pitch * calm, dt);
	} else g.goYaw = g.goPitch = 0;
	const down = clamp((-cam.pitch - 0.6) / 0.8, 0, 1);
	const bow = down * down * (3 - 2 * down);
	const soft = share(dt, 0.12);
	g.ahead += (NECK.ahead * bow - g.ahead) * soft;
	g.down += (NECK.down * bow - g.down) * soft;
	g.swings += (swings - g.swings) * share(dt, 0.06);
	cam.x += Math.sin(cam.yaw) * g.ahead + Math.sin(face) * g.swings * calm;
	cam.z -= Math.cos(cam.yaw) * g.ahead + Math.cos(face) * g.swings * calm;
	cam.y -= g.down + Math.abs(g.swings) * 0.1 * calm;
	cam.yaw += g.yaw;
	cam.pitch += g.pitch;
	return cam;
}
