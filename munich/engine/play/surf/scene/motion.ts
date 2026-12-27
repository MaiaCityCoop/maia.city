// What moves on a pose: weight from foot to foot, breath, a head that follows the rider, steps, and
// how a body stands on a leaning board. Every function changes a row that is there already.
import { P, type Pose, turnOf } from '../body/skeleton';
import type { Stage } from '../look/figures';
import type { Riding } from '../ride/path';
import { clamp, drift, swing } from './dice';

/** Puts a figure's frame somewhere: which way it faces, leans, rolls, and how big it is. */
export function stageAt(
	out: Stage,
	x: number,
	y: number,
	z: number,
	yaw: number,
	size: number,
	lean = 0,
	roll = 0
): Stage {
	turnOf(out, yaw, lean, roll);
	for (let i = 0; i < 9; i++) out[i]! *= size;
	out[9] = x;
	out[10] = y;
	out[11] = z;
	return out;
}

const HELD = [P.hand[0], P.hand[1], P.thing] as const;
/** Moves hips and whatever the hands hold; the feet stay, the knees give. */
export function shift(p: Pose, x: number, y: number, z: number, hands = 0.9): void {
	p[P.at]! += x;
	p[P.at + 1]! += y;
	p[P.at + 2]! += z;
	for (const o of HELD) {
		p[o]! += x * hands;
		p[o + 1]! += y * hands;
		p[o + 2]! += z * hands;
	}
}

/** Waiting: never quite still. `cold` makes one hop and rub a little. */
export function wait(p: Pose, time: number, seed: number, cold: number): void {
	const sway = drift(time, seed, 0.55);
	const lean = drift(time, seed + 3, 0.4);
	const dip = cold * 0.012 * Math.max(Math.sin(time * 7.3 + seed) * drift(time, seed + 9, 0.3), 0);
	shift(p, 0.034 * sway, -0.006 * Math.abs(sway) - dip, 0.014 * lean);
	p[P.hips + 2]! += 0.045 * sway;
	p[P.back + 1]! -= 0.05 * sway;
	p[P.back]! += 0.012 * Math.sin(time * 1.35 + seed) + 0.02 * lean;
	// Weight on one leg bends the other knee and lifts its heel.
	const [left, right] = [Math.max(sway, 0), Math.max(-sway, 0)];
	p[P.foot[0] + 4]! -= 0.12 * left;
	p[P.foot[0] + 1]! += 0.014 * left;
	p[P.foot[1] + 4]! -= 0.12 * right;
	p[P.foot[1] + 1]! += 0.014 * right;
}

/** The head goes to a place, the back helps a little; `share` 0 leaves it alone. */
export function lookTo(p: Pose, stage: Stage, x: number, y: number, z: number, share = 1): void {
	const [dx, dy, dz] = [x - stage[9]!, y - stage[10]! - 1.6, z - stage[11]!];
	const facing = Math.atan2(-stage[6]!, stage[8]!);
	const body = p[P.hips]! + p[P.back + 2]!;
	const turn = clamp(swing(facing + body, Math.atan2(dx, -dz)), -1.75, 1.75);
	const back = 0.22 * turn * share;
	p[P.back + 2]! += back;
	p[P.head]! += clamp(turn * share - back - p[P.head]! * share, -1.15, 1.15);
	const down = -Math.atan2(dy, Math.hypot(dx, dz));
	const bend = p[P.hips + 1]! + p[P.back]!;
	p[P.head + 1]! += (clamp(down - bend * Math.cos(turn), -0.75, 0.6) - p[P.head + 1]!) * share;
}

/** Steps along a way that is `gone` metres long so far. */
export function step(p: Pose, gone: number, pace: number, free: 0 | 1 | -1): void {
	const long = 0.62 + 0.12 * pace;
	const phase = (gone / (long * 2)) * Math.PI * 2;
	const reach = Math.min(pace, 1) * long * 0.5;
	for (const i of [0, 1] as const) {
		const a = phase + i * Math.PI;
		// Two thirds of the round the foot stands and is passed over, then it swings ahead.
		const t = (a / (Math.PI * 2)) % 1;
		const u = t < 0 ? t + 1 : t;
		const stands = u < 0.62;
		const along = stands ? 1 - (2 * u) / 0.62 : -1 + (2 * (u - 0.62)) / 0.38;
		const swings = stands ? 0 : Math.sin(((u - 0.62) / 0.38) * Math.PI);
		const f = P.foot[i];
		p[f]! *= 0.72;
		p[f + 2] = -along * reach + 0.01;
		p[f + 1] =
			0.085 + 0.1 * swings * Math.min(pace, 1) + 0.045 * Math.max(-along, 0) * (stands ? 1 : 0.4);
		p[f + 4] = stands
			? 0.22 * Math.max(along, 0) - 0.5 * Math.max(-along - 0.3, 0)
			: -0.5 + 0.7 * (along + 1) * 0.5;
		p[f + 5] = 0.06;
		if (free === i || free === -1) {
			const h = P.hand[i];
			p[h + 2] = -0.04 + along * 0.2 * Math.min(pace, 1);
			p[h + 1]! += 0.03 * Math.abs(along);
		}
	}
	const bob = 0.018 * Math.cos(phase * 2) - 0.018;
	shift(p, 0.018 * Math.sin(phase), bob, 0, 0.8);
	p[P.hips]! += 0.09 * Math.cos(phase);
	p[P.back + 2]! -= 0.12 * Math.cos(phase);
	p[P.back]! += 0.05;
}

/** Stands on the board: feet go with its lean, hips stay over it, arms reach out of the turn. */
export function balance(p: Pose, r: Riding, time: number, seed: number): void {
	const [sr, sp] = [Math.sin(r.roll), Math.sin(r.pitch)];
	for (const f of P.foot) {
		p[f + 1]! += -p[f]! * sr - p[f + 2]! * sp;
		p[f + 4]! += 0;
	}
	// The body leans half as much as the board, and against the turn from the hips up.
	const lean = r.roll * 0.55;
	const shake = drift(time, seed, 2.3) * 0.02;
	p[P.at]! += Math.sin(lean) * 0.42 + shake;
	p[P.at + 2]! -= sp * 0.5 - 0.02;
	p[P.at + 1]! -=
		0.05 * Math.abs(r.turning) + 0.02 * drift(time, seed + 5, 2.9) + Math.abs(sr) * 0.05;
	p[P.back + 2]! += clamp(-r.turning * 0.16, -0.4, 0.4);
	p[P.back + 1]! += -lean * 0.25;
	const swingArm = clamp(r.turning * 0.09, -0.2, 0.2);
	for (const i of [0, 1] as const) {
		const h = P.hand[i];
		p[h]! += Math.sin(lean) * 0.5 + (i ? swingArm : -swingArm) * 0.6;
		p[h + 1]! += 0.05 * drift(time, seed + 7 + i, 1.7) - (p[h]! > 0 ? 1 : -1) * sr * 0.22;
		p[h + 2]! += 0.07 * drift(time, seed + 17 + i, 1.4) - swingArm;
	}
}
