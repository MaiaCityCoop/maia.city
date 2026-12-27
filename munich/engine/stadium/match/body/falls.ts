// Bodies that leave their feet: a keeper's leap for the ball and how he comes down, a tackler on
// one hip, somebody tripped.
import type { Act } from '../play/game';
import { type Body, clamp, ease, mix } from './gait';
import type { Limb, P3, Pose } from './rig';

const ball: P3 = [0, 0, 0];
const to: P3 = [0, 0, 0];
export const lerp = (a: P3, b: Readonly<P3>, t: number) => {
	for (let i = 0; i < 3; i++) a[i] = mix(a[i]!, b[i]!, t);
};

/** Hands to a place, elbows out: `wide` metres between the palms and the middle. */
export function hands(pose: Pose, at: Readonly<P3>, wide: number, much = 1): void {
	if (much <= 0) return;
	for (const [arm, side] of [
		[pose.armL, -1],
		[pose.armR, 1]
	] as const) {
		const share = arm.held > 0 ? much : 1;
		arm.held = Math.max(arm.held, much);
		lerp(arm.at, [at[0] + side * wide, at[1], at[2] + 0.05], share);
		lerp(arm.pole, [side * 0.75, -0.6, 0.35], share);
	}
}

/** Going down to a ball that comes at him, both hands behind it. */
function gather(pose: Pose, t: number): void {
	const much = ease(-0.4, -0.08, t) * (1 - ease(0.15, 0.5, t));
	const low = clamp(1.15 - ball[1], 0, 1);
	pose.hips[0] += ball[0] * 0.4 * much;
	pose.hips[1] -= Math.min(low, 0.62) * 0.62 * much;
	pose.hips[2] += Math.min(ball[2] + 0.35, 0) * 0.6 * much;
	pose.chest[0] -= low * 0.55 * much;
	hands(pose, [ball[0], ball[1], Math.min(ball[2], -0.25)], 0.1, much);
}

/** The keeper: a flat catch when it comes at him, a leap to wherever else it goes. */
export function dive(b: Body, pose: Pose, act: Act): void {
	const t = b.second - act.at;
	if (t < -0.5 || t > 1.7) return;
	b.local(act.x, act.y, act.z, ball);
	const wide = Math.hypot(ball[0], ball[2]) || 1;
	if (wide < 0.72) {
		gather(pose, t);
		return;
	}
	// The way he leaps, seen from above; everything below lies in that plane.
	const [px, pz] = [ball[0] / wide, ball[2] / wide];
	const [dx, dy] = [wide - 0.1, ball[1] - 0.8];
	const far = Math.hypot(dx, dy) || 1;
	const [flat, high] = [dx / far, dy / far];
	const left = Math.max(far - 1.12, 0);
	const fly = ease(-0.46, 0, t);
	const land = ease(0.02, 0.36, t);
	const up = ease(0.85, 1.6, t);
	const go = mix(0, 0.1 + flat * left, fly) + 0.45 * land;
	const rise = Math.max(0.8 + high * left, 0.3);
	pose.hips[0] = mix(px * go, pose.hips[0], up);
	pose.hips[1] = mix(mix(mix(0.82, rise, fly), 0.19, land * land), pose.hips[1], up);
	pose.hips[2] = mix(pz * go, pose.hips[2], up);
	const tip = fly * (1 - up);
	const lies = Math.max(flat, 0.55) * tip;
	pose.spine[0] = px * lies;
	pose.spine[1] = mix(1, mix(Math.max(high + 0.12, 0.1), 0.04, land), tip);
	pose.spine[2] = pz * lies;
	pose.lean[0] *= up;
	pose.lean[1] = -px * 0.25 * tip;
	pose.lean[2] *= up;
	for (let i = 0; i < 3; i++) pose.chest[i] = pose.chest[i]! * up;
	pose.head[0] = 0.35 * Math.abs(pz) * tip;
	pose.head[1] = -px * 0.35 * tip;
	launch(pose, px >= 0 ? 1 : -1, ease(-0.3, -0.05, t) * (1 - up));
	const reach = mix(wide, 0, land);
	const arms: P3 = [
		px * reach + (pose.hips[0] + px * 1.02) * land,
		Math.max(mix(ball[1], 0.22, land), 0.16),
		pz * reach + (pose.hips[2] + pz * 1.02) * land
	];
	hands(pose, arms, 0.09, ease(-0.42, -0.1, t) * (1 - ease(0, 0.6, up)));
}

/** The leg nearer to the ball pushes off, the other knee comes up. */
function launch(pose: Pose, side: number, much: number): void {
	const [push, knee] = side > 0 ? [pose.footR, pose.footL] : [pose.footL, pose.footR];
	const [sx, sy, sz] = pose.spine;
	const n = Math.hypot(sx, sy, sz) || 1;
	const trail = (limb: Limb, long: number, ahead: number, across: number) => {
		to[0] = pose.hips[0] - (sx / n) * long - (sy / n) * across * side;
		to[1] = Math.max(pose.hips[1] - (sy / n) * long + (Math.abs(sx) / n) * across, 0.09);
		to[2] = pose.hips[2] - (sz / n) * long + (ahead * Math.abs(sx)) / n;
		lerp(limb.at, to, much);
		limb.pitch = mix(limb.pitch, -0.8, much);
	};
	trail(push, 0.8, 0.12, 0);
	trail(knee, 0.55, -0.22, 0.12);
}

/** Down on one hip, the leading boot at the ball. */
export function slide(b: Body, pose: Pose, act: Act): void {
	const t = b.second - act.at;
	const much = ease(-0.3, -0.02, t) * (1 - ease(0.75, 1.5, t));
	if (much <= 0) return;
	b.local(act.x, act.y, act.z, ball);
	const side = b.id % 2 ? 1 : -1;
	pose.hips[1] = mix(pose.hips[1], 0.2, much);
	pose.hips[2] = mix(pose.hips[2], 0.1, much);
	pose.spine[0] = -side * 0.5 * much;
	pose.spine[1] = mix(1, 0.62, much);
	pose.spine[2] = 0.6 * much;
	const [front, back] = side > 0 ? [pose.footR, pose.footL] : [pose.footL, pose.footR];
	const reach = 1 - ease(0.1, 0.5, t);
	to[0] = mix(side * 0.1, clamp(ball[0], -0.4, 0.4), reach);
	to[1] = 0.12;
	to[2] = pose.hips[2] - 0.78;
	lerp(front.at, to, much);
	front.pitch = mix(front.pitch, 0.25, much);
	lerp(back.at, [-side * 0.3, 0.1, pose.hips[2] - 0.12], much);
	back.pitch = mix(back.pitch, -0.9, much);
	const [low, high] = side > 0 ? [pose.armL, pose.armR] : [pose.armR, pose.armL];
	low.held = much;
	low.at[0] = -side * 0.55;
	low.at[1] = 0.07;
	low.at[2] = pose.hips[2] + 0.42;
	high.out = mix(high.out, 1.3, much);
	high.bend = mix(high.bend, 0.6, much);
}

/** Tripped: forward onto hands and knees, over onto the side, up again after a while. */
export function fall(b: Body, pose: Pose, act: Act): void {
	const t = b.second - act.at;
	const lasts = act.vx;
	const much = ease(0, 0.42, t) * (1 - ease(lasts - 0.35, lasts + 0.65, t));
	if (much <= 0) return;
	const side = b.id % 2 ? 1 : -1;
	const over = ease(0.4, 0.95, t);
	pose.hips[1] = mix(pose.hips[1], 0.17, much);
	pose.spine[0] = side * 0.35 * over * much;
	pose.spine[1] = mix(1, 0.08, much);
	pose.spine[2] = mix(0, -1, much);
	pose.lean[1] = side * 1.2 * over * much;
	pose.chest[0] = 0.15 * much;
	pose.head[0] = 0.2;
	for (const [limb, s] of [
		[pose.footL, -1],
		[pose.footR, 1]
	] as const) {
		const bent = s === side ? 0.42 : 0.72;
		lerp(limb.at, [s * 0.14, 0.11 + (s === side ? 0.1 : 0), pose.hips[2] + bent], much);
		limb.pitch = mix(limb.pitch, -1.3, much);
	}
	hands(pose, [side * 0.1, 0.09, pose.hips[2] - 0.62], 0.3, ease(0.2, 0.9, much));
}
