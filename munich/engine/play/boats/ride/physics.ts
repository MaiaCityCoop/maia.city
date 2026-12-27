// A boat on the lake, honest and simple: what pushes it (blades, a wheel, wind, the bank), what the
// water takes away again, and how it rocks. Masses, drag and strength are chosen from boats of this
// size and tried until pace, glide and turns came out as they do: about 1.2 m/s with two oars,
// 0.9 m/s with pedals. Everything depends on the wish and the step alone.
import { ripple } from '../../../lake/shore/ripple';
import { clamp, share, type Wish } from '../../../move/wish';
import type { Float } from '../lake/float';
import type { Kind } from '../lake/boats';
import { PRESS } from '../model/oar';
import { newOar, type Oar, stroke } from './oars';

export type Craft = Float & {
	kind: Kind;
	/** Metres a second ahead and to the right of the hull, and radians a second clockwise. */
	v: number;
	side: number;
	turn: number;
	lift: number;
	rollRate: number;
	pitchRate: number;
	/** The oar on the boat's left and the one on its right. */
	oars: [Oar, Oar];
	/** Pedals: how far they turned, how fast; and the rudder, positive to the right. */
	crank: number;
	cadence: number;
	rudder: number;
	/** How hard the last step's bump was, metres a second. */
	bump: number;
};

/** What stands in the way of a round piece of hull: how far off it is, and the way free from it. */
export type Way = { gap: number; nx: number; nz: number };
export type Around = (x: number, z: number, round: number, visit: (way: Way) => void) => void;
export const openWater: Around = () => {};

type Hull = {
	mass: number;
	inertia: number;
	/** Drag ahead: with the speed and with its square; to the side; and against turning. */
	ahead: readonly [number, number];
	aside: readonly [number, number];
	spin: readonly [number, number];
	/** Torque that turns the bow into the way it slides. */
	keel: number;
	/** Square metres the wind finds from ahead and from the side. */
	wind: readonly [number, number];
	/** Seconds of one rocking, and how fast it dies. */
	roll: readonly [number, number];
	pitch: readonly [number, number];
	/** Round pieces along the hull that touch things: place, radius. */
	touch: readonly (readonly [number, number])[];
};
/** What a hull is to water and wind; another boat is another row of these numbers. */
export const HULLS: Record<Kind, Hull> = {
	row: {
		...{ mass: 330, inertia: 520, ahead: [13, 17], aside: [70, 420], spin: [130, 420], keel: 70 },
		...{ wind: [0.8, 1.7], roll: [1.45, 0.1], pitch: [1.15, 0.24] },
		touch: [
			[-1.75, 0.46],
			[-0.95, 0.66],
			[0, 0.7],
			[0.95, 0.56],
			[1.75, 0.34],
			[2.2, 0.12]
		]
	},
	pedal: {
		...{ mass: 420, inertia: 560, ahead: [14, 58], aside: [90, 380], spin: [160, 520], keel: 40 },
		...{ wind: [1.3, 1.9], roll: [1.2, 0.16], pitch: [1.1, 0.26] },
		touch: [
			[-1.15, 0.72],
			[-0.4, 0.8],
			[0.4, 0.8],
			[1.15, 0.72]
		]
	}
};

export function launch(kind: Kind, x: number, z: number, yaw: number): Craft {
	return {
		...{ kind, x, z, yaw, y: 0, pitch: 0, roll: 0, v: 0, side: 0, turn: 0, lift: 0 },
		...{ rollRate: 0, pitchRate: 0, oars: [newOar(), newOar()] as [Oar, Oar] },
		...{ crank: 0, cadence: 0, rudder: 0, bump: 0 }
	};
}

const STEP = 1 / 120;
const push = { ahead: 0, side: 0, turn: 0, roll: 0, pitch: 0 };

/** One step of the ride. `wind` in metres a second over the water, x east and z south. */
export function step(
	c: Craft,
	wish: Wish,
	dt: number,
	time: number,
	around: Around,
	wind: { x: number; z: number }
): void {
	const n = Math.max(Math.ceil(dt / STEP - 1e-6), 1);
	c.bump = 0;
	for (let i = 0; i < n; i++) small(c, wish, dt / n, time - dt + (dt * (i + 1)) / n, around, wind);
}

function small(
	c: Craft,
	wish: Wish,
	dt: number,
	time: number,
	around: Around,
	wind: { x: number; z: number }
): void {
	const hull = HULLS[c.kind];
	push.ahead = push.side = push.turn = push.roll = push.pitch = 0;
	if (c.kind === 'row') row(c, wish, dt);
	else pedal(c, wish, dt);
	blow(c, hull, wind);
	resist(c, hull);
	touch(c, hull, around);
	const way = c.turn;
	c.v += (push.ahead / hull.mass + way * c.side) * dt;
	c.side += (push.side / hull.mass - way * c.v) * dt;
	c.turn += (push.turn / hull.inertia) * dt;
	c.yaw += c.turn * dt;
	const [sin, cos] = [Math.sin(c.yaw), Math.cos(c.yaw)];
	c.x += (sin * c.v + cos * c.side) * dt;
	c.z += (-cos * c.v + sin * c.side) * dt;
	rock(c, hull, time, dt);
}

/** The rower looks back: the right hand holds the oar on the boat's left, which turns it right. */
function row(c: Craft, wish: Wish, dt: number): void {
	// To the side alone means one oar alone; turning on the spot takes one that pulls and one that
	// pushes.
	const { ahead: a, side: s, spin } = wish;
	const eased = a > 0 ? Math.max(a - Math.abs(s), 0) : a;
	const own = clamp((s < 0 ? eased : a + s) + spin, -1, 1);
	const other = clamp((s > 0 ? eased : a - s) - spin, -1, 1);
	const reach = (o: Oar) => 0.72 + Math.cos(o.sweep) * PRESS;
	c.oars.forEach((o, i) => {
		const side = i ? -1 : 1;
		const past = c.v + side * c.turn * reach(o);
		stroke(o, c.oars[1 - i]!, i ? other : own, wish.hold, past, dt);
		push.ahead += o.force;
		push.turn += side * o.force * reach(o);
		// The blade lifts its side a little as it bites, and the back swings against the boat.
		push.roll -= side * o.force * 0.12;
		push.pitch += o.force * 0.35;
	});
}

function pedal(c: Craft, wish: Wish, dt: number): void {
	const goal = wish.hold
		? 0
		: clamp(wish.ahead, -1, 1) * (4.6 + 1.6 * wish.fast) * (wish.ahead < 0 ? 0.7 : 1);
	c.cadence += (goal - c.cadence) * share(dt, wish.hold ? 0.25 : 0.7);
	c.crank = (c.crank + c.cadence * dt) % (Math.PI * 2);
	c.rudder += (clamp(wish.side, -1, 1) * 0.7 - c.rudder) * share(dt, 0.22);
	// A wheel of 0.36 m; its paddles come one after the other, which one feels.
	const slip = c.cadence * 0.36 - c.v;
	const beat = 1 + 0.16 * Math.sin(c.crank * 6);
	push.ahead += 62 * slip * Math.abs(slip) * beat;
	push.pitch += 3 * Math.sin(c.crank * 2) * Math.min(Math.abs(c.cadence) / 4, 1);
	push.roll += 5 * Math.sin(c.crank) * Math.min(Math.abs(c.cadence) / 4, 1);
	// The rudder hangs in what the wheel throws back.
	const wash = c.v * Math.abs(c.v) + 0.4 * Math.max(slip, 0) * c.cadence * 0.36;
	push.turn += 165 * c.rudder * wash;
	push.ahead -= 20 * Math.abs(c.rudder) * c.v * Math.abs(c.v);
}

/** Wind on hull and people. A boat left alone turns slowly across it and drifts. */
function blow(c: Craft, hull: Hull, wind: { x: number; z: number }): void {
	const [sin, cos] = [Math.sin(c.yaw), Math.cos(c.yaw)];
	const ahead = wind.x * sin - wind.z * cos - c.v;
	const side = wind.x * cos + wind.z * sin - c.side;
	const all = 0.62 * Math.hypot(ahead, side);
	push.ahead += all * ahead * hull.wind[0];
	push.side += all * side * hull.wind[1];
	push.turn += all * side * hull.wind[1] * 0.12;
	push.roll += all * side * 0.5;
}

function resist(c: Craft, hull: Hull): void {
	const drag = (v: number, [a, b]: readonly [number, number]) => v * (a + b * Math.abs(v));
	push.ahead -= drag(c.v, hull.ahead);
	push.side -= drag(c.side, hull.aside);
	push.turn -= drag(c.turn, hull.spin);
	push.turn += hull.keel * c.side * Math.abs(c.v);
}

let craft: Craft;
let place = 0;
/** One contact: a fender that gives way, loses speed and lets the hull slide along. */
const meet = (way: Way): void => {
	const deep = -way.gap;
	if (deep <= 0) return;
	const [sin, cos] = [Math.sin(craft.yaw), Math.cos(craft.yaw)];
	// The way free, and the speed at the touching point, both as seen from the boat.
	const ahead = way.nx * sin - way.nz * cos;
	const side = way.nx * cos + way.nz * sin;
	const aside = craft.side + craft.turn * place;
	const into = -(craft.v * ahead + aside * side);
	const force = Math.max(6500 * deep + 950 * into, 0);
	const slide = craft.v * -side + aside * ahead;
	const rub = clamp(slide * 60, -0.25 * force, 0.25 * force);
	const [fa, fs] = [force * ahead + rub * side, force * side - rub * ahead];
	push.ahead += fa;
	push.side += fs;
	push.turn += fs * place;
	push.roll += fs * 0.3;
	push.pitch -= fa * 0.16;
	if (into > craft.bump) craft.bump = into;
};
function touch(c: Craft, h: Hull, around: Around): void {
	craft = c;
	const [sin, cos] = [Math.sin(c.yaw), Math.cos(c.yaw)];
	for (const [at, round] of h.touch) {
		place = at;
		around(c.x + sin * at, c.z - cos * at, round, meet);
	}
}

/** Heave, roll and pitch: springs that follow the ripples under bow, stern and both sides. */
function rock(c: Craft, h: Hull, time: number, dt: number): void {
	const [sin, cos] = [Math.sin(c.yaw), Math.cos(c.yaw)];
	const at = (ahead: number, side: number) =>
		ripple(c.x + sin * ahead + cos * side, c.z - cos * ahead + sin * side, time);
	const [fore, aft, right, left] = [at(1.4, 0), at(-1.4, 0), at(0, 0.6), at(0, -0.6)];
	const spring = (
		v: number,
		rate: number,
		goal: number,
		[period, dying]: readonly [number, number]
	) => {
		const w = (Math.PI * 2) / period;
		return rate + (-w * w * (v - goal) - 2 * dying * w * rate) * dt;
	};
	c.lift = spring(c.y, c.lift, (fore + aft + left + right) / 4, [1.1, 0.4]);
	c.rollRate = spring(c.roll, c.rollRate, (left - right) * 0.4, h.roll) + (push.roll / 95) * dt;
	const rise = 0.012 * Math.min(c.v * Math.abs(c.v), 2);
	c.pitchRate =
		spring(c.pitch, c.pitchRate, (fore - aft) * 0.3 + rise, h.pitch) + (push.pitch / 420) * dt;
	c.y += c.lift * dt;
	c.roll = clamp(c.roll + c.rollRate * dt, -0.3, 0.3);
	c.pitch = clamp(c.pitch + c.pitchRate * dt, -0.2, 0.2);
}
