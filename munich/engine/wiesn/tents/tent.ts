// One big tent: a hall of canvas on a wooden frame, sixty metres wide and eighty deep, and before
// it a painted front. Built looking along +z with the middle of its front at nought.
import { Clay, type V2, type V3 } from '../look/clay';
import { arc, garland, lampBand, pennant } from '../look/dress';
import type { Tent } from '../site';
import { aisle, balcony, door, entrance, gable, nameBoard, tower, windowAt } from './front';

/** Half the width of the high middle, as a share of the tent's own half. */
const NAVE = 0.47;
const BAY = 5;

/** The cut through the canvas from the left eaves over the ridge to the right ones. */
function section(t: Tent): V2[] {
	const [w, n] = [t.wide / 2, (t.wide / 2) * NAVE];
	const right: V2[] = [
		[n * 0.45, t.ridge - 1.35],
		[n, t.ridge - 4.1],
		[n, t.ridge - 5.1],
		[w * 0.76, t.eaves + 1.15],
		[w, t.eaves]
	];
	return [...right.map(([x, y]): V2 => [-x, y]).reverse(), [0, t.ridge], ...right];
}

/** Faces along a bay of canvas: enough that its sag has no edge. */
const FOLDS = 4;
const SAG = 0.12;

/** The canvas, drawn tight over a rib every five metres and sagging a hand's breadth between. Its
 * uv runs along the ridge and down the slope, so seams follow the ribs and rain runs downwards. */
function roof(c: Clay, t: Tent, fine: boolean): void {
	const cut = section(t);
	const bays = Math.round(t.deep / BAY);
	const step = t.deep / bays;
	const rows = fine ? bays * FOLDS : 1;
	c.of(t.cloth[0], 'canvas');
	const down = cut.map(([x, y]) => Math.hypot(Math.abs(x), t.ridge - y));
	for (let i = 1; i < cut.length; i++) {
		const [a, b] = [cut[i - 1]!, cut[i]!];
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const long = Math.hypot(dx, dy);
		const upright = Math.abs(dx) < 0.01;
		const first = c.corners;
		for (let k = 0; k <= rows; k++) {
			const z = -(k / rows) * t.deep + (k ? 0 : 0.3);
			const round = ((-z / step) % 1) * Math.PI;
			const sag = fine && !upright ? SAG * Math.sin(round) ** 2 : 0;
			// Smooth from one bay to the next: over a rib the cloth lies level, beside it it tilts.
			const tilt = fine && !upright ? (-SAG * Math.PI * Math.sin(2 * round)) / step : 0;
			const n: V3 = [-dy / long, dx / long, tilt];
			for (const [p, way] of [
				[a, down[i - 1]!],
				[b, down[i]!]
			] as const)
				c.corner([p[0], p[1] - sag, z], n, [-z, way]);
			if (!k) continue;
			const at = first + k * 2;
			c.index.push(at - 2, at - 1, at + 1, at - 2, at + 1, at);
		}
	}
	if (!fine) return;
	c.of(0xb9b2a2, 'metal');
	c.box([0, t.ridge + 0.05, -t.deep / 2], [0.35, 0.18, t.deep]);
	for (let k = 1; k < bays; k += 3)
		pennant(c, [0, t.ridge, -k * step], 3.2, 2, k % 2 ? 0xffffff : t.trim);
}

/** Long walls: boards to the knee, canvas with windows above, wooden posts at every rib. */
function sides(c: Clay, t: Tent, fine: boolean): void {
	const w = t.wide / 2;
	for (const side of [-1, 1]) {
		const x = side * w;
		const wall = (y0: number, y1: number) => {
			const four: [V3, V3, V3, V3] = [
				[x, y0, side > 0 ? 0 : -t.deep],
				[x, y0, side > 0 ? -t.deep : 0],
				[x, y1, side > 0 ? -t.deep : 0],
				[x, y1, side > 0 ? 0 : -t.deep]
			];
			c.quad(...four);
		};
		c.of(t.trim, 'planks');
		wall(0, 1.5);
		c.of(t.cloth[0], 'canvas');
		wall(1.5, t.eaves);
		if (!fine) continue;
		for (let z = -BAY / 2; z > -t.deep; z -= BAY) {
			c.of(0xe8e2d2).box([x + side * 0.06, t.eaves / 2, z + BAY / 2], [0.2, t.eaves, 0.2]);
			c.of(0xffffff, 'window').box([x + side * 0.02, 2.9, z], [0.08, 1.5, 2.6]);
		}
	}
	c.of(t.cloth[0], 'canvas').plate([[-w, 0], [w, 0], ...section(t).reverse()], -t.deep, 0.1);
}

type Middle = { half: number; doors: V2[][]; line: V2[]; board: number; bloom: number };
const steps = (half: number, from: number, to: number, n: number): V2[] => {
	const left = Array.from({ length: n }, (_, i): V2[] => {
		const [x, y] = [-half + (i / n) * half * 0.86, from + ((i + 1) / n) * (to - from)];
		return [
			[x, i ? from + (i / n) * (to - from) : from],
			[x, y]
		];
	}).flat();
	return [...left, ...left.map(([x, y]): V2 => [-x, y]).reverse()];
};

/** The middle of the front, each kind with an outline of its own. */
function middle(t: Tent): Middle {
	const half = (t.wide / 2) * NAVE + 0.8;
	const doors = [door(0, 6.4, 4.7), door(-half * 0.68, 3, 3.6), door(half * 0.68, 3, 3.6)];
	const top = t.ridge + 1.4;
	const lines: Record<Tent['front'], V2[]> = {
		house: [
			[-half, t.ridge - 4.6],
			[0, top + 1],
			[half, t.ridge - 4.6]
		],
		chalet: [
			[-half, t.ridge - 4],
			[0, top],
			[half, t.ridge - 4]
		],
		towers: [
			[-half, t.ridge - 2.6],
			...arc([-half * 0.72, t.ridge - 2.6], [half * 0.72, t.ridge - 2.6], 4.2, 10),
			[half, t.ridge - 2.6]
		],
		castle: steps(half, t.ridge - 4.4, top + 0.8, 5),
		sun: arc([-half, t.ridge - 5], [half, t.ridge - 5], 7.4, 16),
		crown: [
			[-half, t.ridge - 4.4],
			...arc([-half, t.ridge - 4.4], [-half * 0.5, t.ridge - 1.4], -0.7, 6),
			...arc([-half * 0.46, t.ridge - 1.2], [half * 0.46, t.ridge - 1.2], 2.6, 10),
			...arc([half * 0.5, t.ridge - 1.4], [half, t.ridge - 4.4], -0.7, 6),
			[half, t.ridge - 4.4]
		]
	};
	const blooms = {
		house: 0xc8281e,
		chalet: 0xd0382a,
		towers: 0xe06a8a,
		castle: 0xf0ead8,
		sun: 0xe0a51e,
		crown: 0xc8281e
	};
	return {
		half,
		doors,
		line: lines[t.front],
		board: t.front === 'chalet' ? 8.35 : 8.1,
		bloom: blooms[t.front]
	};
}

/** A golden sun over the door with rays of lamps. */
function sunrise(c: Clay, half: number, top: number): void {
	c.of(0xe8b437, 'metal').turned(
		[0, 10.4, 0.05],
		[
			[1.55, 0],
			[1.3, 0.1]
		],
		18
	);
	for (let k = 0; k <= 12; k++) {
		const a = (k / 12) * Math.PI;
		const [x, y] = [Math.cos(a), Math.sin(a)];
		lampBand(
			c,
			[
				[x * 2, 9.7 + y * 1.6],
				[x * half * 0.86, 9.5 + y * (top - 10.3)]
			],
			0.14,
			0xe8b437,
			0xffb030
		);
	}
}

/** A roof of boards that hangs over the gable, on beams; `foot` is where the gable begins. */
function eaves(c: Clay, t: Tent, half: number, foot: number, top: number): void {
	const out = t.front === 'chalet' ? 2.6 : 1.2;
	for (const side of [-1, 1]) {
		const [x, y] = [side * (half + 1), foot - 0.35];
		const four: [V3, V3, V3, V3] = [
			[0, top + 0.3, out],
			[x, y, out],
			[x, y, -1.5],
			[0, top + 0.3, -1.5]
		];
		c.of(0x6b3b26, 'planks');
		if (side > 0) c.quad(...four);
		else c.quad(four[1], four[0], four[3], four[2]);
		c.quad(
			[four[0][0], four[0][1] - 0.25, out],
			[x, y - 0.25, out],
			[x, y, out],
			[0, top + 0.3, out]
		);
		lampBand(
			c,
			side > 0
				? [
						[0, top + 0.12],
						[x, y - 0.17]
					]
				: [
						[x, y - 0.17],
						[0, top + 0.12]
					],
			out + 0.02,
			t.trim
		);
		for (const s of [0.3, 0.75])
			c.of(0x4a2c1a, 'planks').box(
				[x * s, top + 0.3 + (y - top - 0.3) * s - 0.25, out / 2 - 0.1],
				[0.22, 0.26, out + 0.2]
			);
	}
	pennant(c, [0, top + 0.3, 0], 3, 2.4, 0xffffff);
}

/** What makes each front its own: rays of lamps, towers, a roof that hangs over, a crown. */
function crownOf(c: Clay, t: Tent, { half, line }: Middle): void {
	const top = Math.max(...line.map((p) => p[1]));
	if (t.front === 'sun') {
		sunrise(c, half, top);
	} else if (t.front === 'towers') {
		for (const side of [-1, 1])
			tower(c, side * (half + 1.5), 0.6, 2.3, 13.5, 'onion', [t.wall, t.trim, 0x5c8f7d]);
		pennant(c, [0, top, -0.2], 3.4, 2.6, 0xffffff);
	} else if (t.front === 'castle') {
		for (const side of [-1, 1])
			tower(c, side * (half + 0.9), 0.4, 1.6, 12.2, 'point', [t.wall, t.trim, 0x7a3326]);
		for (let i = 1; i < line.length - 1; i += 2)
			c.of(t.trim).turned(
				[line[i]![0], line[i]![1], -0.2],
				[
					[0.24, 0],
					[0.3, 0.3],
					[0.02, 0.9]
				],
				8
			);
	} else if (t.front === 'crown') {
		tower(c, 0, -2.6, 2.4, top + 2.4, 'crown', [t.wall, t.trim, 0xd2a230], 7);
	} else {
		eaves(c, t, half, line[0]![1], top);
	}
}

export function bigTent(t: Tent, fine: boolean): Clay {
	const c = new Clay();
	roof(c, t, fine);
	sides(c, t, fine);
	const m = middle(t);
	const stuff = t.front === 'chalet' ? 'planks' : 'paint';
	if (!fine) {
		c.of(t.wall, stuff).plate([[m.line[0]![0], 0], ...m.line, [-m.line[0]![0], 0]], 0, 0.4);
		for (const side of [-1, 1]) {
			const [x0, x1] = [
				Math.min(side * m.half, (side * t.wide) / 2),
				Math.max(side * m.half, (side * t.wide) / 2)
			];
			c.of(t.wall, stuff).plate(
				[
					[x0, 0],
					[x1, 0],
					[x1, t.eaves + 0.7],
					[x0, t.eaves + 0.7]
				],
				0,
				0.3
			);
			c.of(t.trim).box([(x0 + x1) / 2, t.eaves + 0.75, 0.1], [x1 - x0, 0.3, 0.4]);
		}
		nameBoard(c, t, m.board, 0.4, m.half * 1.5, t.trim);
		if (t.front !== 'sun') crownOf(c, t, m);
		return c;
	}
	gable(c, t, m.line, m.doors, stuff);
	entrance(c, 0, 6.4, 4.7, t.trim);
	for (const side of [-1, 1]) {
		entrance(c, side * m.half * 0.68, 3, 3.6, t.trim);
		aisle(c, t, side * m.half, (side * t.wide) / 2, t.eaves + 0.7, m.bloom);
		windowAt(c, side * m.half * 0.3, 10.1, 0.02, [1.2, 1.5], t.trim, m.bloom);
	}
	balcony(c, m.half * 0.8, 5.75, 0, t.front === 'chalet' ? 0x8a5a34 : t.trim, m.bloom);
	nameBoard(c, t, m.board + 0.35, 0.36, m.half * 1.5, t.trim);
	garland(c, [-m.half, 5.4], [m.half, 5.4], 1.75, 7, 0.55, 0.19);
	crownOf(c, t, m);
	return c;
}
