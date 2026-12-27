// How a bird holds itself, from its kind's measures and a phase: standing, walking, grazing,
// swimming, sleeping, preening. Every function fills a pose it is given; the ways of the flock
// blend between them. Angles are radians, heads are placed in lengths of the neck from its root.
import type { Kind } from './kinds';
import { P, type Pose } from './skeleton';

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const frac = (v: number) => v - Math.floor(v);

/** The neck's two ends for a head that looks level: up out of the breast, over into the skull. */
function carry(p: Pose, ahead: number, up: number): void {
	p[P.ahead] = ahead;
	p[P.up] = up;
	p[P.side] = 0;
	const high = smooth(0.2, 0.95, up);
	p[P.root] = mix(0.55, 1.25, high);
	p[P.nape] = mix(0.5, 1.1, high);
	p[P.rootSide] = p[P.napeSide] = 0;
	p[P.nod] = -0.06;
	p[P.look] = p[P.tilt] = p[P.gape] = 0;
}

function plant(p: Pose, kind: Kind): void {
	const { apart } = kind.gait;
	for (const [f, s] of FEET) {
		p[f] = apart * s;
		p[f + 1] = 0.012;
		p[f + 2] = kind.shape.leg.thick * 0.6;
		p[f + 3] = 0;
		p[f + 4] = 1;
	}
}
const FEET = [
	[P.footR, 1],
	[P.footL, -1]
] as const;

export function clear(p: Pose): void {
	p.fill(0);
	p[P.puff] = 1;
}

/** At ease on both feet. `calm` 1 is at ease, 0 is stretched up and staring. */
export function stand(p: Pose, kind: Kind, calm = 1): void {
	const { gait } = kind;
	clear(p);
	p[P.lift] = gait.stand;
	p[P.pitch] = mix(gait.pitch * 2.2, gait.pitch, calm);
	carry(p, mix(gait.alert[0], gait.ease[0], calm), mix(gait.alert[1], gait.ease[1], calm));
	p[P.tailUp] = -0.05;
	plant(p, kind);
}

/** One foot's way through a stride: on the ground it goes back as fast as the bird goes on. */
function step(p: Pose, f: number, phase: number, kind: Kind, reach: number): void {
	const { shape } = kind;
	const DOWN = 0.62;
	const t = frac(phase);
	const base = shape.leg.thick * 0.6;
	if (t < DOWN) {
		p[f + 1] = 0.012 + reach * (0.5 - t / DOWN);
		p[f + 2] = base;
		// At the end the heel comes up and the toes push.
		p[f + 3] = -0.5 * smooth(0.45, DOWN, t);
		p[f + 4] = 1;
		return;
	}
	const u = (t - DOWN) / (1 - DOWN);
	p[f + 1] = 0.012 + reach * (-0.5 + smooth(0, 1, u));
	p[f + 2] = base + shape.leg.toe * 0.42 * Math.sin(Math.PI * u ** 0.8);
	p[f + 3] = mix(-1.1, 0.22, smooth(0.1, 0.8, u));
	p[f + 4] = 1 - 0.62 * Math.sin(Math.PI * u);
}

/** `phase` counts strides, `reach` is how far a foot goes on the ground (a stride's share). */
export function walk(p: Pose, kind: Kind, phase: number, stride: number): void {
	const { gait } = kind;
	stand(p, kind);
	if (gait.hop) {
		hop(p, kind, frac(phase), stride);
		return;
	}
	step(p, P.footR, phase, kind, stride * 0.62);
	step(p, P.footL, phase + 0.5, kind, stride * 0.62);
	const a = phase * TAU;
	// The trunk rolls over whichever foot carries it: a waddle.
	const carried = Math.sin(a - 0.35);
	p[P.roll] = gait.waddle * carried;
	p[P.right] = gait.apart * 0.42 * carried;
	p[P.yaw] = -gait.waddle * 0.8 * Math.cos(a - 0.35);
	p[P.lift]! -= gait.stand * 0.02 * (1 - Math.cos(2 * a + 0.4));
	p[P.tailSide] = -gait.waddle * 1.4 * carried;
	// The head keeps still in the air while the body goes on under it, then darts after.
	const beat = frac(phase * 2);
	const dart = smooth(0.0, 0.35, beat) - beat;
	p[P.ahead]! += (gait.bob * dart * 2.2) / kind.shape.neck.long;
	p[P.side] = -p[P.right]! / kind.shape.neck.long;
	p[P.look] = -p[P.yaw]! * 0.2;
}

/** A small bird's way: a crouch, a spring with both feet, a landing, a rest. */
function hop(p: Pose, kind: Kind, t: number, stride: number): void {
	const { gait, shape } = kind;
	const AIR = 0.45;
	const u = Math.min(t / AIR, 1);
	const up = gait.hop! * 4 * u * (1 - u);
	const crouch = smooth(AIR + 0.12, AIR, t) + smooth(0.88, 1, t);
	// The way runs evenly; the bird does not: it stays behind on the ground and flies ahead.
	const on = stride * (smooth(0, 1, u) - t);
	p[P.push] = on;
	p[P.lift]! += up - gait.stand * 0.16 * crouch * (t < AIR ? 0 : 1);
	p[P.pitch]! += 0.16 * Math.cos(Math.PI * u) * (t < AIR ? 1 : 0);
	for (const [f] of FEET) {
		p[f + 1] = 0.004 + (t < AIR ? stride * 0.12 * Math.sin(Math.PI * 2 * u) : 0);
		p[f + 2] = shape.leg.thick * 0.6 + up * 0.92;
		p[f + 3] = -0.7 * Math.sin(Math.PI * u) * (t < AIR ? 1 : 0);
	}
}

/**
 * Bill to the ground, or to the water if it is afloat: there the body stays as it lies.
 * `tug` 0..1 is a pull at the grass, `aside` where it reaches.
 */
export function graze(p: Pose, kind: Kind, tug: number, aside: number, afloat = false): void {
	const { gait, shape } = kind;
	const high = afloat ? gait.float : gait.stand * 0.97;
	p[P.lift] = high;
	if (!afloat) p[P.pitch] = gait.pitch - 0.24;
	const { long } = shape.neck;
	const root = shape.trunk[shape.trunk.length - 1]!;
	const bill = shape.bill.upper[shape.bill.upper.length - 1]![0];
	// How far the skull is over the ground so that the bill's tip just meets it.
	const down = 1.02;
	const over = high + root[1] * 0.8 - (afloat ? 0 : root[0] * Math.sin(0.1));
	const skull = bill * Math.sin(down) * 0.93 + 0.012 + 0.012 * tug;
	p[P.up] = (skull - over) / long;
	p[P.ahead] = 0.52 - 0.05 * tug;
	p[P.side] = aside;
	p[P.root] = -0.35;
	p[P.nape] = -1.15;
	p[P.rootSide] = aside * 0.7;
	p[P.napeSide] = aside * 0.5;
	p[P.nod] = -down + 0.12 * tug;
	p[P.look] = aside * 0.9;
	p[P.tilt] = 0.25 * tug * Math.sign(aside || 1);
	p[P.gape] = 0.12 * (1 - tug);
	if (!afloat) p[P.tailUp] = 0.1;
}

/** On the water: low at the breast, tail a little up; `stroke` counts strokes of the feet. */
export function swim(p: Pose, kind: Kind, stroke: number, speed: number): void {
	const { gait, shape } = kind;
	clear(p);
	const a = stroke * TAU;
	p[P.lift] = gait.float;
	p[P.pitch] = 0.03 + 0.012 * Math.sin(2 * a);
	p[P.roll] = 0.015 * Math.sin(a);
	p[P.yaw] = 0.03 * Math.sin(a) * Math.min(speed * 3, 1);
	carry(p, gait.swimming[0], gait.swimming[1]);
	const beat = frac(stroke * 2);
	p[P.ahead]! +=
		(gait.bob * 1.2 * (smooth(0, 0.4, beat) - beat) * Math.min(speed * 4, 1)) / shape.neck.long;
	p[P.tailUp] = 0.16;
	for (const [f, s] of FEET) {
		const push = Math.sin(a + (s > 0 ? 0 : Math.PI));
		p[f] = gait.apart * s;
		p[f + 1] = -0.03 + 0.05 * push * Math.min(speed * 4, 1);
		p[f + 2] = -shape.leg.shank * 1.1;
		p[f + 3] = -0.7 - 0.4 * push;
		p[f + 4] = push > 0 ? 0.5 : 1;
	}
}
