// Feet that stay where they are put down. Everything is told in the frame of the floor, so whoever
// walks through a tram that brakes leaves their feet in the tram.
import { clamp, ease, share } from '../../move/wish';
import { BODY } from './bones';
import type { Doing } from './doing';

export type Foot = {
	left: number;
	up: number;
	ahead: number;
	/** Clockwise from ahead of the floor. */
	yaw: number;
	/** 1 and more stands; below that it is on its way from where it stood. */
	t: number;
	fromLeft: number;
	fromUp: number;
	fromAhead: number;
	fromYaw: number;
	/** How far the heel is up (positive) or the toe (negative), radians. */
	tip: number;
	/** Metres the foot is lifted over the line between its two places. */
	lift: number;
	/** The step it will stand on, or -1 for one that only puts a foot right. */
	step: number;
};
export type Gait = {
	feet: readonly [Foot, Foot];
	steps: number;
	/** 0 to 1: how much somebody walks at all, and m/s. */
	going: number;
	speed: number;
};

const newFoot = (): Foot => ({
	...{ left: 0, up: 0, ahead: 0, yaw: 0, t: 1, fromLeft: 0, fromUp: 0, fromAhead: 0, fromYaw: 0 },
	...{ tip: 0, lift: 0, step: -1 }
});
export const newGait = (): Gait => ({
	feet: [newFoot(), newFoot()],
	steps: 0,
	going: 0,
	speed: 0
});

/** Metres of one step at a speed: the measure move/walk.ts nods by. */
export const strideAt = (speed: number): number => 0.74 + 0.61 * clamp((speed - 1.5) / 3.5, 0, 1);
/** Half the time a foot stands, in steps: walking both feet share the floor, running neither. */
const stands = (speed: number): number => 0.6 - 0.24 * clamp((speed - 2.2) / 1.6, 0, 1);
/** Seconds of a step that only puts a foot right. */
const SET = 0.36;
const APART = 0.088;

export type Home = {
	/** Under the hips, the way the body faces, and half the distance between the feet. */
	left: number;
	ahead: number;
	face: number;
	apart: number;
};
const place = { left: 0, ahead: 0 };

/** Where a foot belongs under somebody at a place: `side` 1 is the right one. */
function under(left: number, ahead: number, face: number, side: number, apart: number) {
	// Right of a heading, clockwise from ahead, is less left and less ahead.
	place.left = left - Math.cos(face) * side * apart;
	place.ahead = ahead - Math.sin(face) * side * apart;
	return place;
}

function lifts(foot: Foot): void {
	foot.fromLeft = foot.left;
	foot.fromUp = foot.up;
	foot.fromAhead = foot.ahead;
	foot.fromYaw = foot.yaw;
	foot.t = 0;
}

const turnTo = (from: number, to: number) => {
	const d = (to - from) % (Math.PI * 2);
	return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};

/** Puts both feet down at once: at the start, and when what one stood on is another thing. */
export function plant(gait: Gait, home: Home, doing: Doing): void {
	gait.feet.forEach((foot, s) => {
		const { left, ahead } = under(home.left, home.ahead, home.face, s ? -1 : 1, home.apart);
		Object.assign(foot, { left, ahead, up: doing.up(left, ahead), yaw: home.face, t: 1, tip: 0 });
		foot.lift = 0;
		foot.step = -1;
	});
}

/** Where a foot is now, between its two places. */
export function footNow(foot: Foot, out: { left: number; up: number; ahead: number; yaw: number }) {
	const k = foot.t >= 1 ? 1 : ease(foot.t);
	out.left = foot.fromLeft + (foot.left - foot.fromLeft) * k;
	out.ahead = foot.fromAhead + (foot.ahead - foot.fromAhead) * k;
	// Up a stair the foot rises first and then goes forward, down it the other way round.
	const rise = foot.up - foot.fromUp;
	const up = clamp(rise > 0 ? k * 1.7 : k * 1.7 - 0.7, 0, 1);
	out.up = foot.fromUp + rise * up + foot.lift;
	out.yaw = foot.fromYaw + turnTo(foot.fromYaw, foot.yaw) * k;
	return out;
}

/** One foot of somebody who walks: its place follows from how many steps were taken. */
function pace(gait: Gait, s: 0 | 1, home: Home, doing: Doing, way: number): void {
	const foot = gait.feet[s]!;
	const { steps, speed } = gait;
	const long = strideAt(speed);
	const stand = stands(speed);
	// The step nearest to now that belongs to this foot, and how far it is away.
	const k = 2 * Math.round((steps - s) / 2) + s;
	const u = steps - k;
	const next = u > stand ? k + 2 : k;
	if (Math.abs(u) <= stand && foot.step !== k && foot.t < 1) land(foot);
	if (Math.abs(u) <= stand) {
		// The heel comes up when the other foot is down ahead.
		foot.tip = 0.62 * clamp((u - stand * 0.45) / (stand * 0.62), 0, 1) ** 1.5 * gait.going;
		foot.tip -= 0.3 * clamp((-u - stand * 0.72) / (stand * 0.28), 0, 1) * gait.going;
		foot.lift = 0;
		return;
	}
	if (foot.t >= 1) {
		lifts(foot);
		foot.step = next;
	}
	const at = (u > 0 ? u - stand : u + 2 - stand) / (2 - 2 * stand);
	foot.t = Math.max(foot.t, Math.min(at, 0.999));
	// The ankle stands behind the middle of the sole, so it comes down a little less far ahead.
	const far = (next - steps) * long - 0.066 - 0.03 * clamp((speed - 1.5) / 2, 0, 1);
	const { left, ahead } = under(
		home.left - Math.sin(way) * far,
		home.ahead + Math.cos(way) * far,
		home.face,
		s ? -1 : 1,
		APART
	);
	foot.left = left;
	foot.ahead = ahead;
	foot.yaw = home.face;
	foot.up = doing.up(left, ahead);
	const t = foot.t;
	foot.lift = (0.045 + 0.05 * clamp((speed - 1.5) / 3, 0, 1)) * Math.sin(Math.PI * t) * gait.going;
	foot.tip = (0.62 * (1 - ease(t / 0.55)) - 0.3 * ease((t - 0.55) / 0.42)) * gait.going;
}

function land(foot: Foot): void {
	foot.t = 1;
	foot.lift = 0;
}

/** Somebody who stands puts one foot after the other right when it is too far from its place. */
function set(gait: Gait, home: Home, doing: Doing, dt: number): void {
	const [a, b] = gait.feet;
	for (const s of [0, 1] as const) {
		const foot = gait.feet[s]!;
		const other = s ? a : b;
		const own = doing.sits?.feet?.[s];
		const { left, ahead } = under(home.left, home.ahead, home.face, s ? -1 : 1, home.apart);
		const [l, h] = own ? [own[0], own[2]] : [left, ahead];
		const gap = Math.hypot(foot.left - l, foot.ahead - h);
		const turn = Math.abs(turnTo(foot.yaw, home.face));
		foot.tip -= foot.tip * share(dt, 0.07);
		if (foot.t >= 1) {
			if (own && gap < 0.12) {
				// On a pedal or a peg the foot goes where that goes.
				foot.left = l;
				foot.ahead = h;
				foot.up = own[1];
				foot.yaw = home.face;
				continue;
			}
			if (
				other.t < 1 ||
				(gap < 0.13 && turn < 0.6 && Math.abs(foot.up - doing.up(foot.left, foot.ahead)) < 0.02)
			)
				continue;
			lifts(foot);
		}
		foot.step = -1;
		foot.t = Math.min(foot.t + dt / SET, 1);
		foot.left = l;
		foot.ahead = h;
		foot.yaw = home.face;
		foot.up = own ? own[1] : doing.up(l, h);
		foot.lift = 0.05 * Math.sin(Math.PI * foot.t);
		if (foot.t >= 1) land(foot);
	}
}

/** Moves both feet on by `dt`. */
export function walkOn(gait: Gait, home: Home, doing: Doing, dt: number): void {
	const speed = Math.hypot(doing.goLeft, doing.goAhead);
	gait.speed = speed;
	const walks = speed > 0.18 && !doing.sits;
	gait.going += ((walks ? clamp(speed / 1.1, 0.35, 1) : 0) - gait.going) * share(dt, 0.12);
	gait.steps = doing.steps >= 0 ? doing.steps : gait.steps + (speed * dt) / strideAt(speed);
	if (!walks) {
		set(gait, home, doing, dt);
		return;
	}
	const way = Math.atan2(-doing.goLeft, doing.goAhead);
	pace(gait, 0, home, doing, way);
	pace(gait, 1, home, doing, way);
}

export type Ankle = { x: number; y: number; z: number };
/**
 * The ankle of a foot that stands at (0, 0, 0) looking to -z: with its heel up it turns about the
 * ball, with its toe up about the heel.
 */
export function ankleOf(tip: number, out: Ankle): Ankle {
	const about = tip > 0 ? -BODY.ball : BODY.heel;
	const [sin, cos] = [Math.sin(-tip), Math.cos(-tip)];
	const [y, z] = [BODY.ankle, -about];
	out.x = 0;
	out.y = y * cos - z * sin;
	out.z = about + y * sin + z * cos;
	return out;
}
