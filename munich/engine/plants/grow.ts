// Grows one tree: a trunk, limbs that run out to the crown's edge, side branches along them, and
// sprays of leaves on the branches. The same seed always grows the same tree.
import { type Habit, chance } from './species';

type V3 = [number, number, number];
/** A branch as a line of points with a radius at each; `phase` lets every limb sway on its own. */
export type Branch = {
	level: 0 | 1 | 2;
	at: V3[];
	radius: number[];
	phase: number;
	/** How well its limb thrives, 0 to 1; its side branches share it. */
	luck?: number;
};
/** A twig with its leaves, drawn as one card. */
export type Spray = {
	at: V3;
	/** Along the twig, and out of the card's face. */
	along: V3;
	face: V3;
	/** Where light reaches it from, and how much: 0 deep inside, 1 on the surface. */
	open: V3;
	light: number;
	size: number;
	/** 0..1 along its limb, and the limb's own phase. */
	out: number;
	phase: number;
	/** Position in the order in which sprays are left out with distance. */
	rank: number;
};
export type Skeleton = { branches: Branch[]; sprays: Spray[] };
/** How far a crown is from an even ball. Without it every limb reaches the outline and is as leafy
 * as the next; an old tree has strong limbs and starved ones, and sky between them. */
export type Shape = {
	/** Share of its way to the outline by which the weakest limb falls short. */
	uneven: number;
	/** How unequally the limbs and their side branches are leafed: 0 alike, 1 some are bare. */
	masses: number;
	/** Share of a branch, from its joint, that has lost its leaves to the shade. */
	bare: number;
};

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
export const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1;
	return [a[0] / l, a[1] / l, a[2] / l];
};
/** A direction at an angle from another, turned around it. */
function lean(dir: V3, angle: number, turn: number): V3 {
	const side = unit(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
	const other = cross(dir, side);
	const s = Math.sin(angle);
	return unit(
		add(
			add([0, 0, 0], dir, Math.cos(angle)),
			add(add([0, 0, 0], side, Math.cos(turn) * s), other, Math.sin(turn) * s)
		)
	);
}

/** The crown's radius at a height, from the outline in the species' numbers. */
export function reachAt(h: Habit, y: number): number {
	const { tall, wide } = h.model;
	const base = tall * h.clear;
	const t = ((y - base) / (tall - base)) * (h.outline.length - 1);
	if (t <= 0) return (h.outline[0]! * wide * Math.max(1 + t * 0.6, 0)) / 2;
	const i = Math.min(Math.floor(t), h.outline.length - 2);
	const f = Math.min(t - i, 1);
	return t >= h.outline.length - 1
		? 0
		: ((h.outline[i]! * (1 - f) + h.outline[i + 1]! * f) * wide) / 2;
}

class Dice {
	private n = 0;
	constructor(private seed: number) {}
	next(): number {
		return chance(this.seed, ++this.n);
	}
	/** Between -1 and 1. */
	swing(): number {
		return this.next() * 2 - 1;
	}
	ball(): V3 {
		return [this.swing(), this.swing(), this.swing()];
	}
}

const TURN = 2.39996;
const RAD = Math.PI / 180;

function trunkOf(h: Habit, dice: Dice, crooked: boolean): Branch {
	const { tall, trunk } = h.model;
	const top = h.leader >= 0.9 ? tall * 0.97 : tall * h.leader;
	const n = 8;
	const at: V3[] = [];
	const radius: number[] = [];
	const [px, pz] = [dice.next() * 6, dice.next() * 6];
	const bend = h.leader >= 0.9 ? 0.006 : crooked ? 0.038 : 0.016;
	for (let i = 0; i <= n; i++) {
		// Dense at the foot, where the roots flare out.
		const y = top * (i / n) ** 1.35;
		at.push([Math.sin(y * 0.55 + px) * bend * y, y, Math.sin(y * 0.48 + pz) * bend * y]);
		const taper = h.leader >= 0.9 ? 1 - 0.94 * (y / top) : 1 - 0.5 * (y / top);
		radius.push(trunk * taper * (1 + 0.55 * Math.exp(-y * 3.2)));
	}
	const [x0, , z0] = at[0]!;
	for (const p of at) {
		p[0] -= x0;
		p[2] -= z0;
	}
	return { level: 0, at, radius, phase: 0 };
}

function pointOn(b: Branch, t: number): { at: V3; radius: number; dir: V3 } {
	const u = Math.min(Math.max(t, 0), 0.9999) * (b.at.length - 1);
	const i = Math.floor(u);
	const [p, q] = [b.at[i]!, b.at[i + 1]!];
	const step = add(q, p, -1);
	return {
		at: add(p, step, u - i),
		radius: b.radius[i]! * (1 - u + i) + b.radius[i + 1]! * (u - i),
		dir: unit(step)
	};
}

type Run = {
	from: V3;
	dir: V3;
	radius: number;
	most: number;
	edge: number;
	lift: number;
	wild: number;
};

/** Lets a branch run until it reaches the crown's edge; `lift` turns it up, or down below zero. */
function run(h: Habit, r: Run, level: 1 | 2, dice: Dice): Branch {
	const step = level === 1 ? 0.5 : 0.36;
	const at: V3[] = [r.from];
	let p = r.from;
	let dir = r.dir;
	for (let far = 0; far < r.most; far += step) {
		dir = unit(add(add(dir, dice.ball(), r.wild), [0, 1, 0], r.lift * step));
		const q = add(p, dir, step);
		if (Math.hypot(q[0], q[2]) > reachAt(h, q[1]) * r.edge) break;
		at.push((p = q));
	}
	if (at.length < 2) at.push(add(p, dir, step * 0.6));
	const thin = level === 1 ? 0.12 : 0.3;
	const radius = at.map((_, i) => r.radius * (1 - (1 - thin) * (i / (at.length - 1)) ** 0.85));
	// Fewer points on a long limb: a bend every metre or so is what the eye sees.
	const every = level === 1 ? 2 : Math.max(1, Math.ceil((at.length - 1) / 3));
	const keep = (_: unknown, i: number) => i % every === 0 || i === at.length - 1;
	return { level, at: at.filter(keep), radius: radius.filter(keep), phase: dice.next() };
}

function limbsOf(h: Habit, trunk: Branch, dice: Dice, shape?: Shape): Branch[] {
	const { tall } = h.model;
	const low = (tall * h.clear) / trunk.at.at(-1)![1];
	const conifer = h.angle[0] > 90;
	const start = dice.next() * 6;
	return Array.from({ length: h.limbs }, (_, i) => {
		const u = (i + dice.next() * 0.5) / h.limbs;
		const share = low + (0.99 - low) * u ** (conifer ? 1.05 : 0.8);
		const y = trunk.at.at(-1)![1] * share;
		const n = trunk.at.findIndex((p) => p[1] >= y);
		const [a, b] = [trunk.at[Math.max(n - 1, 0)]!, trunk.at[Math.max(n, 1)]!];
		const t = Math.max(n - 1, 0) + (y - a[1]) / (b[1] - a[1] || 1);
		const joint = pointOn(trunk, t / (trunk.at.length - 1));
		const angle =
			(h.angle[0] + (h.angle[1] - h.angle[0]) * u + dice.swing() * (shape ? 16 : 9)) * RAD;
		const turn = start + i * TURN + dice.swing() * 0.35;
		const dir: V3 = [
			Math.sin(angle) * Math.cos(turn),
			Math.cos(angle),
			Math.sin(angle) * Math.sin(turn)
		];
		return run(
			h,
			{
				from: joint.at,
				dir,
				// No two limbs are alike in strength.
				radius: Math.min(
					joint.radius * (conifer ? 0.3 : shape ? 0.44 + 0.34 * chance(i, start) : 0.62),
					0.17
				),
				most: tall * 0.7,
				edge: shape ? 1.06 - shape.uneven * dice.next() ** 1.4 : 0.84 + dice.next() * 0.2,
				lift: conifer ? 0.03 : 0.07 - h.droop * 0.05,
				wild: conifer ? 0.03 : shape ? 0.2 + 0.12 * dice.next() : 0.12
			},
			1,
			dice
		);
	});
}

const lengthOf = (b: Branch) =>
	b.at.slice(1).reduce((n, p, i) => n + Math.hypot(...add(p, b.at[i]!, -1)), 0);

function sideBranches(h: Habit, limb: Branch, dice: Dice, crooked: boolean): Branch[] {
	const long = lengthOf(limb);
	const n = Math.max(2, Math.round(long / 0.62));
	const turn = dice.next() * 6;
	// Steep limbs, as a poplar's, carry side branches almost from the trunk.
	const bare = h.angle[0] < 30 ? 0.04 : 0.22;
	return Array.from({ length: n }, (_, i) => {
		const t = bare + ((1 - bare) * (i + dice.next())) / n;
		const joint = pointOn(limb, t);
		return run(
			h,
			{
				from: joint.at,
				dir: lean(joint.dir, (42 + dice.next() * 26) * RAD, turn + i * TURN),
				radius: Math.max(joint.radius * 0.55, 0.014),
				most: Math.min(long * (0.5 - 0.26 * t) + 0.5, 3),
				edge: 0.9 + dice.next() * 0.16,
				lift: 0.12 - h.droop * 0.42,
				wild: crooked && h.angle[0] <= 90 ? 0.24 : 0.14
			},
			2,
			dice
		);
	});
}

/** Candidates for sprays: along the outer part of every branch. */
function perches(h: Habit, branches: Branch[], dice: Dice, shape?: Shape): Spray[] {
	const conifer = h.angle[0] > 90;
	const carry = branches.filter(
		(b) => b.level === (conifer ? 1 : 2) || (b.level === 1 && !conifer)
	);
	const vigour = carry.map((b, i) => {
		const own = lengthOf(b) * (b.level === 1 && !conifer ? 0.4 : 1);
		if (!shape) return own;
		// A limb's side branches share its luck, so whole masses are thick and others thin.
		const luck = 0.6 * (b.luck ?? 0.5) + 0.4 * chance(i, 11);
		return own * Math.max(1 + shape.masses * 3.6 * (luck - 0.5), 0.04);
	});
	const total = vigour.reduce((n, own) => n + own, 0);
	const out: Spray[] = [];
	for (const [k, b] of carry.entries()) {
		const inner = conifer ? 0.12 : b.level === 1 ? 0.6 : (shape?.bare ?? 0.12);
		const n = (h.cards * vigour[k]!) / total;
		for (let i = 0; i < Math.floor(n) + (dice.next() < n % 1 ? 1 : 0); i++) {
			const t = inner + (1 - inner) * dice.next() ** (shape && !conifer ? 0.62 : 0.75);
			const on = pointOn(b, t);
			// No leaf floats beside its branch.
			const spread = conifer ? 0.16 : shape ? 0.34 * h.card + 0.04 : 0.2 * h.card + 0.12;
			const at = add(on.at, dice.ball(), spread);
			const out2: V3 = unit([at[0], 0.001, at[2]]);
			// Twigs run with the branch, outwards, and hang as the species does.
			const wish = add(add(on.dir, dice.ball(), conifer ? 0.25 : 0.75), out2, 0.4);
			// Half of a spruce's twigs hang from the branch like a comb.
			const hang = conifer && dice.next() < 0.5;
			const along = unit(add(wish, [0, -1, 0], hang ? 1.6 : h.droop * 1.5));
			const lie: V3 = hang
				? cross(out2, [0, 1, 0])
				: add([0, conifer ? 1 : 0.55, 0], out2, conifer ? 0 : 0.5);
			const face = add(lie, dice.ball(), conifer ? 0.5 : shape ? 1.5 : 0.85);
			out.push({
				at,
				along,
				face: unit(add(face, along, -dot(face, along))),
				open: [0, 1, 0],
				light: 1,
				size:
					h.card *
					(0.72 + dice.next() * 0.5) *
					(conifer ? 0.75 + 0.4 * (1 - at[1] / h.model.tall) : 1),
				out: t,
				phase: b.phase,
				rank: dice.next()
			});
		}
	}
	return out;
}

const CELL = 0.7;
const LOOKS: V3[] = Array.from({ length: 18 }, (_, i) => {
	const y = 1 - (2 * (i + 0.5)) / 18;
	const r = Math.sqrt(1 - y * y);
	return [Math.cos(i * TURN) * r, y, Math.sin(i * TURN) * r];
});

/**
 * How much sky each spray sees, looked up in a coarse grid of all the others. This gives a crown its
 * depth: dark within, bright on every lump that stands out.
 */
function daylight(h: Habit, sprays: Spray[], dense: number): void {
	const n = Math.ceil((h.model.wide * 1.3) / CELL) + 2;
	const m = Math.ceil((h.model.tall * 1.1) / CELL) + 2;
	const grid = new Float32Array(n * n * m);
	const index = (p: V3) => {
		const [i, j, k] = [
			Math.floor(p[0] / CELL + n / 2),
			Math.floor(p[1] / CELL),
			Math.floor(p[2] / CELL + n / 2)
		];
		return i < 0 || k < 0 || j < 0 || i >= n || k >= n || j >= m ? -1 : (j * n + k) * n + i;
	};
	for (const s of sprays) {
		const i = index(s.at);
		if (i >= 0) grid[i]! += (s.size * s.size * 0.5) / (CELL * CELL);
	}
	for (const s of sprays) {
		let open: V3 = [0, 0, 0];
		let light = 0;
		let all = 0;
		for (const d of LOOKS) {
			let thick = 0;
			for (let far = 0.8; far < 8; far += CELL) {
				const i = index(add(s.at, d, far));
				if (i >= 0) thick += grid[i]!;
			}
			const pass = Math.exp(-thick * dense);
			const sky = Math.max(d[1] * 0.6 + 0.55, 0.08);
			open = add(open, d, pass);
			light += pass * sky;
			all += sky;
		}
		s.open = unit(open);
		s.light = Math.min((light / all) * 1.25, 1);
	}
}

export function grow(h: Habit, seed: number, shape?: Shape): Skeleton {
	const dice = new Dice(seed);
	const trunk = trunkOf(h, dice, !!shape);
	const limbs = limbsOf(h, trunk, dice, shape);
	if (shape) for (const [i, limb] of limbs.entries()) limb.luck = chance(seed, i + 40);
	const branches = [trunk, ...limbs];
	if (h.angle[0] <= 90)
		for (const limb of limbs)
			for (const side of sideBranches(h, limb, dice, !!shape))
				branches.push({ ...side, luck: limb.luck });
	const sprays = perches(h, branches, dice, shape);
	sprays.sort((a, b) => a.rank - b.rank);
	sprays.forEach((s, i) => (s.rank = i / sprays.length));
	daylight(h, sprays, shape ? 0.9 : 0.42);
	return { branches, sprays };
}
