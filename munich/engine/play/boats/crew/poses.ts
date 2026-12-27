// What people in boats do with themselves: one rows, one is rowed, two pedal, children sit where
// they can see, one has gone to sleep on the floorboards. All of it a function of time.
import { chance, clamp } from '../../../people/random';
import { CRANK, SEATS, TILLER } from '../model/pedalboat';
import { BENCH, STERN_SEAT } from '../model/fitout';
import { type Arm, HOLD, onOar } from '../ride/strokes';
import type { Grip, Sitting } from './body';

export type Role =
	| 'row'
	| 'stern'
	| 'child'
	| 'bow'
	| 'left'
	| 'right'
	| 'backLeft'
	| 'backRight'
	| 'asleep';
/** What a boat does right now, as far as hands and feet have to do with it. */
export type Doing = {
	arms: [Arm, Arm];
	crank: number;
	/** How the rudder stands, positive to the right. */
	rudder: number;
	/** 0 nobody rows or pedals, 1 they do. */
	effort: number;
	/** The side on which a child sits in the stern: 1 left, -1 right, 0 there is none. */
	child?: number;
};
/** The one who helps at the pier: how far the hand is held out, and metres gone on foot. */
export type Helping = { reach: number; walked: number; walking: number };

/** The hip joint lies so much over the seat, and an ankle over the ground. */
const HIP = 0.105;
const ANKLE = 0.085;
const FLOOR = -0.076;
const [p0, p1] = [
	[0, 0, 0],
	[0, 0, 0]
];

const slow = (time: number, seed: number, salt: number, period: number): number =>
	Math.sin((time / period + chance(seed, salt)) * Math.PI * 2);
const hold = (g: Grip, x: number, y: number, z: number, ux: number, uy = 0, uz = 0) => {
	g.x = x;
	g.y = y;
	g.z = z;
	g.ux = ux;
	g.uy = uy;
	g.uz = uz;
};
const foot = (f: number[], x: number, y: number, z: number) => {
	f[0] = x;
	f[1] = y;
	f[2] = z;
};

/** Where one looks: long to one side, now and then over to the others. */
function gaze(p: Sitting, seed: number, time: number, wide: number): void {
	p.turn = wide * (0.7 * slow(time, seed, 61, 17) + 0.5 * slow(time, seed, 62, 6.3)) * 0.8;
	p.tilt = 0.05 * slow(time, seed, 63, 9) - 0.04;
}

/** Hands on the thighs, close to the knees. `ahead` is the way the body looks: -1 to the stern. */
function restHands(p: Sitting, ahead: number, reach = 0.34): void {
	const s = p.scale;
	for (const i of [0, 1] as const) {
		const side = (i ? 1 : -1) * -ahead;
		hold(p.hands[i], p.x + side * 0.12 * s, p.y + 0.11 * s, p.z + ahead * reach * s, side, 0, 0);
	}
}

function rower(p: Sitting, d: Doing): void {
	const [z, y] = BENCH.rower;
	const sweep = (d.arms[0].sweep + d.arms[1].sweep) / 2;
	p.x = 0;
	p.y = y + HIP * p.scale;
	p.z = z;
	p.face = 0;
	p.lean = 0.1 + 0.44 * sweep;
	p.aside = 0.06 * (d.arms[1].sweep - d.arms[0].sweep);
	p.elbows = 0.55;
	p.knees = 0.35;
	p.toes = 0.45;
	// One rows looking back: the right hand holds the oar on the boat's left.
	for (const i of [0, 1] as const) {
		const side = i ? 0 : 1;
		onOar(d.arms[side], side, -HOLD, p0);
		onOar(d.arms[side], side, -HOLD + 0.2, p1);
		hold(p.hands[i], p0[0]!, p0[1]!, p0[2]!, p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!);
		foot(p.feet[i], (i ? 1 : -1) * 0.13, FLOOR + 0.125, -0.8 * p.scale - 0.1);
	}
}

/** On the wide seat at the stern, looking ahead at whoever rows. */
function guest(p: Sitting, seed: number, time: number, child: boolean, there: number): void {
	const beside = there || (chance(seed, 51) < 0.5 ? 1 : -1);
	p.x = child ? beside * 0.35 : -beside * (there ? 0.17 : 0.1);
	p.y = STERN_SEAT.top + HIP * p.scale;
	p.z = child ? -1.5 : -1.6;
	p.face = Math.PI;
	p.lean = child ? 0.12 : -0.14 + 0.05 * slow(time, seed, 52, 23);
	p.aside = 0.05 * slow(time, seed, 53, 14);
	p.knees = 0.3;
	for (const i of [0, 1] as const)
		foot(p.feet[i], p.x + (i ? -1 : 1) * 0.1, FLOOR + ANKLE, p.z + 0.52 * p.scale);
	restHands(p, 1);
	if (child) return;
	// An arm around the child's shoulders.
	if (there) {
		p.aside = -beside * 0.05;
		hold(p.hands[beside > 0 ? 0 : 1], beside * 0.46, 0.55, -1.63, beside * 0.25, -0.35, 1);
	}
	const habit = chance(seed, 54);
	if (habit > 0.75) return;
	// An arm on the gunwale; or a hand in the water, leaning over; or one that talks.
	const outer = beside > 0 ? 1 : 0;
	const side = outer ? -1 : 1;
	if (habit < 0.3) hold(p.hands[outer], side * 0.6, 0.41, -1.36, side * 0.3, 0, -1);
	else if (habit < 0.5) {
		p.x = side * 0.3;
		p.aside = -side * 0.34;
		hold(p.hands[outer], side * 0.8, 0.06 + 0.015 * slow(time, seed, 55, 3), -1.42, 0, 0, -1);
	} else {
		const tell = clamp(slow(time, seed, 56, 21) * 2, 0, 1);
		const beat = slow(time, seed, 57, 1.7);
		const h = p.hands[outer];
		h.y += tell * (0.3 + 0.05 * beat);
		h.z += tell * 0.02;
		h.x += side * tell * 0.12;
		h.uy = 0.6 * tell;
	}
}

function bow(p: Sitting, seed: number, time: number): void {
	const [z, y] = BENCH.bow;
	p.x = 0;
	p.y = y + HIP * p.scale;
	p.z = z;
	p.face = 0;
	p.lean = 0.1;
	for (const i of [0, 1] as const)
		foot(p.feet[i], (i ? 1 : -1) * 0.11, FLOOR + ANKLE, z - 0.46 * p.scale);
	restHands(p, -1);
	const side = chance(seed, 51) < 0.5 ? 1 : 0;
	hold(p.hands[side], (side ? 1 : -1) * 0.56, 0.47, z - 0.1, 0, 0, 1);
	p.twist = 0.15 * slow(time, seed, 58, 19);
}

/** Beside the housing, feet on the pedals; the one on the right holds the tiller. */
function pedaller(p: Sitting, d: Doing, seed: number, time: number, right: boolean): void {
	const s = right ? -1 : 1;
	const { front } = SEATS;
	p.x = s * front.x;
	p.y = front.y + HIP * p.scale;
	p.z = front.z + 0.06 * (1 - p.scale);
	p.face = Math.PI;
	p.lean = -0.16 + 0.03 * Math.sin(d.crank * 2) * d.effort;
	p.aside = 0.03 * slow(time, seed, 53, 12);
	p.knees = 0.12;
	p.toes = 0.3;
	CRANK.pedals.forEach((x, k) => {
		// The near pedal is up on the left side when the far one is down, and the other way round.
		const up = (k ? -1 : 1) * s;
		const y = CRANK.y + up * Math.cos(d.crank) * CRANK.arm;
		const z = CRANK.z + up * Math.sin(d.crank) * CRANK.arm;
		// Looking ahead, the left foot is the one further from the middle on the left seat.
		const i = (s > 0 ? k === 0 : k === 1) ? 1 : 0;
		foot(p.feet[i], s * x, y + 0.02 + ANKLE, z - 0.09);
	});
	restHands(p, 1, 0.3);
	const inner = right ? 0 : 1;
	if (right) {
		const swing = d.rudder * 0.5;
		hold(
			p.hands[inner],
			-0.24 * Math.sin(swing),
			TILLER.y + 0.175,
			TILLER.z - 0.25 * Math.cos(swing),
			0,
			-0.55,
			0.8
		);
	} else hold(p.hands[inner], 0.115, 0.468, -0.16, 0.15, 0, -1);
	if (chance(seed, 54) < 0.5) hold(p.hands[1 - inner]!, s * 0.72, 0.39, -0.3, 0, 0, -1);
}

/** On the bench behind the ridge, looking back over the wake. */
function back(p: Sitting, seed: number, time: number, right: boolean): void {
	const s = right ? -1 : 1;
	p.x = s * SEATS.back.x;
	p.y = SEATS.back.y + HIP * p.scale;
	p.z = SEATS.back.z;
	p.face = 0;
	p.lean = -0.3;
	p.knees = 0.25;
	p.toes = 0.4;
	for (const i of [0, 1] as const)
		foot(p.feet[i], p.x + (i ? 1 : -1) * 0.09, 0.27 + ANKLE + 0.02, p.z - 0.56 * p.scale);
	restHands(p, -1, 0.3);
	const outer = right ? 0 : 1;
	if (chance(seed, 54) < 0.6) hold(p.hands[outer], s * 0.71, 0.445, p.z - 0.1, 0, 0, 1);
	p.twist = 0.12 * slow(time, seed, 58, 15);
}

/** Flat on the boards, head on a folded jumper at the bow bench, knees over the rower's. */
function sleeper(p: Sitting, time: number): void {
	const breath = Math.sin(time * 1.35);
	p.x = 0.03;
	p.y = FLOOR + 0.12;
	p.z = 0.34;
	p.face = 0;
	p.lean = -1.3;
	p.aside = 0.05;
	p.knees = 0.4;
	p.toes = 0.9;
	foot(p.feet[0], -0.15, 0.2, -0.43);
	foot(p.feet[1], 0.13, 0.23, -0.46);
	hold(p.hands[0], -0.07, p.y + 0.2 + 0.008 * breath, 0.52, -1, 0.1, 0.1);
	hold(p.hands[1], 0.08, p.y + 0.225 + 0.008 * breath, 0.56, 1, 0.1, 0.1);
	p.turn = 0.35;
	p.tilt = 0.25;
}

/** Stands on the planks or walks along them: weight on one leg, a hand on the hip, or held out to who steps in. */
function helper(p: Sitting, seed: number, time: number, h: Helping): void {
	const s = p.scale;
	const { reach, walking } = h;
	const stride = (h.walked / 1.36) * Math.PI * 2;
	p.x = 0.03 * slow(time, seed, 71, 9);
	p.y = 0.945 * s;
	p.z = 0;
	p.face = 0;
	p.lean = 0.03 + 0.28 * reach;
	p.aside = 0.03 * slow(time, seed, 72, 9);
	p.toes = 0;
	p.knees = 0.12;
	for (const i of [0, 1] as const) {
		const a = stride + i * Math.PI;
		const [side, still] = [i ? 0.12 : -0.12, i ? -0.05 : 0.02];
		const up = ANKLE + 0.09 * walking * Math.max(Math.cos(a), 0);
		foot(p.feet[i], side * s, up * s, still - 0.3 * walking * Math.sin(a));
	}
	const arm = 0.16 * walking * Math.sin(stride);
	hold(
		p.hands[0],
		-0.24 * s,
		(0.98 - 0.16 * walking) * s,
		-0.02 + arm,
		-0.4 * (1 - walking),
		0.2,
		1
	);
	const [x, y, z] = [0.24 * s, 0.82 * s, -0.05 - arm];
	hold(p.hands[1], x + 0.02 * reach, y + 0.1 * reach, z - 0.52 * reach, 0.15 + reach, 0, 1 - reach);
	gaze(p, seed, time, 0.7 * (1 - reach));
}

export function stand(p: Sitting, h: Helping, seed: number, time: number): void {
	p.twist = 0;
	p.elbows = 0.45;
	helper(p, seed, time, h);
}

/** Puts a body into its role. */
export function pose(p: Sitting, role: Role, d: Doing, seed: number, time: number): void {
	p.aside = p.twist = p.toes = 0;
	p.elbows = 0.45;
	gaze(p, seed, time, role === 'child' || role.startsWith('back') ? 1 : 0.55);
	if (role === 'row') rower(p, d);
	else if (role === 'stern' || role === 'child')
		guest(p, seed, time, role === 'child', d.child ?? 0);
	else if (role === 'bow') bow(p, seed, time);
	else if (role === 'left' || role === 'right') pedaller(p, d, seed, time, role === 'right');
	else if (role === 'asleep') sleeper(p, time);
	else back(p, seed, time, role === 'backRight');
}
