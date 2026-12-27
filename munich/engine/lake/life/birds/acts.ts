// What a bird does with itself besides going from one place to another. Each act fills a pose from
// how long it has been at it, so a film may jump into the middle of a nap. An act on the ground
// starts from standing or walking, one on the water from swimming; the flock blends the changes.
import type { Kind } from './kinds';
import { graze, stand, swim, walk } from './poses';
import { P, PARTS, type Pose } from './skeleton';

export const ACTS = [
	'go',
	'alert',
	'graze',
	'preen',
	'rest',
	'sleep',
	'flap',
	'hiss',
	'dip',
	'upend',
	'dive',
	'rush',
	'peck',
	'run',
	'fly',
	'land'
] as const;
export type Act = (typeof ACTS)[number];
export const actNumber = (a: Act) => ACTS.indexOf(a);

/** Everything an act may look at. One object, written anew for every bird. */
export type Moment = {
	/** Metres gone, which moves the feet, and how fast right now. */
	gone: number;
	speed: number;
	/** In the air: metres a second it climbs, radians a second it turns. */
	rise: number;
	swing: number;
	/** 0 on the ground, 1 afloat. */
	afloat: number;
	/** Seconds since the act began, how long it lasts, and the bird's own number, 0 to 1. */
	since: number;
	lasts: number;
	own: number;
	time: number;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const pulse = (from: number, to: number, soft: number, v: number) =>
	smooth(from, from + soft, v) * smooth(to, to - soft, v);

/** Feet or paddles, from where the bird is and how fast it goes. */
export function going(p: Pose, spare: Pose, kind: Kind, m: Moment): void {
	const { gait } = kind;
	if (m.afloat >= 0.5) {
		swim(p, kind, m.gone / (gait.stride * 0.8) + m.time * 0.12 + m.own * 9, m.speed);
		return;
	}
	walk(p, kind, m.gone / gait.stride, gait.stride);
	const moving = smooth(0.015, 0.09, m.speed);
	if (moving >= 1) return;
	stand(spare, kind, 1);
	// Breathing, and a slow look round.
	spare[P.lift]! += 0.004 * gait.stand * Math.sin(m.time * 1.7 + m.own * 40);
	for (let i = 0; i < p.length; i++) p[i] = mix(spare[i]!, p[i]!, moving);
}

/** The head turns in small quick moves with rests between them, as a bird's does. */
export function glance(time: number, own: number, wide: number): number {
	const t = time * 0.45 + own * 57;
	const i = Math.floor(t);
	const at = (n: number) => Math.sin(n * 12.9898 + own * 78.233) * 0.5 + Math.sin(n * 4.137) * 0.5;
	return wide * mix(at(i), at(i + 1), smooth(0, 0.16, t - i));
}

type Doing = (p: Pose, kind: Kind, m: Moment) => void;

const DOING: Record<Act, Doing> = {
	go(p, _kind, m) {
		const calm = 1 - smooth(0.1, 0.5, m.speed) * 0.7;
		p[P.look]! += glance(m.time, m.own, 0.5) * calm;
		p[P.nod]! += 0.05 * glance(m.time * 0.7, m.own + 3, 1);
	},
	alert(p, kind, m) {
		p[P.ahead] = kind.gait.alert[0];
		p[P.up] = kind.gait.alert[1];
		p[P.root] = 1.3;
		p[P.nape] = 1.25;
		p[P.nod] = 0.02;
		if (m.afloat < 0.5) p[P.pitch]! += 0.1;
		p[P.look] = glance(m.time * 1.2, m.own, 0.9);
		p[P.puff] = 0.97;
	},
	graze(p, kind, m) {
		// A few quick tugs, a short pause, a reach to the other side.
		const round = m.time * 0.62 + m.own * 31;
		const f = round - Math.floor(round);
		const tug = f < 0.72 ? 0.5 + 0.5 * Math.sin(f * 40) : 0;
		const side = glance(round * 1.4, m.own, 0.34);
		graze(p, kind, tug * 0.9, side, m.afloat > 0.5);
	},
	preen(p, kind, m) {
		const { long } = kind.shape.neck;
		const place = Math.floor((m.own * 977 + Math.floor(m.time / 6.5)) % 3);
		const side = Math.floor(m.own * 311) % 2 ? 1 : -1;
		const nibble = Math.sin(m.time * 26) * 0.5 + Math.sin(m.time * 17.3) * 0.5;
		const slide = 0.5 + 0.5 * Math.sin(m.time * 1.5 + m.own * 9);
		const wide = kind.shape.trunk[4]![2] / long;
		// Under the wing, on the back, or at the breast.
		const look = place === 0 ? 2.45 : place === 1 ? 2.8 : 0.35;
		p[P.ahead] = place === 2 ? 0.3 : place === 0 ? -0.12 - 0.35 * slide : -0.3 - 0.35 * slide;
		p[P.up] = place === 2 ? 0.1 - 0.12 * slide : place === 0 ? 0.1 : 0.42;
		p[P.side] = side * (place === 2 ? 0.05 : place === 0 ? wide * 0.9 : wide * 0.4);
		p[P.root] = place === 2 ? 1.2 : 1.05;
		p[P.rootSide] = side * 0.35;
		p[P.nape] = -0.5;
		p[P.napeSide] = side * look * 0.8;
		p[P.look] = side * look;
		p[P.nod] = -0.85 + 0.09 * nibble;
		p[P.tilt] = side * 0.35;
		p[P.gape] = 0.08 + 0.07 * nibble;
		p[P.puff] = 1.05;
		p[P.tailSide]! += side * 0.12;
		// Now and then it shakes its tail out.
		const wag = pulse(0.86, 1, 0.03, (m.time / 6.5) % 1);
		p[P.tailSide]! += wag * 0.45 * Math.sin(m.time * 44);
	},
	rest(p, kind, m) {
		sit(p, kind, m);
		p[P.ahead] = 0.1;
		p[P.up] = 0.52;
		p[P.root] = 0.8;
		p[P.nape] = 0.9;
		p[P.look] = glance(m.time * 0.5, m.own, 0.6);
		p[P.nod] = -0.12;
	},
	sleep(p, kind, m) {
		sit(p, kind, m);
		const side = Math.floor(m.own * 211) % 2 ? 1 : -1;
		// The bill goes in between the feathers of the back.
		p[P.ahead] = -0.16;
		p[P.up] = 0.3;
		p[P.side] = side * 0.12;
		p[P.root] = 1.2;
		p[P.rootSide] = side * 0.2;
		p[P.nape] = -0.35;
		p[P.napeSide] = side * 2.5;
		p[P.look] = side * 2.75;
		p[P.nod] = -0.42;
		p[P.puff] = 1.07;
		p[P.lid] = 1;
		p[P.lift]! += 0.006 * kind.gait.stand * Math.sin(m.time * 1.05 + m.own * 17);
	},
	flap(p, kind, m) {
		// Rises, beats the air a few times on the spot, folds up, shakes.
		const t = m.since;
		const up = pulse(0, Math.max(m.lasts - 0.4, 1.4), 0.45, t);
		const beat = Math.min(kind.gait.beat, 6) * Math.PI * 2 * t;
		p[P.pitch]! += 0.75 * up * (m.afloat > 0.5 ? 1 : 0.55);
		p[P.lift]! += up * kind.shape.trunk[4]![4] * (m.afloat > 0.5 ? 0.9 : 0.15);
		p[P.open] = up;
		p[P.raise] = up * (0.25 + 0.85 * Math.sin(beat));
		p[P.droop] = up * (0.12 + 0.42 * Math.cos(beat));
		p[P.sweep] = up * (0.12 + 0.2 * Math.max(Math.sin(beat), 0));
		p[P.fan] = up;
		p[P.ahead] = mix(p[P.ahead]!, 0.3, up);
		p[P.up] = mix(p[P.up]!, 0.86, up);
		p[P.tailSide]! += pulse(m.lasts - 0.8, m.lasts + 0.1, 0.1, t) * 0.4 * Math.sin(t * 42);
	},
	hiss(p, kind, m) {
		// Offended: neck low and long, bill open, wings a little off the body.
		const { long } = kind.shape.neck;
		p[P.ahead] = 0.86 + 0.05 * Math.sin(m.time * 3.1);
		p[P.up] = (-0.35 * kind.gait.stand) / long + 0.06 * Math.sin(m.time * 2.3);
		p[P.root] = -0.25;
		p[P.nape] = 0.1;
		p[P.nod] = 0.08;
		p[P.gape] = 0.32;
		p[P.puff] = 1.08;
		p[P.tailUp] = 0.2;
	},
	dip(p, kind, m) {
		// Head and neck under water, body level; comes up and swallows.
		const t = m.since % 3.4;
		const under = pulse(0.15, 2.3, 0.35, t);
		const { long } = kind.shape.neck;
		p[P.ahead] = mix(p[P.ahead]!, 0.62, under) + 1.3 * under * (1 - under);
		p[P.up] = mix(p[P.up]!, (-kind.gait.float - 0.05) / long, under);
		p[P.root] = mix(p[P.root]!, -0.3, under);
		p[P.nape] = mix(p[P.nape]!, -1.25, under);
		p[P.nod] = mix(p[P.nod]! + 0.35 * pulse(2.45, 3.2, 0.2, t), -1.1, under);
		p[P.pitch]! -= 0.1 * under;
	},
	upend(p, kind, m) {
		// Tail straight up, only the rear out of the water, feet treading to stay down.
		const t = m.since % 6.2;
		const over = pulse(0.1, 4.9, 0.55, t);
		p[P.pitch] = mix(p[P.pitch]!, -1.38 + 0.05 * Math.sin(m.time * 5), over);
		p[P.lift] = mix(p[P.lift]!, -kind.shape.trunk[4]![4] * 0.1, over);
		p[P.ahead] = mix(p[P.ahead]!, 0.12, over) + 3 * over * (1 - over);
		p[P.up] = mix(p[P.up]!, -0.97, over);
		p[P.root] = mix(p[P.root]!, -1.45, over);
		p[P.nape] = mix(p[P.nape]!, -1.4, over);
		p[P.nod] = mix(p[P.nod]!, -1.2, over);
		p[P.roll] = over * 0.08 * Math.sin(m.time * 3.3);
		p[P.tailSide] = over * 0.2 * Math.sin(m.time * 7);
		p[P.tailUp] = over * 0.1;
	},
	dive(p, kind, m) {
		// A small leap, head first, and gone; it pops up again like a cork.
		const t = m.since;
		const leap = pulse(0, 0.42, 0.18, t);
		const down = smooth(0.25, 0.7, t) * smooth(m.lasts - 0.1, m.lasts - 0.45, t);
		p[P.pitch]! += 0.12 * leap - 1.25 * down * smooth(0.95, 0.3, t);
		p[P.lift]! += 0.03 * leap - down * kind.shape.neck.long * 3.4;
		p[P.ahead] = mix(p[P.ahead]!, 0.72, Math.max(leap, down));
		p[P.up] = mix(p[P.up]!, -0.3, Math.max(leap, down));
		p[P.root] = mix(p[P.root]!, -0.35, down);
		p[P.nape] = mix(p[P.nape]!, -0.5, down);
		p[P.nod] = mix(p[P.nod]!, -0.7, down);
	},
	rush(p, _kind, m) {
		// After a rival: flat on the water, neck out, bill open.
		p[P.ahead] = 0.92;
		p[P.up] = 0.2;
		p[P.root] = 0.05;
		p[P.nape] = 0.12;
		p[P.nod] = 0;
		p[P.gape] = 0.2 + 0.1 * Math.sin(m.time * 11);
		p[P.pitch]! += 0.1;
		p[P.puff] = 1.05;
	},
	peck(p, kind, m) {
		// Quick picks at crumbs, then up again to look who is coming.
		const f = (m.time * 0.9 + m.own * 13) % 1;
		const down = f < 0.62 ? 0.55 + 0.45 * Math.abs(Math.sin(f * 15)) : 0;
		for (let i = P.ahead; i <= P.nod; i++) kept[i] = p[i]!;
		graze(p, kind, 0, 0.1, m.afloat > 0.5);
		for (let i = P.ahead; i <= P.nod; i++) p[i] = mix(kept[i]!, p[i]!, down);
		p[P.ahead]! += 1.2 * down * (1 - down);
	},
	run(p, kind, m) {
		// Over the water on its toes, wings beating as hard as they can.
		const up = smooth(0, 0.7, m.since);
		air(p, kind, m, 1.15 * up, 1);
		p[P.pitch] = 0.42 * up;
		p[P.lift] = mix(kind.gait.float, kind.gait.stand * 0.8, up);
		const f = m.time * 5.5 * Math.PI * 2;
		for (let foot = P.footR; foot <= P.footL; foot += P.footL - P.footR) {
			const s = foot === P.footR ? 0 : Math.PI;
			p[foot] = kind.gait.apart * (s ? -1 : 1);
			p[foot + 1] = -kind.shape.leg.shank * (0.3 - 0.9 * Math.sin(f + s));
			p[foot + 2] = -0.02 + kind.shape.leg.shank * 0.45 * Math.max(Math.cos(f + s), 0);
			p[foot + 3] = -0.5;
			p[foot + 4] = 1;
		}
	},
	fly(p, kind, m) {
		// Beats while it climbs, glides on arched wings now and then on the way down.
		const glide = smooth(-0.8, -2.2, m.rise);
		air(p, kind, m, 1 - 0.85 * glide, 1);
		p[P.pitch] = 0.06 + Math.atan2(m.rise, Math.max(m.speed, 3)) * 0.7;
		p[P.droop]! -= 0.12 * glide;
		tuck(p, kind, 1);
	},
	land(p, kind, m) {
		// Feet out ahead, body up, wings arched against the air; then it skis and folds them.
		const down = smooth(0.2, 1.4, m.since);
		const wet = m.rise > -0.25 && m.since > 1 ? 1 : 0;
		const fold = smooth(2.6, 1.2, m.speed);
		air(p, kind, m, 0.3 + 0.55 * down * (1 - fold), 1 - fold);
		p[P.pitch] = 0.1 + 0.5 * down * (1 - 0.8 * fold);
		p[P.fan] = 1 - fold;
		p[P.tailUp] = -0.5 * down * (1 - fold);
		p[P.ahead] = mix(0.8, 0.4, down);
		p[P.up] = mix(0.05, 0.7, down);
		p[P.nod] = -0.2 * down;
		if (wet) p[P.lift] = mix(kind.gait.stand * 0.6, kind.gait.float, fold);
		tuck(p, kind, 1 - down);
		if (down < 0.5) return;
		const { shank, thigh } = kind.shape.leg;
		for (let foot = P.footR; foot <= P.footL; foot += P.footL - P.footR) {
			p[foot + 1] = mix(shank + thigh * 0.4, -0.02, fold);
			p[foot + 2] = p[P.lift]! - mix(thigh * 0.9, kind.gait.float + shank, fold);
			p[foot + 3] = mix(0.7, -0.6, fold);
			p[foot + 4] = 1;
		}
	}
};

/** Wings at work: how hard they beat and how far they are spread, neck stretched out, a bank. */
function air(p: Pose, kind: Kind, m: Moment, hard: number, open: number): void {
	const beat = (m.time * kind.gait.beat + m.own * 7) * Math.PI * 2;
	const s = Math.sin(beat);
	p[P.lift] = 0;
	p[P.open] = open;
	p[P.raise] = open * (0.1 + 0.62 * hard * s);
	// The hand follows the arm: it bends down on the way up and stretches on the way down.
	p[P.droop] = open * (0.14 + 0.5 * hard * Math.sin(beat + 1.35));
	p[P.sweep] = open * (0.08 + 0.22 * hard * Math.max(Math.cos(beat), 0));
	p[P.twist] = open * 0.22 * hard * Math.cos(beat);
	p[P.lift]! -= open * hard * s * kind.shape.trunk[4]![3] * 0.35;
	p[P.roll] = Math.max(Math.min(Math.atan2(m.swing * m.speed, 9.81), 0.9), -0.9) * open;
	p[P.ahead] = 0.97;
	p[P.up] = 0.03;
	p[P.root] = 0.06;
	p[P.nape] = 0;
	p[P.nod] = -0.02;
	p[P.look] = 0;
	p[P.puff] = 0.96;
	p[P.tailUp] = 0;
	p[P.fan] = 0.25;
}

/** Feet back under the tail, soles up. */
function tuck(p: Pose, kind: Kind, much: number): void {
	const { shank, thigh, hip } = kind.shape.leg;
	for (let f = P.footR; f <= P.footL; f += P.footL - P.footR) {
		const at = f === P.footR ? 1 : -1;
		p[f] = hip[0] * at;
		p[f + 1] = mix(p[f + 1]!, -(shank + thigh) * 0.85, much);
		p[f + 2] = mix(p[f + 2]!, p[P.lift]! + hip[1] - 0.02, much);
		p[f + 3] = mix(p[f + 3]!, -1.4, much);
		p[f + 4] = 0.15;
	}
}

const kept = new Float32Array(PARTS);

/** On its belly on the ground; on the water it already lies. */
function sit(p: Pose, kind: Kind, m: Moment): void {
	if (m.afloat > 0.5) return;
	const { sit: low, apart } = kind.gait;
	p[P.lift] = low;
	p[P.pitch] = 0.02;
	for (let f = P.footR; f <= P.footL; f += P.footL - P.footR) {
		p[f] = f === P.footR ? apart : -apart;
		p[f + 1] = kind.shape.leg.toe * 0.5;
		p[f + 2] = 0.004;
	}
}

/** The whole bird at a moment: its feet first, then what it is about. */
export function act(p: Pose, spare: Pose, kind: Kind, doing: number, m: Moment): void {
	going(p, spare, kind, m);
	DOING[ACTS[doing]!](p, kind, m);
	// A blink every few seconds; asleep it opens one eye now and then, as geese do.
	const blink = (m.time * 0.23 + m.own * 43) % 1;
	if (p[P.lid]) p[P.lid] = 1 - 0.8 * pulse(0.7, 0.9, 0.02, blink);
	else p[P.lid] = pulse(0.4, 0.45, 0.018, blink);
}
