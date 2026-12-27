// Standing, walking, backing off, jogging and sprinting: legs that follow the steps laid down
// beforehand, a pelvis that rides on them, arms that swing against them, a trunk that leans into
// speed and turns, and a head that keeps its eyes on the ball.
import { FLAGS, REFEREE } from '../play/game';
import type { Tape, Where } from '../play/tape';
import { LEG_LONG, type Limb, type P3, type Pose } from './rig';
import type { Steps } from './steps';

export const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);
export const ease = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ankle over the sole; the heel behind it and the ball of the foot before it. */
const [ANKLE, HEEL, BALL] = [0.085, 0.063, -0.147];
const where = (): Where => ({ x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: -1 });

/** Where somebody is and how he moves, in his own frame. */
export class Body {
	id = 0;
	second = 0;
	readonly at = where();
	heading = 0;
	speed = 0;
	/** 0 walking to 1 running, however slowly; and 0 trotting to 1 sprinting. */
	jog = 0;
	run = 0;
	/** Speeding up: ahead and to the right, metres a second squared. */
	ahead = 0;
	right = 0;
	phase = 0;
	/** Height as a share of 1.76 m. */
	scale = 1;
	private c = 1;
	private s = 0;
	private readonly b = where();

	constructor(
		readonly tape: Tape,
		readonly steps: Steps
	) {}

	/** Somebody who is not on the tape: a substitute, a ball boy. */
	stay(id: number, second: number, scale: number, x: number, z: number, heading: number): void {
		const [fx, fz] = [Math.sin(heading), -Math.cos(heading)];
		Object.assign(this.at, { x, z, vx: 0, vz: 0, fx, fz });
		Object.assign(this, { id, second, scale, heading, c: -fz, s: fx });
		this.speed = this.jog = this.run = this.ahead = this.right = this.phase = 0;
	}

	set(id: number, second: number, scale: number): void {
		const { tape, at, b } = this;
		this.id = id;
		this.second = second;
		this.scale = scale;
		tape.where(id, second, at);
		tape.where(id, second + 0.24, b);
		const [vx, vz] = [b.vx, b.vz];
		tape.where(id, second - 0.24, b);
		const [ax, az] = [(vx - b.vx) / 0.48, (vz - b.vz) / 0.48];
		this.c = -at.fz;
		this.s = at.fx;
		this.heading = Math.atan2(at.fx, -at.fz);
		this.speed = Math.hypot(at.vx, at.vz);
		this.jog = this.steps.jogAt(id, second);
		this.run = ease(1.9, 7.6, this.speed) * this.jog;
		this.ahead = clamp(ax * at.fx + az * at.fz, -7, 6);
		this.right = clamp(ax * this.c + az * this.s, -7, 7);
		this.phase = this.steps.phaseAt(id, second);
	}
	/** A place of the pitch in the body's own frame. */
	local(x: number, y: number, z: number, out: P3): P3 {
		const [dx, dz] = [(x - this.at.x) / this.scale, (z - this.at.z) / this.scale];
		out[0] = this.c * dx + this.s * dz;
		out[1] = y / this.scale;
		out[2] = this.c * dz - this.s * dx;
		return out;
	}
	/** And back. */
	world([x, y, z]: Readonly<P3>, out: P3): P3 {
		out[0] = this.at.x + (this.c * x - this.s * z) * this.scale;
		out[1] = y * this.scale;
		out[2] = this.at.z + (this.s * x + this.c * z) * this.scale;
		return out;
	}
}

type Foot = { at: P3; pitch: number; yaw: number };
const foot = (): Foot => ({ at: [0, 0, 0], pitch: 0, yaw: 0 });
const [LAST, NEXT] = [foot(), foot()];
const spot = where();
const place: P3 = [0, 0, 0];

/** A foot on the ground at a share of its time there: heel first, flat, then over the toes. */
function down(b: Body, step: number, share: number, out: Foot): void {
	b.tape.where(b.id, b.steps.timeOf(b.id, step), spot);
	const side = step % 2 ? 1 : -1;
	const wide = mix(0.105, 0.055, b.run) * side * b.scale;
	b.local(spot.x - spot.fz * wide, 0, spot.z + spot.fx * wide, place);
	const going = clamp(b.speed / 1.3, 0, 1);
	const strike = 0.26 * going * (1 - b.run) * (1 - ease(0, 0.16, share));
	const push = -mix(0.75, 1.15, b.run) * going * ease(0.5, 1, share);
	const pitch = strike + push;
	const pivot = pitch > 0 ? HEEL : BALL;
	const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
	const yaw = Math.atan2(
		b.at.fx * spot.fz - b.at.fz * spot.fx,
		b.at.fx * spot.fx + b.at.fz * spot.fz
	);
	// Along the foot from its pivot, seen in the body's frame.
	const along = pivot + ANKLE * s - pivot * c + 0.02;
	out.at[0] = place[0] - Math.sin(yaw) * along;
	out.at[1] = ANKLE * c + pivot * s;
	out.at[2] = place[2] + Math.cos(yaw) * along;
	out.pitch = pitch;
	out.yaw = -yaw + side * -0.09;
}

/** Share of a round a foot is on the ground: walking one foot always is, running for a while none. */
const dutyAt = (b: Body) => mix(0.62, mix(0.38, 0.25, ease(2.4, 7, b.speed)), b.jog);

function step(b: Body, limb: Limb, right: boolean): void {
	const duty = dutyAt(b);
	const [before, after] = [0.42 * duty, 0.58 * duty];
	const p = b.phase - (right ? 0.5 : 0);
	const near = Math.round(p);
	const off = p - near;
	const own = near * 2 + (right ? 1 : 0);
	if (off >= -before && off <= after) {
		down(b, own, (off + before) / duty, LAST);
		for (let i = 0; i < 3; i++) limb.at[i] = LAST.at[i]!;
		limb.pitch = LAST.pitch;
		limb.yaw = LAST.yaw;
		return;
	}
	const from = off > after ? own : own - 2;
	const u = clamp((off > after ? off - after : off + 1 - after) / (1 - duty), 0, 1);
	down(b, from, 1, LAST);
	down(b, from + 2, 0, NEXT);
	const e = u + (ease(0, 1, u) - u) * 0.7;
	const lift = mix(0.045 + 0.05 * clamp(b.speed / 1.5, 0, 1), mix(0.25, 0.42, b.run), b.jog);
	limb.at[0] = mix(LAST.at[0], NEXT.at[0], e);
	limb.at[2] = mix(LAST.at[2], NEXT.at[2], e);
	// The heel comes up behind first, then the knee leads and the foot reaches out.
	limb.at[1] = mix(LAST.at[1], NEXT.at[1], ease(0, 0.9, u)) + lift * 5.5 * u * (1 - u) ** 1.55;
	const tuck = -1.25 * Math.max(b.run, 0.5 * b.jog) * Math.sin(Math.PI * Math.min(u * 1.25, 1));
	limb.pitch = mix(LAST.pitch, NEXT.pitch, ease(0.1, 0.85, u)) + tuck * 0.8;
	limb.yaw = mix(LAST.yaw, NEXT.yaw, u);
}

/**
 * Brings the pelvis low enough for both legs. The leg in the air counts as well: its foot is on its
 * way to where it will stand, so the body sinks before the step and not in the moment of it.
 */
export function settle(pose: Pose): void {
	for (const [limb, side] of [
		[pose.footL, -0.092],
		[pose.footR, 0.092]
	] as const) {
		const [dx, dz] = [limb.at[0] - pose.hips[0] - side, limb.at[2] - pose.hips[2]];
		const flat = Math.min(Math.hypot(dx, dz), 0.7);
		const most = limb.at[1] + Math.sqrt(LEG_LONG * LEG_LONG * 0.995 - flat * flat) + 0.05;
		// The lower of the two, with a round corner between them.
		const near = clamp(0.5 + (pose.hips[1] - most) / 0.08, 0, 1);
		pose.hips[1] = mix(pose.hips[1], most, near) - 0.04 * near * (1 - near);
	}
}

const TAU = Math.PI * 2;
export type Eyes = { x: number; y: number; z: number };

/** The whole body as it stands or goes; deeds.ts puts on top what somebody does with the ball. */
export function gait(b: Body, pose: Pose): void {
	const { jog, run, speed, phase } = b;
	const going = clamp(speed / 1.4, 0, 1);
	step(b, pose.footL, false);
	step(b, pose.footR, true);
	const beat = phase * TAU;
	const own = Math.sin(b.second * 1.1 + b.id * 1.7);
	pose.spine[0] = 0;
	pose.spine[1] = 1;
	pose.spine[2] = 0;
	pose.head.fill(0);
	// Whoever turns or speeds up brings his weight to the inside and ahead of his feet.
	pose.hips[0] = clamp(b.right * 0.026, -0.2, 0.2) + 0.012 * own * (1 - going);
	// Walking carries it highest over the standing leg; running sinks into that knee and flies.
	const high = mix(0.945 - 0.02 * going, mix(0.918, 0.9, run), jog);
	pose.hips[1] = high - mix(-0.014 * going, 0.037, jog) * Math.cos(beat * 2);
	pose.hips[2] = -clamp(b.ahead * 0.022, -0.16, 0.13) - 0.015 * jog - 0.025 * run;
	settle(pose);
	const lean = clamp(
		speed * 0.026 * Math.sign(b.at.vx * b.at.fx + b.at.vz * b.at.fz) + b.ahead * 0.05,
		-0.28,
		0.5
	);
	const roll = clamp(b.right * 0.05, -0.3, 0.3);
	const twist = mix(0.08, mix(0.13, 0.2, run), jog) * going;
	pose.lean[0] = -0.02 - lean * 0.45;
	pose.lean[1] = twist * 0.55 * Math.sin(beat);
	pose.lean[2] = -roll * 0.5 + 0.03 * going * Math.cos(beat);
	pose.chest[0] = -0.04 - lean * 0.55 + 0.012 * own;
	pose.chest[1] = -twist * 1.5 * Math.sin(beat);
	pose.chest[2] = -roll * 0.45 - 0.03 * going * Math.cos(beat);
	swing(b, pose, beat, going);
}

function swing(b: Body, pose: Pose, beat: number, going: number): void {
	const { jog, run } = b;
	const much = mix(0.3, mix(0.48, 0.92, run), jog) * going;
	const ready = (1 - jog) * (b.id < REFEREE ? 1 : 0);
	for (const [arm, sign] of [
		[pose.armL, 1],
		[pose.armR, -1]
	] as const) {
		const s = Math.sin(beat) * sign;
		arm.held = 0;
		arm.swing = much * s - 0.06 - 0.12 * jog - 0.06 * run + 0.1 * ready;
		arm.out = 0.1 + 0.08 * jog + 0.08 * run + 0.16 * ready;
		arm.turn = 0.25 * Math.max(run, 0.5 * jog) * Math.max(s, 0);
		// Whoever runs carries the elbows at a right angle.
		arm.bend = mix(0.28, 1.5, jog) + 0.3 * much * s + 0.35 * ready;
		arm.pole[0] = -sign * 0.5;
		arm.pole[1] = -0.7;
		arm.pole[2] = 0.75;
	}
	// The assistants carry their flag in the right hand, hanging down.
	if ((FLAGS as readonly number[]).includes(b.id)) {
		pose.armR.bend = 0.12;
		pose.armR.swing *= 0.4;
	}
}

const seen: P3 = [0, 0, 0];
/**
 * Eyes on the ball, as far as a neck goes; the chest turns after it a little. What deeds.ts wants of
 * the head comes on top, and whoever flies or lies looks where his body takes him.
 */
export function look(b: Body, pose: Pose, eyes: Eyes): void {
	const { head, chest, lean, hips } = pose;
	const much = ease(0.55, 0.97, pose.spine[1]);
	b.local(eyes.x, eyes.y, eyes.z, seen);
	const [x, z] = [seen[0] - hips[0], seen[2] - hips[2]];
	const flat = Math.hypot(x, z);
	const left = clamp(Math.atan2(-x, -z), -2, 2) * ease(0.2, 1, flat) * much;
	chest[1] += clamp(left * 0.22, -0.35, 0.35) * (1 - 0.6 * b.run);
	head[1] += clamp(left - (chest[1] + lean[1]) * much, -1.15, 1.15) * (1 - 0.25 * b.run);
	const up = Math.atan2(seen[1] - 1.62, Math.max(flat, 0.3));
	head[0] += (clamp(up, -0.85, 0.6) - chest[0] - lean[0]) * 0.8 * much;
	head[2] -= (chest[2] + lean[2]) * 0.8 * much;
}
