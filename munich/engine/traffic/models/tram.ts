// The low-floor tram in sections of 9.2 m, each on one bogie, joined by bellows. The front section
// also serves as the last one: turned round, with red lamps instead of white.
import { TRAM } from '../sim/kinds';
import { ALL_LINES, FEW_LINES } from './body';
import { onEnd } from './panels';
import { type Coach, CoachSkin, centred } from './coach';
import { type P3, Shape, type Stuff } from './shape';
import { ring, wheel } from './wheel';

const { section, width, bogie } = TRAM;
/** Half the gap that the bellows bridge. */
const GAP = 0.24;
export type Section = 'head' | 'middle' | 'power' | 'tail';

const flat = [
	[GAP, 3.24],
	[GAP, 3.22],
	[GAP, 3.1],
	[GAP, 2.95],
	[GAP, 2.45],
	[GAP, 1.7],
	[GAP, 0.98],
	[GAP, 0.88],
	[GAP, 0.33],
	[GAP, 0.28]
] as Coach['nose'];
/** The face: upright below, the windscreen leaning back, round from above. */
const face = [
	[1.3, 3.24],
	[1.02, 3.22],
	[0.74, 3.1],
	[0.6, 2.95],
	[0.42, 2.45],
	[0.14, 1.7],
	[0.01, 0.98],
	[0, 0.88],
	[0.09, 0.4],
	[0.2, 0.3]
] as Coach['nose'];

const skinOf = (kind: Section) =>
	new CoachSkin({
		length: section,
		width,
		wheel: 0.33,
		axles: [section / 2 - bogie / 2, section / 2 + bogie / 2],
		sill: 0.26,
		pane: [0.98, 2.45],
		roof: [3.08, 3.24],
		lean: 0.05,
		ends: [kind === 'head' || kind === 'tail' ? 1.35 : GAP, GAP],
		nose: kind === 'head' || kind === 'tail' ? face : flat,
		tail: flat,
		round: [2.5, 9],
		closed: true,
		bands: ['grey', 'blue', 'pane', 'white', 'grey']
	});

/** Doors on the right, metres behind the front of a section. */
const DOORS: Record<Section, [number, number][]> = {
	head: [
		[1.5, 2.35],
		[6.65, 7.95]
	],
	middle: [[1.3, 2.6]],
	power: [[6.6, 7.9]],
	tail: [[1.3, 2.6]]
};

export function tramSection(kind: Section, fine: 0 | 1 | 2): Shape {
	const skin = skinOf(kind);
	const shape = new Shape();
	const lines = fine < 2 ? ALL_LINES : FEW_LINES;
	skin.half(
		shape,
		skin.stations(fine),
		lines,
		kind === 'head' || kind === 'tail' ? [12, 6, 2][fine]! : 1
	);
	const H = section / 2;
	if (kind === 'head' || kind === 'tail') lamps(shape, skin, kind === 'tail', fine);
	if (fine < 2) {
		for (const z of [bogie / 2, -bogie / 2])
			wheel(
				shape,
				{ x: TRAM.gauge / 2 + 0.07, y: 0.33, z, r: 0.33, width: 0.14, rim: 0.86, spokes: 8 },
				1
			);
		posts(shape, skin, kind);
		// Under the floor of the room, which lies at 0.35 (move/cabins.ts).
		shape.of('steel').box([0.3, 0.2, -1.4], [0.98, 0.33, 1.4]);
	}
	shape.mirror({ left: 'right' });
	if (fine < 2) doors(shape, skin, DOORS[kind], kind === 'tail');
	if (!fine) screens(shape, skin, kind);
	bellows(shape, -H, fine);
	if (kind === 'middle' || kind === 'power') bellows(shape, H, fine);
	roof(shape, kind, fine);
	if (kind === 'power') pantograph(shape, fine);
	if (kind === 'head') {
		const board = [
			[-0.6, 2.56],
			[0.6, 2.56],
			[0.56, 2.84],
			[-0.56, 2.84]
		] as [number, number][];
		centred(shape.of('display'), skin, board, 0.04);
	}
	if (kind === 'tail') {
		const board = [
			[-0.2, 2.56],
			[0.2, 2.56],
			[0.2, 2.84],
			[-0.2, 2.84]
		] as [number, number][];
		centred(shape.of('number'), skin, board, 0.04);
		// Turned round it drives backwards: what was its right side is the left.
		const turned = new Shape();
		return turned.add(shape, (p) => [-p[0], p[1], -p[2]]);
	}
	return shape;
}

function lamps(shape: Shape, skin: CoachSkin, tail: boolean, fine: number): void {
	const cells: [number, number] = fine ? [2, 1] : [6, 2];
	const main: Stuff = tail ? 'taillight' : 'headlight';
	onEnd(
		shape.of('inside'),
		skin,
		0,
		[
			[0.42, 0.56],
			[0.98, 0.6],
			[0.98, 0.84],
			[0.42, 0.76]
		],
		cells,
		0.01
	);
	onEnd(
		shape.of(main),
		skin,
		0,
		[
			[0.48, 0.63],
			[0.78, 0.65],
			[0.78, 0.76],
			[0.48, 0.72]
		],
		cells,
		0.02,
		'own'
	);
	onEnd(
		shape.of('left'),
		skin,
		0,
		[
			[0.82, 0.66],
			[0.95, 0.67],
			[0.95, 0.78],
			[0.82, 0.76]
		],
		cells,
		0.02
	);
	if (fine) return;
	onEnd(
		shape.of('plastic'),
		skin,
		0,
		[
			[0, 0.32],
			[0.9, 0.36],
			[0.9, 0.46],
			[0, 0.46]
		],
		[6, 1],
		0.02
	);
	// The mirror's little camera arm, and the big wipers, upright at rest.
	const [x, y, z] = skin.onSide(1.4, 2.5, 0);
	shape.of('plastic').bar([x - 0.03, y, z], [x + 0.2, y + 0.02, z + 0.06], 0.025, 0.02, 5);
	const on = (across: number, high: number) => skin.onEnd(0, across, high, 0.03);
	shape.bar(on(0.1, 1.04), on(0.44, 1.62), 0.02, 0.014, 5);
	shape.bar(on(0.46, 1.2), on(0.42, 2.02), 0.012, 0.012, 4);
	// The lid over the coupling, a line all around it.
	const lid = (x0: number, y0: number, x1: number, y1: number) =>
		onEnd(shape.of('inside'), skin, 0, edges(x0, y0, x1, y1), [3, 1], 0.008);
	lid(0, 0.8, 0.36, 0.808);
	lid(0.352, 0.48, 0.36, 0.8);
}

const edges = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
	[x0, y0],
	[x1, y0],
	[x1, y1],
	[x0, y1]
];

/** Dark posts between the panes. */
function posts(shape: Shape, skin: CoachSkin, kind: Section): void {
	const from = kind === 'head' || kind === 'tail' ? 2.5 : 1.1;
	shape.of('inside');
	for (let u = from; u < section - 0.6; u += 1.36) {
		const p = (du: number, y: number) => skin.onSide(u + du, y, 0.006);
		shape.quad(p(0, 1), p(0.06, 1), p(0.06, 1.72), p(0, 1.72));
		shape.quad(p(0, 1.72), p(0.06, 1.72), p(0.06, 2.43), p(0, 2.43));
	}
	// The skirt hangs in panels one can take off, and every other window opens at the top.
	for (let u = from + 0.03, i = 0; u < section - 0.4; u += 1.36, i++) {
		const p = (du: number, y: number) => skin.onSide(u + du, y, 0.003);
		shape.quad(p(0, 0.33), p(0.009, 0.33), p(0.009, 0.86), p(0, 0.86));
		if (i % 2 || u + 1.3 > section) continue;
		const q = (du: number, y: number) => skin.onSide(u + du, y, 0.007);
		shape.quad(q(0.03, 2.06), q(1.32, 2.06), q(1.32, 2.085), q(0.03, 2.085));
	}
	const low = (u: number, y: number) => skin.onSide(u, y, 0.003);
	shape.quad(low(from, 0.6), low(section - 0.3, 0.6), low(section - 0.3, 0.608), low(from, 0.608));
	// A thin white line under the windows.
	shape.of('white');
	const q = (u: number, y: number) => skin.onSide(u, y, 0.004);
	const start = kind === 'head' || kind === 'tail' ? 1.4 : 0.3;
	shape.quad(q(start, 0.86), q(section - 0.3, 0.86), q(section - 0.3, 0.93), q(start, 0.93));
}

/** Line and destination behind the top of a window, readable from both pavements. */
function screens(shape: Shape, skin: CoachSkin, kind: Section): void {
	const u = kind === 'head' || kind === 'tail' ? 3.95 : 2.55;
	shape.of('display');
	for (const s of [1, -1]) {
		const p = (share: number, y: number): P3 => {
			const [x, , z] = skin.onSide(u + (s > 0 ? share : 1 - share) * 1.2, y, 0.005);
			return [s * x, y, z];
		};
		shape.quad(p(0, 2.2), p(1, 2.2), p(1, 2.4), p(0, 2.4), [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1]
		]);
	}
}

function doors(shape: Shape, skin: CoachSkin, list: [number, number][], left: boolean): void {
	for (const [a, b] of list) {
		const at = (u: number, y: number, out: number): P3 => {
			const p = skin.onSide(u, y, out);
			return [left ? p[0] : -p[0], p[1], p[2]];
		};
		const leaf = (u0: number, u1: number, y0: number, y1: number, out: number) => {
			const [p, q, r, s] = [at(u1, y0, out), at(u0, y0, out), at(u0, y1, out), at(u1, y1, out)];
			if (left) shape.quad(q, p, s, r);
			else shape.quad(p, q, r, s);
		};
		// Black rubber all around, two leaves of glass in thin frames, a green button on the right one.
		shape.of('inside');
		leaf(a, b, 0.3, 0.98, 0.006);
		leaf(a, b, 0.98, 2.52, 0.006);
		const mid = (a + b) / 2;
		const leaves: [number, number][] =
			b - a > 1
				? [
						[a + 0.025, mid - 0.008],
						[mid + 0.008, b - 0.025]
					]
				: [[a + 0.025, b - 0.025]];
		for (const [u0, u1] of leaves) {
			shape.of('blue');
			leaf(u0, u1, 0.33, 0.98, 0.014);
			shape.of('plastic');
			leaf(u0, u1, 0.98, 2.49, 0.014);
			shape.of('pane');
			leaf(u0 + 0.06, u1 - 0.06, 0.62, 0.98, 0.019);
			leaf(u0 + 0.06, u1 - 0.06, 0.98, 2.42, 0.019);
		}
		shape.of('sign');
		leaf(mid + 0.02, mid + 0.055, 1.24, 1.3, 0.026);
	}
}

/** Folds of rubber cloth that hide the joint; both halves meet in the middle. */
function bellows(shape: Shape, end: number, fine: number): void {
	const folds = fine ? 1 : 3;
	const s = Math.sign(end);
	const loop = (z: number, inset: number): P3[] => {
		const [x, y0, y1] = [width / 2 - 0.09 - inset, 0.4, 3.12 - inset];
		return [
			[-x, y0, z],
			[-x, y1 - 0.2, z],
			[-x + 0.2, y1, z],
			[x - 0.2, y1, z],
			[x, y1 - 0.2, z],
			[x, y0, z]
		];
	};
	shape.of('bellows');
	for (let i = 0; i < folds; i++) {
		const [z0, z1] = [end - s * GAP * (1 - i / folds), end - s * GAP * (1 - (i + 1) / folds)];
		const zm = (z0 + z1) / 2;
		const steps = fine
			? [loop(z0, 0), loop(z1 + s * 0.02, 0)]
			: [loop(z0, 0.04), loop(zm, 0), loop(z1, 0.04)];
		for (let k = 0; k + 1 < steps.length; k++) {
			const [a, b] = [steps[k]!, steps[k + 1]!];
			for (let j = 0; j < 5; j++)
				if (s > 0) shape.quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!);
				else shape.quad(b[j]!, a[j]!, a[j + 1]!, b[j + 1]!);
		}
	}
}

/** Low boxes with the drive's electronics and the cooling, louvres in their sides, and between
 * them the pipes and the walkway. */
function roof(shape: Shape, kind: Section, fine: number): void {
	const cover = (z0: number, z1: number, w: number, h: number) => {
		const [y, n] = [3.17, fine ? 8 : 16];
		shape.of('grey').egg([0, y, (z0 + z1) / 2], [w, h, (z1 - z0) / 2], n, fine ? 3 : 6, 7);
		if (fine) return;
		for (const s of [-1, 1])
			for (let z = z0 + 0.25; z + 0.5 < z1 - 0.1; z += 0.72)
				for (let k = 0; k < 4; k++) {
					const [low, high] = [y + 0.05 + k * 0.036, y + 0.07 + k * 0.036];
					const p = (yy: number, zz: number): P3 => [s * (w + 0.003), yy, zz];
					shape.of('inside');
					if (s > 0) shape.quad(p(low, z + 0.5), p(low, z), p(high, z), p(high, z + 0.5));
					else shape.quad(p(low, z), p(low, z + 0.5), p(high, z + 0.5), p(high, z));
				}
	};
	const pipe = (x: number, z0: number, z1: number) =>
		shape.of('steel').bar([x, 3.27, z0], [x, 3.27, z1], 0.03, 0.03, fine ? 4 : 6);
	if (kind === 'head' || kind === 'tail') {
		cover(-3.9, -0.6, 0.85, 0.25);
		cover(-0.3, 2.2, 0.8, 0.22);
	} else if (kind === 'middle') {
		cover(-3.9, -0.3, 0.85, 0.25);
		cover(0.1, 3.9, 0.85, 0.25);
	} else {
		cover(-3.9, -1.3, 0.85, 0.25);
		cover(2.6, 3.9, 0.85, 0.22);
		pipe(0.7, -1.4, 2.7);
		pipe(-0.7, -1.4, 2.7);
	}
	for (const x of [-0.95, 0.95]) pipe(x, -4.2, kind === 'head' || kind === 'tail' ? 2.4 : 4.2);
}

/** Height of the contact wire over the rails, which the shoe touches. */
export const WIRE = 5.5;

/** One arm with a knee, and the shoe that slides along the wire. */
function pantograph(shape: Shape, fine: number): void {
	const base = 3.3;
	const [foot, knee, top]: P3[] = [
		[0, base + 0.12, 1.9],
		[0, base + 0.95, 0.35],
		[0, WIRE - 0.09, 1.5]
	];
	const sides = fine ? 4 : 6;
	shape.of('steel');
	shape.bar(foot!, knee!, 0.045, 0.035, sides);
	for (const s of [-1, 1]) {
		shape.bar([s * 0.09, knee![1], knee![2]], [s * 0.32, top![1], top![2]], 0.02, 0.016, sides);
		shape.bar([s * 0.45, base - 0.08, 2.35], [s * 0.45, base + 0.12, 0.9], 0.03, 0.03, sides);
	}
	shape.bar([-0.45, base + 0.06, 1.9], [0.45, base + 0.06, 1.9], 0.03, 0.03, sides);
	for (const dz of [-0.17, 0.17]) {
		const [y, z] = [WIRE - 0.045, top![2] + dz];
		shape.bar([-0.55, y, z], [0.55, y, z], 0.022, 0.022, sides);
		for (const s of [-1, 1])
			shape.bar([s * 0.55, y, z], [s * 0.85, y - 0.2, z], 0.018, 0.014, sides);
	}
	if (fine) return;
	ring(shape, [0.045, knee![1], knee![2]], [0, 0.07], [0.02, 0], 8);
}
