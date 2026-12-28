// The boat hire on land: two piers of old planks with square posts, the timber edge of the quay,
// and the boat house with its steep shingle roof, white scalloped eaves, a counter and the board
// that says what one gets here. Piers and footprint are mapped; the house is built after a
// photograph from across the lake (its walls and roof are read off it, its height is judged).
//
// Metres from HOME, x east, z south, y over the calm water.
import { type Body, post as body } from '../../../body';
import { chance } from '../../../people/random';
import { groundAt, HIRE, LEVEL } from '../../../lake/place';
import { quay } from '../lake/berths';
import { add, mix3, Shape, type V2, type V3 } from './shape';
import { ring } from './fitout';

export const HOME = { x: 1668, z: -2650 } as const;
const BOARD = 0.157;
/** How far from a pier's middle its posts stand, and half as thick as one. */
const [EDGE, THICK] = [1.42, 0.058];

const at = (x: number, y: number, z: number): V3 => [x - HOME.x, y, z - HOME.z];

/** Planks across two beams, one a little higher than the next, and posts along both edges. */
function* pier(
	s: Shape,
	line: readonly (readonly [number, number])[],
	seed: number
): Generator<void, void> {
	let count = 0;
	for (let i = 0; i + 1 < line.length; i++) {
		const [a, b] = [line[i]!, line[i + 1]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		const spot = (l: number, side: number, y: number) =>
			at(a[0] + ux * l - uz * side, y, a[1] + uz * l + ux * side);
		for (let l = BOARD / 2; l < long; l += BOARD, count++) {
			const r = (k: number) => chance(count * 7 + k, seed) - 0.5;
			const half = HIRE.width / 2 - 0.02 + r(1) * 0.05;
			const tilt = r(2) * 0.006;
			s.of('jetty').board(
				spot(l, r(3) * 0.03, HIRE.deck - 0.018 + r(4) * 0.007),
				[-uz * half, tilt, ux * half],
				[ux * 0.0715, r(5) * 0.004, uz * 0.0715],
				[0, 0.018, 0],
				0.005
			);
			if (count % 50 === 49) yield;
		}
		for (const side of [-1.18, 1.18])
			s.of('jetty').board(
				spot(long / 2, side, HIRE.deck - 0.125),
				[(ux * long) / 2, 0, (uz * long) / 2],
				[-uz * 0.06, 0, ux * 0.06],
				[0, 0.085, 0]
			);
		for (const { x, z, k, side } of postsOf(a, b, i > 0))
			post(s, at(x, 0, z), count + k * 2 + side);
	}
}

/** Where the posts of one stretch of a pier stand; a stretch goes on from the last one's end. */
function postsOf(a: V2, b: V2, on: boolean) {
	const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
	const n = Math.max(Math.round(long / 1.95), 1);
	return Array.from({ length: (n + 1) * 2 }, (_, j) => {
		const [k, side] = [j >> 1, j % 2 ? 1 : -1];
		const l = Math.min(Math.max((k / n) * long, 0.12), long - 0.12);
		const off = side * EDGE;
		return { x: a[0] + ux * l - uz * off, z: a[1] + uz * l + ux * off, k, side };
	}).filter(({ k }) => !on || k > 0);
}

/** Metres the posts of a pier reach down into the lake. */
const PILE = 1.6;
/** The posts of both piers as whoever walks over the planks, or wades beside them, meets them. */
export const pierPosts = (): Body[] =>
	HIRE.piers.flatMap((line) =>
		line.slice(1).flatMap((b, i) => {
			const posts = postsOf(line[i] as V2, b as V2, i > 0);
			return posts.map(({ x, z }) =>
				body('pier post', x, LEVEL - PILE, z, THICK, HIRE.deck + 0.55 + PILE)
			);
		})
	);

/** A square post out of the lake, 60 cm over the planks, with a ring for the ropes. */
function post(s: Shape, foot: V3, seed: number): void {
	const top = HIRE.deck + 0.55 + (chance(seed, 31) - 0.5) * 0.08;
	const lean = (chance(seed, 32) - 0.5) * 0.02;
	const middle: V3 = [foot[0], (top - PILE) / 2, foot[2]];
	s.of('post').board(middle, [lean, (top + PILE) / 2, lean], [THICK, 0, 0], [0, 0, THICK], 0.008);
	s.of('iron').tube(
		[add(middle, [-0.066, top / 2 + 0.52, 0]), add(middle, [0.066, top / 2 + 0.52, 0])],
		0.006,
		6
	);
	ring(s, add(middle, [0.075, top / 2 + 0.49, 0]), 0.03, 0.0055, [0, 0, 1], 10);
}

/** The bank where pedal boats lie: a squared log along the water, on short piles. */
function edge(s: Shape): void {
	const line = quay(2.4, 60);
	for (let i = 0; i + 1 < line.length; i++) {
		const [a, b] = [line[i]!, line[i + 1]!];
		const [dx, dz] = [(b.x - a.x) / 2, (b.z - a.z) / 2];
		const half = Math.hypot(dx, dz);
		const out = [dz / half, -dx / half];
		const y = 0.21 + (chance(i, 41) - 0.5) * 0.02;
		s.of('jetty').board(
			at((a.x + b.x) / 2 + a.nx * 0.06, y, (a.z + b.z) / 2 + a.nz * 0.06),
			[dx * 0.997, 0, dz * 0.997],
			[out[0]! * 0.11, 0, out[1]! * 0.11],
			[0, 0.075, 0],
			0.014
		);
		s.of('post').board(at(a.x, -0.5, a.z), [0, 0.72, 0], [0.07, 0, 0], [0, 0, 0.07], 0.01);
	}
}

/** The house's own frame: `a` along its front to the right as seen from the lake, `f` towards it. */
const FRONT = { middle: [1675.1, -2660.29], along: [0.467, 0.884], out: [-0.884, 0.467] } as const;
const [WIDE, DEEP] = [11.15 / 2, 8.6 / 2];
const WALL = 2.55;

/** The piers, the quay and the house, one after the other. */
export function* hire(): Generator<void, Shape> {
	const s = new Shape();
	for (const [i, line] of HIRE.piers.entries()) yield* pier(s, line, 51 + i);
	edge(s);
	yield;
	const base = Math.max(groundAt(1672, -2661) - LEVEL, groundAt(1675, -2660.3) - LEVEL) + 0.05;
	const h = new Shape();
	h.light = ([, y, f]) => (y > WALL - 0.5 && f < DEEP + 0.4 ? 0.75 : f < DEEP - 0.3 ? 0.4 : 0.85);
	house(h);
	yield;
	return s.join(h, ([a, y, f]) =>
		at(
			FRONT.middle[0] + FRONT.along[0] * a + FRONT.out[0] * f,
			y + base,
			FRONT.middle[1] + FRONT.along[1] * a + FRONT.out[1] * f
		)
	);
}

function house(s: Shape): void {
	const back = DEEP - 2.1;
	s.of('floor').board([0, 0.04, 0], [WIDE, 0, 0], [0, 0, DEEP], [0, 0.06, 0]);
	// Three closed sides, and a wall behind the covered counter.
	wall(s, [-WIDE, 0.1, -DEEP], [-WIDE, 0.1, back]);
	wall(s, [WIDE, 0.1, back], [WIDE, 0.1, -DEEP]);
	wall(s, [WIDE, 0.1, -DEEP], [-WIDE, 0.1, -DEEP]);
	wall(s, [-WIDE, 0.1, back], [WIDE, 0.1, back]);
	for (const a of [-WIDE + 0.09, -WIDE / 3, WIDE / 3, WIDE - 0.09]) {
		s.of('hut').board(
			[a, WALL / 2, DEEP - 0.12],
			[0, WALL / 2, 0],
			[0.075, 0, 0],
			[0, 0, 0.075],
			0.012
		);
		for (const way of [-1, 1])
			s.board(
				[a + way * 0.26, WALL - 0.33, DEEP - 0.12],
				[way * 0.22, 0.22, 0],
				[0, 0, 0.035],
				[-way * 0.03, 0.03, 0]
			);
	}
	s.of('hut').board([0, WALL - 0.02, DEEP - 0.12], [WIDE, 0, 0], [0, 0, 0.07], [0, 0.08, 0]);
	counter(s, back);
	roof(s);
	scallops(s);
	// The board hangs under the eaves, over the counter.
	const [w, high, y, f] = [1.25, 0.56, WALL - 0.6, DEEP + 0.02];
	const uv: [V2, V2, V2, V2] = [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 1]
	];
	s.of('sign').quad([-w, y - high, f], [w, y - high, f], [w, y + high, f], [-w, y + high, f], uv);
	s.of('hut').board([0, y, f - 0.022], [w + 0.04, 0, 0], [0, high + 0.04, 0], [0, 0, 0.018]);
}

/** Upright boards with a strip over every joint. */
function wall(s: Shape, a: V3, b: V3): void {
	const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
	const n = Math.round(long / 0.19);
	const [ux, uz] = [(b[0] - a[0]) / long, (b[2] - a[2]) / long];
	for (let i = 0; i < n; i++) {
		const p = mix3(a, b, (i + 0.5) / n);
		s.of('hut').board(
			[p[0], WALL / 2 + 0.06, p[2]],
			[0, WALL / 2 - 0.05, 0],
			[ux * 0.094, 0, uz * 0.094],
			[-uz * 0.012, 0, ux * 0.012]
		);
		const q = mix3(a, b, i / n);
		s.board(
			[q[0] - uz * 0.018, WALL / 2 + 0.06, q[2] + ux * 0.018],
			[0, WALL / 2 - 0.05, 0],
			[ux * 0.022, 0, uz * 0.022],
			[-uz * 0.01, 0, ux * 0.01]
		);
	}
}

function counter(s: Shape, back: number): void {
	const [from, to] = [-1.75, 1.75];
	const f = DEEP - 0.55;
	for (let a = from + 0.1; a < to; a += 0.2)
		s.of('white').board([a, 0.55, f], [0, 0.45, 0], [0.097, 0, 0], [0, 0, 0.012]);
	s.of('rail').board(
		[(from + to) / 2, 1.02, f + 0.04],
		[(to - from) / 2 + 0.08, 0, 0],
		[0, 0, 0.24],
		[0, 0.02, 0],
		0.008
	);
	// A hatch and a door behind it, both open and dark, with a white frame.
	for (const [a, w, y, high] of [
		[0, 0.85, 1.55, 0.5],
		[3.2, 0.45, 1.1, 1]
	] as const) {
		s.of('dark').board([a, y, back + 0.03], [w, 0, 0], [0, high, 0], [0, 0, 0.008]);
		for (const k of [-1, 1]) {
			s.of('white').board(
				[a + k * (w + 0.04), y, back + 0.045],
				[0, high + 0.08, 0],
				[0.04, 0, 0],
				[0, 0, 0.02]
			);
			s.board([a, y + k * (high + 0.04), back + 0.045], [w, 0, 0], [0, 0.04, 0], [0, 0, 0.02]);
		}
	}
	// Life vests' hooks, spare oars leaning in the corner, a bench under the roof.
	for (const [i, a] of [-4.6, -4.4, -4.25].entries())
		s.of('oar').tube(
			[
				[a, 0.1, back + 0.55 - i * 0.05],
				[a + 0.12, 2.2, back + 0.06]
			],
			0.022,
			6
		);
	for (const k of [-0.13, 0, 0.13])
		s.of('seat').board(
			[-3.4, 0.5, back + 0.5 + k],
			[0.8, 0, 0],
			[0, 0, 0.055],
			[0, 0.017, 0],
			0.005
		);
	for (const a of [-4.0, -2.8])
		s.of('hut').board([a, 0.29, back + 0.5], [0, 0.19, 0], [0.03, 0, 0], [0, 0, 0.17]);
}

function roof(s: Shape): void {
	const [over, rise, ridge] = [0.62, 4.5, WIDE - DEEP + 0.15];
	const [w, d, low] = [WIDE + over, DEEP + over, WALL + 0.02];
	const top = low + rise;
	const foot: V3[] = [
		[-w, low, d],
		[w, low, d],
		[w, low, -d],
		[-w, low, -d]
	];
	const [l, r]: V3[] = [
		[-ridge, top, 0],
		[ridge, top, 0]
	];
	const slope = Math.hypot(d, rise);
	const end = Math.hypot(w - ridge, rise);
	s.of('shingle').quad(foot[0]!, foot[1]!, r!, l!, [
		[0, 0],
		[2 * w, 0],
		[w + ridge, slope],
		[w - ridge, slope]
	]);
	s.quad(foot[2]!, foot[3]!, l!, r!, [
		[0, 0],
		[2 * w, 0],
		[w + ridge, slope],
		[w - ridge, slope]
	]);
	s.of('shingle').tri(foot[1]!, foot[2]!, r!, [0, 0], [2 * d, 0], [d, end]);
	s.tri(foot[3]!, foot[0]!, l!, [0, 0], [2 * d, 0], [d, end]);
	s.of('dark').quad(foot[3]!, foot[2]!, foot[1]!, foot[0]!);
	s.of('shingle').tube(
		[
			[-ridge, top, 0],
			[ridge, top, 0]
		],
		0.07,
		6
	);
}

/** White boards under the eaves with a round cut into every hand's breadth. */
function scallops(s: Shape): void {
	const [w, d, y] = [WIDE + 0.6, DEEP + 0.6, WALL + 0.02];
	const corners: V3[] = [
		[-w, y, d],
		[w, y, d],
		[w, y, -d],
		[-w, y, -d],
		[-w, y, d]
	];
	for (let i = 0; i < 4; i++) {
		const [a, b] = [corners[i]!, corners[i + 1]!];
		const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
		const n = Math.round(long / 0.2) * 4;
		const row = (deep: (t: number) => number): V3[] =>
			Array.from({ length: n + 1 }, (_, k) => add(mix3(a, b, k / n), [0, deep(k), 0]));
		s.of('white').skin(
			[row((k) => -0.12 - 0.1 * Math.abs(Math.sin((k / 4) * Math.PI))), row(() => 0.05)],
			true
		);
	}
}
