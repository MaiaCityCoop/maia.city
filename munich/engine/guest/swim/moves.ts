// The short ways between land and water: the jump from an edge, the climb out over a kerb or up a
// ladder, and the way ashore for whoever is brought there. Each is a path of the eyes in time.
import { onDeck } from '../../riverside/decks';
import type { Space } from '../../move/space';
import { EYE, GIRTH, TALL } from '../../move/walk';
import { type Cam, clamp, ease, swing } from '../../move/wish';
import { still, waterAt } from '../../water/surface';
import type { Ladder } from './ladders';
import { HAND } from './swimmer';
import type { Way, Waters } from './waters';
import { behindRope } from './weirs';

const G = 9.81;
/** Metres one may jump down, and the smallest edge that is a jump at all. */
export const HIGHEST = 3.05;
const LEAST = 0.35;
/** Metres a second at which one leaves the edge, ahead and up. */
const OFF = { ahead: 2.1, up: 1.1 } as const;
const here = still();

/** Metres of water that a jump from this height needs. */
export const needs = (drop: number): number => clamp(0.9 + 0.32 * (drop - 0.5), 0.9, 1.75);

export type Jump = {
	kind: 'jump';
	x: number;
	y: number;
	z: number;
	/** Where the feet meet the water, and when. */
	toX: number;
	toZ: number;
	lasts: number;
	t: number;
	yaw: number;
	pitch: number;
};

/** Metres a railing is high; whoever jumps climbs over it. */
const RAIL = 0.7;

/** The jump somebody could make from here the way they look, or null. */
export function jumpFrom(
	waters: Waters,
	space: Space,
	{ x, y, z, yaw, pitch }: { x: number; y: number; z: number; yaw: number; pitch: number }
): Jump | null {
	const [dx, dz] = [Math.sin(yaw), -Math.cos(yaw)];
	for (let d = 0.5; d < 3.1; d += 0.2) {
		const [px, pz] = [x + dx * d, z + dz * d];
		const w = waterAt(px, pz, 0, here);
		if (!w || (onDeck(px, pz) && waters.bed.carried(px, y, pz))) {
			// A house, a tree or a bank that rises is in the way; a rail one climbs over.
			if (!onDeck(px, pz) && !space.free(px, y, pz, 0.2, TALL))
				if (!space.free(px, y + RAIL, pz, 0.2, TALL - RAIL)) return null;
			continue;
		}
		const drop = y - w.level;
		if (drop > HIGHEST || drop < LEAST) return null;
		if (w.depth < needs(drop) || !waters.fits(px, pz, w.level)) continue;
		if (behindRope(waters.ropes, px, pz)) return null;
		const lasts = (OFF.up + Math.sqrt(OFF.up ** 2 + 2 * G * drop)) / G;
		// As far as the run carries one, if it is as deep there as here.
		const far = Math.max(d, Math.min(OFF.ahead * lasts, d + 0.8));
		const [fx, fz] = [x + dx * far, z + dz * far];
		const deep =
			waters.fits(fx, fz, w.level) && (waterAt(fx, fz, 0, here)?.depth ?? 0) >= needs(drop);
		return {
			...{ kind: 'jump', x, y, z, lasts, t: 0, yaw, pitch },
			...{ toX: deep ? fx : px, toZ: deep ? fz : pz }
		};
	}
	return null;
}

/** The water right behind an edge one looks over: too far down to jump, or too shallow for it. */
export type Edge = { high: boolean; weir: boolean };
export function edgeAt(
	waters: Waters,
	{ x, y, z, yaw }: { x: number; y: number; z: number; yaw: number }
): Edge | null {
	for (let d = 0.4; d < 2.4; d += 0.4) {
		const [px, pz] = [x + Math.sin(yaw) * d, z - Math.cos(yaw) * d];
		const w = waterAt(px, pz, 0, here);
		if (!w || (onDeck(px, pz) && waters.bed.carried(px, y, pz))) continue;
		const drop = y - w.level;
		const weir = drop > 0.9 && !!behindRope(waters.ropes, px, pz);
		if (weir || drop > HIGHEST) return { high: drop > HIGHEST, weir };
		return drop > 0.9 && w.depth < needs(drop) ? { high: false, weir } : null;
	}
	return null;
}

/** The eyes on the way down. Gives back the speed into the water once it is over, else 0. */
export function falls(j: Jump, dt: number, cam: Cam): number {
	j.t += dt;
	const t = Math.min(j.t, j.lasts);
	const k = t / j.lasts;
	cam.x = j.x + (j.toX - j.x) * k;
	cam.z = j.z + (j.toZ - j.z) * k;
	cam.y = j.y + EYE + OFF.up * t - (G / 2) * t * t;
	cam.yaw = j.yaw;
	cam.pitch = j.pitch + (-0.55 - j.pitch) * ease(k) * 0.7;
	return j.t >= j.lasts ? G * j.lasts - OFF.up : 0;
}

export type Climb = {
	kind: 'climb';
	way: Way;
	x: number;
	z: number;
	/** Height of the eyes at the start, and what they looked at. */
	eye: number;
	yaw: number;
	pitch: number;
	lasts: number;
	t: number;
	/** Rungs or steps taken, for the hands and the nod. */
	rungs: number;
};

export function climbFrom(way: Way, cam: Cam): Climb {
	const high = Math.max(way.y + EYE - cam.y, 0.5);
	const lasts = way.kind === 'ladder' ? 1.2 + high * 0.62 : 0.9 + high * 0.55;
	const { x, z, y: eye, yaw, pitch } = cam;
	return { kind: 'climb', way, x, z, eye, yaw, pitch, lasts, t: 0, rungs: high / 0.3 };
}

/** The eyes on the way out: to the wall, up it, and over its edge. True when one stands. */
export function climbs(c: Climb, dt: number, cam: Cam): boolean {
	c.t += dt;
	const k = clamp(c.t / c.lasts, 0, 1);
	const { way } = c;
	const up = ease(clamp((k - 0.1) / 0.72, 0, 1));
	const over = ease(clamp((k - 0.55) / 0.45, 0, 1));
	const near = ease(clamp(k / 0.18, 0, 1)) * 0.3;
	const along = near + (1 - near) * over;
	const pull = Math.sin(up * c.rungs * Math.PI) * 0.03 * (1 - over);
	cam.x = c.x + (way.x - c.x) * along;
	cam.z = c.z + (way.z - c.z) * along;
	cam.y = c.eye + (way.y + EYE - c.eye) * up + pull;
	cam.yaw = c.yaw + swing(c.yaw, way.yaw) * ease(clamp(k / 0.35, 0, 1));
	cam.pitch = c.pitch + (0.1 - c.pitch) * up;
	cam.roll = 0;
	return k >= 1;
}

/** The way down a ladder: backwards over the edge, then rung by rung to the water. */
export type Descent = {
	kind: 'descent';
	x: number;
	y: number;
	z: number;
	/** Where the eyes are when the hands let go. */
	toX: number;
	toY: number;
	toZ: number;
	/** The eyes at the rungs just below the edge. */
	edgeX: number;
	edgeZ: number;
	yaw: number;
	faces: number;
	pitch: number;
	lasts: number;
	t: number;
};

/** Down a ladder from its top, or null where nobody could float or stand at its foot. */
export function descentFrom(waters: Waters, l: Ladder, cam: Cam): Descent | null {
	for (let off = 0.75; off < 1.7; off += 0.15) {
		const [x, z] = [l.x + l.outX * off, l.z + l.outZ * off];
		if (!waters.fits(x, z, l.level)) continue;
		const depth = waterAt(x, z, 0, here)!.depth;
		// Where it is shallow one steps down on to the gravel.
		const toY = here.level + Math.max(HAND, EYE - depth);
		return {
			...{ kind: 'descent', x: cam.x, y: cam.y, z: cam.z, toX: x, toY, toZ: z },
			...{ edgeX: l.x + l.outX * 0.42, edgeZ: l.z + l.outZ * 0.42 },
			...{ yaw: cam.yaw, faces: Math.atan2(-l.outX, l.outZ), pitch: cam.pitch },
			...{ lasts: 1.8 + (cam.y - toY) * 0.6, t: 0 }
		};
	}
	return null;
}

/** One step down. True when the hands let go. */
export function descends(d: Descent, dt: number, cam: Cam): boolean {
	d.t += dt;
	const k = clamp(d.t / d.lasts, 0, 1);
	const over = ease(clamp(k / 0.3, 0, 1));
	const down = ease(clamp((k - 0.12) / 0.88, 0, 1));
	const off = ease(clamp((k - 0.3) / 0.7, 0, 1));
	const pull = Math.sin(down * (d.y - d.toY) * 10.5) * 0.022 * (1 - k);
	cam.x = d.x + (d.edgeX - d.x) * over + (d.toX - d.edgeX) * off;
	cam.z = d.z + (d.edgeZ - d.z) * over + (d.toZ - d.edgeZ) * off;
	cam.y = d.y + (d.toY - d.y) * down + pull;
	cam.yaw = d.yaw + swing(d.yaw, d.faces) * over;
	cam.pitch = d.pitch + (-0.35 * (1 - down) - d.pitch) * over;
	cam.roll = 0;
	return k >= 1;
}

/** The nearest dry place where one stands under the open sky, for whoever is brought ashore. */
export function dryLand(
	waters: Waters,
	space: Space,
	x: number,
	z: number
): { x: number; y: number; z: number } | null {
	for (let r = 1; r < 130; r += 1)
		for (let a = 0; a < 20; a++) {
			const [u, v] = [x + Math.sin((a / 10) * Math.PI) * r, z + Math.cos((a / 10) * Math.PI) * r];
			if (onDeck(u, v, 1) || waterAt(u, v, 0, here)) continue;
			const y = waters.bed.floor(u, 999, v);
			if (Math.abs(y - (waterAt(x, z, 0, here)?.level ?? y)) > 7) continue;
			if (space.free(u, y, v, GIRTH, TALL) && !space.under(u, y, v)) return { x: u, y, z: v };
		}
	return null;
}

export { HAND };
