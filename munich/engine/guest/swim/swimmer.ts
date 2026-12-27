// One body in the water, step by step: what the arms add to what the river does, what stops it,
// and how deep it is under. The eye rides the real surface; only a dive or a jump puts it below.
import { clamp, share, type Wish } from '../../move/wish';
import { still, waterAt } from '../../water/surface';
import { carries, type Waters } from './waters';
import { besideRope, type Rope, sag } from './weirs';

/** Metres from the water to the eyes of somebody who swims with the chin on it. */
export const HAND = 0.15;
/** Metres of water in which a standing body begins to float: about where the chest gets wet. */
export const FLOATS = 1.22;
/** Metres a second: an easy breaststroke, and a crawl. */
export const BREAST = 0.95;
export const CRAWL = 1.45;
/** Seconds one stroke takes, and those of a crawl. */
const STROKE = { breast: 2.1, crawl: 1.15 } as const;
/** Seconds a breath lasts. */
export const BREATH = 14;
/** Metres kept between the eyes and the bed. */
const OVER_BED = 0.3;
/** Metres a rope reaches: here one holds on to it. */
const ROPE = 0.55;
const HEADS = 0.6;

export type Swimmer = {
	x: number;
	z: number;
	/** Height of the eyes, and of the water over them where they are. */
	eye: number;
	level: number;
	depth: number;
	/** What the arms do, against the water; what the water has already taken along; the sum. */
	ownX: number;
	ownZ: number;
	runX: number;
	runZ: number;
	vx: number;
	vz: number;
	yaw: number;
	pitch: number;
	/** Metres of water over where the eyes would float, and how a jump drives one down. */
	under: number;
	plunge: number;
	diving: boolean;
	rising: boolean;
	/** Metres down one wants to be, and the seconds of breath left. */
	goal: number;
	breath: number;
	/** Where the arms are in their stroke, 0 to 1; how much one swims, crawls and floats still. */
	stroke: number;
	works: number;
	crawls: number;
	/** Something solid is touched; and the rope one holds, if one does. */
	held: boolean;
	rope: Rope | null;
};

const here = still();
const out = { x: 0, z: 0 };

export function newSwimmer(x: number, z: number, yaw: number, pitch = 0): Swimmer {
	const w = waterAt(x, z, 0, here);
	const level = w?.level ?? 0;
	return {
		...{ x, z, eye: level + HAND, level, depth: w?.depth ?? 1 },
		...{ ownX: 0, ownZ: 0, runX: w?.flowX ?? 0, runZ: w?.flowZ ?? 0, vx: 0, vz: 0 },
		...{ yaw, pitch, under: 0, plunge: 0, diving: false, rising: false, goal: 0 },
		...{ breath: BREATH, stroke: 0, works: 0, crawls: 0, held: false, rope: null }
	};
}

/** The push of one stroke around its mean: arms and legs, then a glide. */
export const pushAt = (s: Swimmer): number =>
	1 + (1 - s.crawls) * 0.34 * Math.sin((s.stroke - 0.12) * Math.PI * 2);

function arms(s: Swimmer, wish: Wish, dt: number): void {
	s.yaw += wish.turn + wish.spin * dt * 1.3;
	s.pitch = clamp(s.pitch + wish.tilt, -1.35, 1.35);
	const push = Math.min(Math.hypot(wish.ahead, wish.side), 1);
	const facing = push ? wish.ahead / Math.hypot(wish.ahead, wish.side) : 0;
	const fast = push * wish.fast * (facing > 0.4 && !s.diving ? 1 : 0);
	s.works += (push - s.works) * share(dt, 0.4);
	s.crawls += (fast - s.crawls) * share(dt, 0.45);
	const lasts = STROKE.breast + (STROKE.crawl - STROKE.breast) * s.crawls;
	s.stroke = (s.stroke + (dt / lasts) * (0.35 + 0.65 * s.works)) % 1;
	const top = BREAST + (CRAWL - BREAST) * s.crawls;
	// On the back and on the side one gets along at half the pace.
	const speed = push * top * pushAt(s) * (facing > 0.3 ? 1 : 0.55);
	const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
	const flat = s.diving ? Math.cos(s.pitch) : 1;
	const k = push ? speed / Math.hypot(wish.ahead, wish.side) : 0;
	const rate = share(dt, push ? 0.45 : 0.9);
	s.ownX += ((sin * wish.ahead * flat + cos * wish.side) * k - s.ownX) * rate;
	s.ownZ += ((sin * wish.side - cos * wish.ahead * flat) * k - s.ownZ) * rate;
	if (s.diving) s.goal = Math.max(s.goal - Math.sin(s.pitch) * wish.ahead * top * dt, 0.35);
}

/** Whoever comes to a rope holds on to it and is led along it to the nearer bank. */
function roped(s: Swimmer, waters: Waters, to: { x: number; z: number }): void {
	s.rope = null;
	for (const rope of waters.ropes) {
		const [mx, mz] = [(rope.a[0] + rope.b[0]) / 2, (rope.a[1] + rope.b[1]) / 2];
		if (Math.abs(mx - s.x) + Math.abs(mz - s.z) > rope.long + 40) continue;
		const [along, straight] = besideRope(rope, s.x, s.z);
		const above = straight + sag(rope, along);
		const sinks = to.x * rope.up[0] + to.z * rope.up[1];
		if (above < -0.4 || above + sinks > ROPE || along < -6 || along > rope.long + 6) continue;
		s.rope = rope;
		const [ux, uz] = [(rope.b[0] - rope.a[0]) / rope.long, (rope.b[1] - rope.a[1]) / rope.long];
		const way = along < rope.long / 2 ? -1 : 1;
		const [low, high] = [0.45, rope.long - 0.45];
		const slides = clamp(way * HEADS * step, low - along, high - along);
		const back = Math.max(ROPE - above, Math.min(sinks, 0));
		const up = clamp(back, -0.1, 0.06);
		to.x = ux * slides + rope.up[0] * up;
		to.z = uz * slides + rope.up[1] * up;
		return;
	}
}
let step = 0;
const to = { x: 0, z: 0 };

/** Moves the body by `to`, along whatever it touches. */
function goes(s: Swimmer, waters: Waters): void {
	const far = Math.hypot(to.x, to.z);
	const parts = Math.max(1, Math.ceil(far / 0.12));
	const [dx, dz] = [to.x / parts, to.z / parts];
	s.held = false;
	for (let i = 0; i < parts; i++) {
		if (waters.fits(s.x + dx, s.z + dz, s.level)) {
			s.x += dx;
			s.z += dz;
			continue;
		}
		s.held = true;
		if (!waters.push(s.x, s.z, s.level, out)) continue;
		const into = Math.min(dx * out.x + dz * out.z, 0);
		const [sx, sz] = [dx - out.x * into, dz - out.z * into];
		// Along the wall, a hand's width off it if it bends, or only off it.
		for (const [along, off] of SLIPS) {
			const [x, z] = [s.x + sx * along + out.x * off, s.z + sz * along + out.z * off];
			if (!waters.fits(x, z, s.level)) continue;
			s.x = x;
			s.z = z;
			break;
		}
	}
}
const SLIPS = [
	[1, 0],
	[1, 0.03],
	[1, 0.08],
	[0.5, 0.05],
	[0, 0.05],
	[0, 0.12]
] as const;

/** Down by a dive or a jump, up again by itself. */
function sinks(s: Swimmer, wish: Wish, dt: number): void {
	const most = Math.max(s.depth - OVER_BED + HAND, 0);
	if (wish.act && !s.diving && s.under < 0.05 && s.depth > 0.95) {
		s.diving = true;
		s.goal = Math.min(0.95, most);
	} else if (wish.act && s.diving) s.diving = false;
	if (s.under > 0.15) s.breath -= dt;
	else s.breath = Math.min(s.breath + dt * 2, BREATH);
	if (s.breath <= 0 || s.depth < 0.8) s.diving = false;
	const goal = s.diving ? Math.min(s.goal, most) : 0;
	s.goal = Math.min(s.goal, most);
	if (s.plunge > 0.05) {
		s.under += s.plunge * dt;
		s.plunge *= Math.exp(-dt / 0.24);
	} else {
		s.plunge = 0;
		const pace = clamp((goal - s.under) * 2.6, s.diving ? -0.8 : -1.15, 0.85);
		s.under += pace * dt;
		if (goal === 0 && s.under < 0.03) s.under = 0;
	}
	s.under = clamp(s.under, 0, most);
	s.rising = !s.diving && s.under > 0;
}

/** One step. Everything the body needs to know of the river it asks `waters`. */
export function swim(s: Swimmer, wish: Wish, dt: number, time: number, waters: Waters): void {
	const w = waterAt(s.x, s.z, time, here);
	if (w) {
		// A body is heavy: it takes the river about half a second to have it along.
		const rate = share(dt, 0.45);
		const along = carries(s.x, s.z);
		s.runX += (w.flowX * along - s.runX) * rate;
		s.runZ += (w.flowZ * along - s.runZ) * rate;
	}
	arms(s, wish, dt);
	const [fromX, fromZ] = [s.x, s.z];
	to.x = (s.ownX + s.runX) * dt;
	to.z = (s.ownZ + s.runZ) * dt;
	step = dt;
	roped(s, waters, to);
	goes(s, waters);
	if (dt > 0) {
		s.vx = (s.x - fromX) / dt;
		s.vz = (s.z - fromZ) / dt;
	}
	if (s.held) {
		s.runX = s.vx - s.ownX;
		s.runZ = s.vz - s.ownZ;
	}
	const now = waterAt(s.x, s.z, time, here);
	if (!now) return;
	s.level = now.level;
	s.depth = now.depth;
	sinks(s, wish, dt);
	// Each pull lifts the mouth out for a breath, and the glide lets it down again.
	const lifts = Math.max(Math.sin((s.stroke - 0.02) * Math.PI * 2), 0) * 0.075;
	const bob = s.works * (1 - s.crawls) * lifts - s.crawls * 0.03;
	s.eye = Math.max(s.level + HAND + (s.under ? 0 : bob) - s.under, s.level - s.depth + 0.16);
}
