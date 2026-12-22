// The dot engine: a small world seen from above, where every actor decides for itself. An actor
// only knows where it wants to go and who stands near it; the picture comes out of many of them.
// Everything random comes from one seed, so a take can be played again exactly.

/** The world's size; the stage scales it to the screen. */
export const W = 1600;
export const H = 900;
export const CENTRE = { x: W / 2, y: H / 2 };

/** The brand's colours by token name (brand.css). */
export type Ink = 'ink' | 'ink-lift' | 'sun' | 'leaf' | 'coral' | 'pale' | 'paper';
export type Dot = { x: number; y: number; r: number; ink: Ink; alpha?: number };

/** A human from above: a head, and two hands that swing as it walks. */
export type Person = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	/** Where it looks, in radians. */
	face: number;
	/** How far it has walked: the swing of its hands. */
	stride: number;
	r: number;
	ink: Ink;
	/** What it carries in both hands. */
	holds: Ink | null;
	/** 0: hands beside the body; 1: drawn in, the actor is a plain dot. */
	tuck: number;
};

/** One picture: what lies on the ground, who is there, what is above them. */
export type Frame = { under: Dot[]; people: Person[]; over: Dot[] };
/** A running take: step(t) moves the world by STEP to time t (in seconds). */
export type Sim = { step(t: number): void; frame(): Frame };

/** One step of the world, in seconds. */
export const STEP = 1 / 60;

export type Rand = () => number;
/** Mulberry32: a small, good enough generator; the same seed gives the same numbers. */
export function random(seed: number): Rand {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const TAU = Math.PI * 2;
export const between = (rand: Rand, a: number, b: number) => a + rand() * (b - a);
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 before a, 1 after b, eased between. */
export const ease = (t: number, a: number, b: number) => {
	const k = clamp((t - a) / (b - a));
	return k * k * (3 - 2 * k);
};
export const far = (a: { x: number; y: number }, b: { x: number; y: number }) =>
	Math.hypot(a.x - b.x, a.y - b.y);
/** The shortest turn from angle a to angle b. */
export const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export const person = (rand: Rand, x: number, y: number): Person => ({
	x,
	y,
	vx: 0,
	vy: 0,
	face: rand() * TAU,
	stride: rand() * 100,
	r: 17,
	ink: 'ink',
	holds: null,
	tuck: 0
});

/** A point just outside a random edge of the world. */
export function doorstep(rand: Rand, out = 60) {
	const p = rand() * 2 * (W + H);
	if (p < W) return { x: p, y: -out };
	if (p < W + H) return { x: W + out, y: p - W };
	if (p < 2 * W + H) return { x: p - W - H, y: H + out };
	return { x: -out, y: p - 2 * W - H };
}

/** How the others push an actor away: only those near, more the nearer. */
export function crowding(p: Person, others: readonly Person[], reach = 46) {
	let x = 0;
	let y = 0;
	for (const o of others) {
		if (o === p) continue;
		const dx = p.x - o.x;
		const dy = p.y - o.y;
		const d = Math.hypot(dx, dy);
		if (d >= reach || d === 0) continue;
		const k = (reach - d) / reach / d;
		// a little to the side as well, so two who meet head-on walk around each other
		x += (dx - dy * 0.6) * k;
		y += (dy + dx * 0.6) * k;
	}
	return { x, y };
}

/** Move by a wish (a velocity): actors have weight, and look where they walk. */
export function move(p: Person, wx: number, wy: number, grip = 7) {
	const k = Math.min(1, STEP * grip);
	p.vx += (wx - p.vx) * k;
	p.vy += (wy - p.vy) * k;
	p.x += p.vx * STEP;
	p.y += p.vy * STEP;
	const speed = Math.hypot(p.vx, p.vy);
	p.stride += speed * STEP;
	if (speed > 14) look(p, Math.atan2(p.vy, p.vx));
}

export function look(p: Person, angle: number, grip = 9) {
	p.face += turn(p.face, angle) * Math.min(1, STEP * grip);
}

export type Walk = { speed?: number; crowd?: readonly Person[]; reach?: number; slow?: number };
/** Walk towards a place, slowing down as it nears and making room for others; how far is left. */
export function walk(p: Person, to: { x: number; y: number }, how: Walk = {}) {
	const { speed = 170, crowd = [], reach = 46, slow = 50 } = how;
	const d = far(p, to);
	const go = d > 0.5 ? (speed * Math.min(1, d / slow)) / d : 0;
	const push = crowding(p, crowd, reach);
	move(p, (to.x - p.x) * go + push.x * speed, (to.y - p.y) * go + push.y * speed);
	return far(p, to);
}

/** Stand still, giving way to anyone who comes too near. */
export function stand(p: Person, crowd: readonly Person[] = []) {
	const push = crowding(p, crowd, 40);
	move(p, push.x * 90, push.y * 90);
}

/** n points apart from each other in a box: the best of a few tries for each. */
export function scatter(rand: Rand, n: number, box: [number, number, number, number]) {
	const [x0, y0, x1, y1] = box;
	const points: { x: number; y: number }[] = [];
	for (let i = 0; i < n; i++) {
		let best = { x: 0, y: 0 };
		let room = -1;
		for (let k = 0; k < 14; k++) {
			const c = { x: between(rand, x0, x1), y: between(rand, y0, y1) };
			const d = Math.min(...points.map((p) => far(p, c)), 1e9);
			if (d > room) [room, best] = [d, c];
		}
		points.push(best);
	}
	return points;
}

/** The brand's ring as places: dots around a rounded box, evenly, starting at the top. */
export function ring(x: number, y: number, w: number, h: number, r: number, step: number) {
	const a = w - 2 * r;
	const b = h - 2 * r;
	const q = (Math.PI / 2) * r;
	const n = Math.round((2 * (a + b) + 4 * q) / step);
	const sides = [
		{ len: a, at: (s: number) => [-a / 2 + s, -h / 2] },
		{ len: q, at: (s: number) => bend(a / 2, -b / 2, r, -Math.PI / 2 + s / r) },
		{ len: b, at: (s: number) => [w / 2, -b / 2 + s] },
		{ len: q, at: (s: number) => bend(a / 2, b / 2, r, s / r) },
		{ len: a, at: (s: number) => [a / 2 - s, h / 2] },
		{ len: q, at: (s: number) => bend(-a / 2, b / 2, r, Math.PI / 2 + s / r) },
		{ len: b, at: (s: number) => [-w / 2, b / 2 - s] },
		{ len: q, at: (s: number) => bend(-a / 2, -b / 2, r, Math.PI + s / r) }
	];
	return Array.from({ length: n }, (_, i) => {
		let s = ((2 * (a + b) + 4 * q) * i) / n;
		let k = 0;
		while (k < sides.length - 1 && s >= sides[k]!.len) s -= sides[k++]!.len;
		const side = sides[k]!;
		const [dx = 0, dy = 0] = side.at(s);
		return { x: x + dx, y: y + dy };
	});
}
const bend = (x: number, y: number, r: number, a: number) => [
	x + r * Math.cos(a),
	y + r * Math.sin(a)
];
