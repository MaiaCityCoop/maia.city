// What somebody does with the ball, laid over how he runs: the foot is at the ball in the very
// moment it leaves, the forehead under a header, both hands at a catch; a keeper flies, a tackler
// slides, whoever is fouled falls and gets up again.
import { B } from '../../../people/motion/bones';
import { type Act, REFEREE } from '../play/game';
import type { Tape } from '../play/tape';
import { type Body, clamp, ease, look, mix } from './gait';
import { dive, fall, hands, lerp, slide } from './falls';
import type { Limb, P3, Pose, Rig } from './rig';

/** The ball in somebody's hands, from one act to another. */
export type Hold = { who: number; from: number; to: number; end: Act['what']; start: Act };

/** Finds what a player does around a second, and who has the ball in his hands. */
export class Deeds {
	private readonly own = new Map<number, Act[]>();
	readonly holds: Hold[] = [];
	readonly joys: { at: number; who: number }[] = [];
	private readonly cards: number[];

	constructor(readonly tape: Tape) {
		this.cards = tape.told.filter((t) => t.kind === 'card').map((t) => t.at);
		let open: Hold | null = null;
		for (const act of tape.acts) {
			if (!this.own.has(act.who)) this.own.set(act.who, []);
			this.own.get(act.who)!.push(act);
			if (act.what === 'joy') this.joys.push(act);
			if (open && (act.who === open.who || act.who >= 100)) {
				if (act.what === 'catch' || act.what === 'pick') continue;
				open.to = act.at;
				open.end = act.what;
				this.holds.push(open);
				open = null;
			}
			if (act.what === 'catch' || act.what === 'pick')
				open = { who: act.who, from: act.at, to: act.at + 30, end: 'place', start: act };
		}
	}

	/** Everything somebody did or will do around a second, the first one first. */
	around(who: number, second: number): readonly Act[] {
		const list = this.own.get(who);
		if (!list) return [];
		let [low, high] = [0, list.length];
		while (low < high) {
			const middle = (low + high) >> 1;
			if (list[middle]!.at < second - 1.8) low = middle + 1;
			else high = middle;
		}
		let end = low;
		while (end < list.length && list[end]!.at < second + 0.7) end++;
		return list.slice(low, end);
	}
	/** The last act of some kind within so many seconds before. */
	lately(who: number, second: number, back: number, what: RegExp): Act | undefined {
		const list = this.own.get(who);
		if (!list) return undefined;
		for (let i = list.length - 1; i >= 0; i--) {
			const act = list[i]!;
			if (act.at > second) continue;
			if (act.at < second - back) return undefined;
			if (what.test(act.what)) return act;
		}
		return undefined;
	}
	/** Whether the referee holds up a card just now. */
	carding(second: number): boolean {
		return this.cards.some((at) => second > at + 0.3 && second < at + 2.7);
	}
	holding(second: number): Hold | undefined {
		return this.holds.find((h) => second >= h.from && second < h.to);
	}
	joyAt(second: number): { at: number; who: number } | undefined {
		return this.joys.find((j) => second > j.at && second < j.at + 16);
	}
}

const ball: P3 = [0, 0, 0];
const to: P3 = [0, 0, 0];
const root: P3 = [0, 0, 0];
/** How a kick swings: metres back and through, seconds to the ball, how high the foot ends. */
type Kick = { amp: number; quick: number; before: number; after: number; rise: number };
const KICKS: Partial<Record<Act['what'], Kick>> = {
	pass: { amp: 0.5, quick: 0.13, before: 0.34, after: 0.42, rise: 0.32 },
	cross: { amp: 0.72, quick: 0.12, before: 0.42, after: 0.5, rise: 0.75 },
	long: { amp: 0.75, quick: 0.12, before: 0.42, after: 0.52, rise: 0.8 },
	shot: { amp: 0.82, quick: 0.105, before: 0.46, after: 0.52, rise: 0.72 },
	punt: { amp: 0.8, quick: 0.12, before: 0.45, after: 0.55, rise: 1 },
	dribble: { amp: 0.2, quick: 0.12, before: 0.3, after: 0.34, rise: 0.1 },
	trap: { amp: -0.12, quick: 0.16, before: 0.36, after: 0.4, rise: 0.06 },
	tackle: { amp: 0.25, quick: 0.12, before: 0.34, after: 0.42, rise: 0.08 },
	block: { amp: 0.12, quick: 0.12, before: 0.32, after: 0.4, rise: 0.1 }
};

const mark = { x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: 0 };
/** Which foot plays it: the one on the ball's side, or the one that is in the air just then. */
function footOf(b: Body, act: Act): boolean {
	const { x, z, fx, fz } = b.tape.where(b.id, act.at, mark);
	const side = (act.z - z) * fx - (act.x - x) * fz;
	if (Math.abs(side) > 0.2) return side > 0;
	const p = b.steps.phaseAt(b.id, act.at);
	return Math.abs(p - Math.round(p)) < 0.25;
}

/** The leg that kicks goes through the ball; the other one stands beside it. */
function kick(b: Body, pose: Pose, act: Act, k: Kick): void {
	const t = b.second - act.at;
	const much = ease(-k.before, -k.quick * 0.9, t) * (1 - ease(k.quick, k.after, t));
	if (much <= 0) return;
	b.local(act.x, act.y, act.z, ball);
	b.local(act.x + act.vx, 0, act.z + act.vz, to);
	let [dx, dz] = [to[0] - ball[0], to[2] - ball[2]];
	const size = Math.hypot(dx, dz) || 1;
	dx /= size;
	dz /= size;
	const right = footOf(b, act);
	const [limb, other] = right ? [pose.footR, pose.footL] : [pose.footL, pose.footR];
	const side = right ? 1 : -1;
	// Inside of the foot for a pass, the instep for everything hard.
	const inside = act.what === 'pass' || act.what === 'trap' || act.what === 'dribble';
	const swing = Math.sin((Math.PI / 2) * clamp(t / k.quick, -1, 1));
	// 0 while the leg is behind, 1 when it is through.
	const over = (swing + 1) / 2;
	const along = k.amp * swing - (inside ? 0.17 : 0.2);
	const up = Math.abs(swing) ** 2.4 * (t < 0 ? 0.34 * clamp(k.amp / 0.7, 0, 1) : k.rise);
	to[0] = ball[0] + dx * along;
	to[1] = Math.max(ball[1] + (inside ? 0 : 0.03) + up, 0.09);
	to[2] = ball[2] + dz * along;
	// The body comes over the ball, as far as the leg needs it.
	const reach = ease(-k.before, 0, t) * (1 - ease(0, k.after, t));
	const [hx, hz] = [ball[0] - side * 0.1, ball[2] + 0.22];
	const far = Math.hypot(hx, hz);
	const pull = far > 0.22 ? Math.min((far - 0.22) / far, 0.7) : 0;
	pose.hips[0] += hx * pull * reach;
	pose.hips[2] += hz * pull * reach;
	pose.hips[1] = Math.min(pose.hips[1], mix(pose.hips[1], 0.87, much));
	lerp(limb.at, to, much);
	limb.pitch = mix(limb.pitch, inside ? -0.05 : mix(-0.95, -0.75, over), much);
	limb.yaw = mix(limb.yaw, inside ? -side * 1.05 : -side * 0.2, much);
	// The standing foot beside the ball, a little behind it.
	stand(b, pose, act, other, -side, much, ball);
	const hard = clamp(k.amp / 0.8, 0, 1);
	pose.lean[1] += side * 0.35 * hard * much * mix(1, -0.7, over);
	pose.chest[0] += mix(0.12, -0.22, over) * hard * much;
	pose.lean[2] += side * 0.16 * hard * much;
	const [free, near] = right ? [pose.armL, pose.armR] : [pose.armR, pose.armL];
	free.out = mix(free.out, 1.05, hard * much);
	free.swing = mix(free.swing, mix(-0.35, 0.65, over), hard * much);
	free.bend = mix(free.bend, 0.45, hard * much);
	near.out = mix(near.out, 0.45, hard * much);
	near.swing = mix(near.swing, mix(0.5, -0.7, over), hard * much);
}

function stand(
	b: Body,
	pose: Pose,
	act: Act,
	limb: Limb,
	side: number,
	much: number,
	at: P3
): void {
	const [bx, bz] = [at[0], at[2]];
	b.tape.where(b.id, act.at, mark);
	b.local(mark.x, 0, mark.z, root);
	const spot: P3 = [mix(root[0], bx, 0.55) + side * 0.17, 0.085, mix(root[2], bz, 0.55) + 0.05];
	lerp(limb.at, spot, much);
	limb.pitch *= 1 - much;
	limb.yaw *= 1 - much;
	const flat = Math.hypot(limb.at[0] - pose.hips[0], limb.at[2] - pose.hips[2]);
	const most = limb.at[1] + 0.05 + Math.sqrt(Math.max(0.655 - Math.min(flat, 0.6) ** 2, 0.1));
	pose.hips[1] = Math.min(pose.hips[1], most);
}

/** Up into the air under the ball and down again, the neck snapping forward at the right moment. */
function head(b: Body, pose: Pose, act: Act, chest: boolean): void {
	const t = b.second - act.at;
	const much = ease(-0.45, -0.12, t) * (1 - ease(0.18, 0.5, t));
	if (much <= 0) return;
	b.local(act.x, act.y, act.z, ball);
	const want = ball[1] - (chest ? 1.28 : 1.72);
	const jump = Math.max(want, 0);
	const air = Math.sqrt(jump / 4.9) + 0.02;
	const rise = jump * Math.max(1 - (t / air) ** 2, 0);
	const stoop = clamp(-want, 0, 0.55) * much;
	const near = Math.min(Math.hypot(ball[0], ball[2] + 0.12), 0.75) * much;
	const way = Math.atan2(ball[0], -(ball[2] + 0.12));
	pose.hips[0] += Math.sin(way) * near * 0.75;
	pose.hips[2] -= Math.cos(way) * near * 0.75;
	pose.hips[1] += rise - stoop * 0.7;
	if (rise > 0.02)
		for (const [limb, side] of [
			[pose.footL, -1],
			[pose.footR, 1]
		] as const) {
			to[0] = pose.hips[0] + side * 0.12;
			to[1] = pose.hips[1] - 0.72 + (side > 0 ? 0.16 : 0.04);
			to[2] = pose.hips[2] + (side > 0 ? 0.3 : 0.12);
			lerp(limb.at, to, ease(0, 0.22, rise));
			limb.pitch = mix(limb.pitch, -0.7, ease(0, 0.22, rise));
		}
	const snap = clamp(t / 0.1, -1, 1);
	pose.chest[0] += (chest ? 0.35 : -0.3 * snap) * much - stoop * 0.6;
	pose.head[0] += (chest ? -0.3 : -0.35 * snap) * much;
	for (const arm of [pose.armL, pose.armR]) {
		arm.out = mix(arm.out, 0.85, much);
		arm.swing = mix(arm.swing, 0.35 - 0.3 * snap, much);
		arm.bend = mix(arm.bend, 1.2, much);
	}
}

/** With the ball in his hands: before the chest, over the head for a throw-in, down to the grass. */
export function holdAt(b: Body, h: Hold, out: P3): P3 {
	const left = h.to - b.second;
	const deep = h.end === 'place' ? 1 - ease(0.05, 0.75, left) : 0;
	out[0] = 0;
	out[1] = mix(1.13 + 0.03 * Math.sin(b.phase * Math.PI * 4) * b.run, 0.14, deep);
	out[2] = mix(-0.36, -0.42, deep);
	if (h.end === 'throwin') {
		// Up and behind the head, then over it.
		const up = ease(1.25, 0.6, left);
		const over = ease(0.3, 0, left);
		out[1] = mix(out[1], mix(1.86, 2.12, over), up);
		out[2] = mix(out[2], mix(0.24, -0.3, over), up);
	} else if (h.end === 'throw') {
		const back = ease(0.7, 0.3, left) * (1 - ease(0.25, 0, left));
		out[0] = 0.25 * back;
		out[1] += 0.55 * back + 0.6 * ease(0.2, 0, left);
		out[2] += 0.5 * back - 0.1 * ease(0.2, 0, left);
	} else if (h.end === 'punt') {
		out[1] = mix(out[1], 0.55, ease(0.32, 0, left));
		out[2] = mix(out[2], -0.55, ease(0.32, 0, left));
	}
	return out;
}
function carry(b: Body, pose: Pose, h: Hold): void {
	const [since, left] = [b.second - h.from, h.to - b.second];
	const { x, z } = b.tape.where(b.id, h.from, mark);
	const flew = Math.hypot(h.start.x - x, h.start.z - z) / b.scale > 0.72 && b.id % 11 === 0;
	// Whoever flew for it lies on the ball first and gets up with it.
	const much = flew ? ease(0.8, 1.6, since) : 1;
	holdAt(b, h, ball);
	if (!flew) lerp(ball, b.local(h.start.x, h.start.y, h.start.z, to), 1 - ease(0, 0.5, since));
	const low = ease(0.85, 0.2, ball[1]) * much;
	pose.hips[1] -= 0.34 * low;
	pose.hips[2] += 0.12 * low;
	pose.chest[0] -= 0.85 * low;
	pose.lean[0] -= 0.4 * low;
	pose.chest[0] += 0.22 * ease(1.5, 1.8, ball[1]) * (1 - ease(0.35, 0.05, left));
	hands(pose, ball, 0.115, much);
}

/** The ball has left the hands: up from the grass again, or the arms come down. */
function after(b: Body, pose: Pose, act: Act): void {
	const t = b.second - act.at;
	if (t < 0) return;
	if (act.what === 'place') {
		const low = 1 - ease(0, 0.75, t);
		pose.hips[1] -= 0.34 * low;
		pose.hips[2] += 0.12 * low;
		pose.chest[0] -= 0.85 * low;
		pose.lean[0] -= 0.4 * low;
		hands(pose, b.local(act.x, act.y, act.z, ball), 0.13, 1 - ease(0, 0.4, t));
	} else if (act.what === 'throwin') hands(pose, [0, 1.95 - t, -0.5], 0.13, 1 - ease(0, 0.55, t));
}

/** The ball between two hands, once a body is posed. */
export function between(
	b: Body,
	rig: Rig,
	h: Hold,
	out: { x: number; y: number; z: number }
): void {
	const [l, r] = [
		rig.point(B.handL, [-0.17, 0.8, -0.05], [0, 0, 0]),
		rig.point(B.handR, [0.17, 0.8, -0.05], [0, 0, 0])
	];
	for (let i = 0; i < 3; i++) to[i] = (l[i]! + r[i]!) / 2;
	b.world(to, ball);
	// Into the hands and out of them without a jump.
	const [since, left] = [b.second - h.from, h.to - b.second];
	const { x, y, z } = h.start;
	lerp(ball, [x, y, z], 1 - ease(0, 0.15, since));
	const end = b.tape.ballAt(h.to, { x: 0, y: 0, z: 0 });
	lerp(ball, [end.x, end.y, end.z], ease(0.14, 0, left));
	Object.assign(out, { x: ball[0], y: Math.max(ball[1], 0.11), z: ball[2] });
}

/** After a goal: arms up and out, a leap now and then. */
function cheer(b: Body, pose: Pose, since: number, star: boolean): void {
	const much = ease(0.4, 1, since) * (1 - ease(12, 15, since));
	const own = Math.sin(b.second * (star ? 3.1 : 4.3) + b.id * 2.1);
	for (const [arm, side] of [
		[pose.armL, 1],
		[pose.armR, -1]
	] as const) {
		arm.held = 0;
		// Always both arms alike: one alone, stretched out, would be another gesture.
		arm.out = mix(arm.out, star ? 1.75 + 0.15 * own : 0.5 + 0.03 * side, much);
		arm.swing = mix(arm.swing, star ? 0.2 : 2.4 + 0.25 * own, much);
		arm.bend = mix(arm.bend, star ? 0.25 : 0.75, much);
	}
	const slow = ease(2.6, 1, b.speed) * much;
	const leap = Math.max(Math.sin(b.second * 5.2 + b.id * 1.3), 0) * 0.32 * slow;
	pose.hips[1] += leap;
	pose.footL.at[1] += leap * 0.95;
	pose.footR.at[1] += leap * 0.95;
	pose.footL.pitch -= leap * 2.2;
	pose.footR.pitch -= leap * 2.2;
}

/** Arms of the three with whistle and flags: pointing, a flag straight up, a card. */
function signal(b: Body, pose: Pose, tape: Tape): void {
	const { told } = tape;
	let [low, high] = [0, told.length];
	while (low < high) {
		const middle = (low + high) >> 1;
		if (told[middle]!.at <= b.second) low = middle + 1;
		else high = middle;
	}
	const last = told[low - 1];
	if (!last) return;
	const since = b.second - last.at;
	const much = ease(0.15, 0.55, since) * (1 - ease(2.2, 3, since));
	if (much <= 0) return;
	const { armR } = pose;
	const lift = (swing: number, out: number) => {
		armR.held = 0;
		armR.swing = mix(armR.swing, swing, much);
		armR.out = mix(armR.out, out, much);
		armR.turn *= 1 - much;
		armR.bend = mix(armR.bend, 0.08, much);
	};
	if (b.id === REFEREE) {
		if (last.kind === 'card') lift(2.9, 0.1);
		else if (/foul|corner|goalkick|offside|goal|half|end/.test(last.kind)) lift(0.45, 1.3);
	} else if (last.kind === 'offside') {
		// Only the one who stands in line with it sees it.
		if (b.at.x * last.x > 0) lift(3, 0.05);
	} else if (Math.sign(b.at.z) === Math.sign(last.z || 1)) {
		if (last.kind === 'throwin') lift(1.9, 0.9);
		else if (last.kind === 'corner') lift(0.7, 0.5);
	}
}

/** A keeper with the ball coming near: low, on his toes, hands open. */
function ready(b: Body, pose: Pose, held: boolean): void {
	const near = ease(34, 20, Math.hypot(eyes.x - b.at.x, eyes.z - b.at.z));
	const much = held ? 0 : near * ease(3.4, 1.2, b.speed);
	pose.hips[1] -= 0.09 * much;
	pose.hips[2] += 0.05 * much;
	pose.lean[0] -= 0.22 * much;
	pose.chest[0] -= 0.16 * much;
	for (const arm of [pose.armL, pose.armR]) {
		arm.out = mix(arm.out, 0.42, much);
		arm.swing = mix(arm.swing, 0.35, much);
		arm.bend = mix(arm.bend, 1.05, much);
	}
}

const eyes = { x: 0, y: 0, z: 0 };
/** Everything a player does at this second, on top of how he goes. */
export function deeds(b: Body, pose: Pose, all: Deeds): void {
	const { second, id } = b;
	if (id >= REFEREE) signal(b, pose, all.tape);
	const joyful = all.joyAt(second);
	if (joyful && id < 11 === joyful.who < 11 && id < 22 && id % 11)
		cheer(b, pose, second - joyful.at, id === joyful.who);
	const held = all.holding(second);
	all.tape.ballAt(second, eyes);
	if (id === 0 || id === 11) ready(b, pose, held?.who === id);
	if (held?.who === id) carry(b, pose, held);
	for (const act of all.around(id, second)) {
		if (act.what === 'header' || act.what === 'chest') head(b, pose, act, act.what === 'chest');
		else if (act.what === 'save' || (act.what === 'catch' && id % 11 === 0)) dive(b, pose, act);
		else if (act.what === 'catch') {
			const much = second < act.at ? ease(-0.45, -0.08, second - act.at) : 0;
			hands(pose, b.local(act.x, act.y, act.z, ball), 0.12, much);
		} else if (act.what === 'pick') {
			const much = ease(-0.6, 0, second - act.at) * (1 - ease(0, 0.6, second - act.at));
			pose.hips[1] -= 0.3 * much;
			pose.chest[0] -= 0.8 * much;
			pose.lean[0] -= 0.35 * much;
			if (second < act.at) hands(pose, b.local(act.x, act.y, act.z, ball), 0.12, much);
		} else if (/place|throw/.test(act.what)) after(b, pose, act);
		else if (act.what === 'slide') slide(b, pose, act);
		else if (KICKS[act.what]) kick(b, pose, act, KICKS[act.what]!);
	}
	const down = all.lately(id, second, 4.2, /^fall$/);
	if (down) fall(b, pose, down);
	look(b, pose, eyes);
}
