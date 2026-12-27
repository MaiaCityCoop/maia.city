// The parts of the Regierung von Oberbayern: long wings, two stair towers, the corner pavilions and
// the middle with its gable, on which Justice stands between Faith and Wisdom.
import type { Clay, V2 } from '../kit/clay';
import { pediment, wheel } from '../kit/classic';
import { type Opening, surround, wall } from '../kit/openings';
import { figure, limb, lump, pinnacle } from '../kit/ornament';
import { box, cap, cornice, lathe, ledge, moulding, polygon } from '../kit/shapes';
import { BRONZE, dim, GOLD, OAK, PANES, skin } from '../kit/skins';
import { band } from './kit-fronts';
import { nave, OPEN, type Order, PALE, ROOF, ROSE, TERRA } from './kit-terracotta';
import { churchWall } from './kit-yonder';

const YARD = skin('plaster', 0xd9cdb6);
const LOW: Order = { low: 8.4, mid: 11.6, top: 20.4 };
const MAIN: Order = { low: 9, mid: 12.4, top: 22.6 };
const HIGH: Order = { low: 9, mid: 12.4, top: 25 };

type Plan = { x0: number; x1: number; front: number; back: number };

/** A flat or low roof behind the parapet, seen only from above. */
function lid(c: Clay, { x0, x1, front, back }: Plan, y: number, rise: number): void {
	const r = Math.min((x1 - x0) / 2, (front - back) / 2) * 0.8;
	const [a, b, m] = [front - 0.3, back + 0.1, (front + back) / 2];
	c.flat(
		[
			[x0, y, a],
			[x1, y, a],
			[x1 - r, y + rise, m],
			[x0 + r, y + rise, m]
		],
		ROOF
	);
	c.flat(
		[
			[x1, y, b],
			[x0, y, b],
			[x0 + r, y + rise, m],
			[x1 - r, y + rise, m]
		],
		ROOF
	);
	c.flat(
		[
			[x0, y, b],
			[x0, y, a],
			[x0 + r, y + rise, m]
		],
		ROOF
	);
	c.flat(
		[
			[x1, y, a],
			[x1, y, b],
			[x1 - r, y + rise, m]
		],
		ROOF
	);
}

/** The side towards the yards: plaster and plain windows of the years after the war. */
function backside(c: Clay, { x0, x1, back }: Plan, top: number, line?: [V2, V2]): void {
	const [from, to] = line ?? [
		[x1, back],
		[x0, back]
	];
	c.along(from, to, 0, (w) => {
		const n = Math.max(Math.round(w / 4.4), 1);
		const holes: Opening[] = [];
		for (let i = 0; i < n; i++)
			for (let y = 1.2; y + 2.4 < top; y += 3.7)
				holes.push({ x: ((i + 0.5) * w) / n, y, w: 1.5, h: 1.9, head: 'flat' });
		wall(c, [0, -1.5, w, top + 0.4], c.detail ? holes : [], YARD, { glass: PANES, thin: true });
	});
}

/** The bare flank of a part that stands higher or further out than its neighbour. */
function flank(c: Clay, a: V2, b: V2, y0: number, y1: number): void {
	c.along(a, b, 0, (w) => {
		wall(c, [0, y0, w, y1], [], TERRA);
		band(c, [0, w], y1 - 0.7, cornice(0.85, 0.95), PALE);
	});
}

export function wing(c: Clay, from: Plan & { axes: number; main: boolean }): void {
	const order = from.main ? MAIN : LOW;
	const { x0, x1, front } = from;
	c.along([x0, front], [x1, front], 0, (w) => nave(c, w, from.axes, order));
	backside(c, from, order.top);
	lid(c, from, order.top + 0.3, from.main ? 2.2 : 1.6);
	flank(c, [x1, front], [x1, from.back], 12, order.top);
	flank(c, [x0, from.back], [x0, front], 12, order.top);
}

/** The low block behind a stair tower, where the wings of the offices join on. */
export function joint(c: Clay, plan: Plan): void {
	const { x0, x1, front, back } = plan;
	backside(c, plan, MAIN.top);
	backside(c, plan, MAIN.top, [
		[x0, back],
		[x0, front]
	]);
	backside(c, plan, MAIN.top, [
		[x1, front],
		[x1, back]
	]);
	lid(c, plan, MAIN.top + 0.3, 1);
}

/** A corner pavilion: three axes to the forum and as many round the corner. */
export function corner(c: Clay, plan: Plan, east: boolean): void {
	const { x0, x1, front, back } = plan;
	const order = { ...MAIN, top: 23.4 };
	c.along([x0, front], [x1, front], 0, (w) => nave(c, w, 3, order));
	const deep = front - back;
	const outer = (w: number) => nave(c, w, Math.round(deep / 5.2), order);
	if (east) {
		c.along([x1, front], [x1, back], 0, outer);
		flank(c, [x0, back], [x0, front], -1.5, order.top);
	} else {
		c.along([x0, back], [x0, front], 0, outer);
		flank(c, [x1, front], [x1, back], -1.5, order.top);
	}
	backside(c, plan, order.top);
	lid(c, plan, order.top + 0.3, 2.4);
	for (const x of [x0 + 0.5, x1 - 0.5])
		if (c.detail) pinnacle(c, [x, order.top + 0.2, front - 0.4], 0.8, 4, PALE);
}

/** An eight-sided stair tower: slits that climb, an open gallery and a crown of small spires. */
export function stairs(c: Clay, x: number, z: number): void {
	const ring = polygon(8, 4.05, Math.PI / 8, x, z);
	const top = 28;
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 8]!, 0, (w) => {
			const seen = Math.sin(((i + 0.5) / 8) * Math.PI * 2) < 0.8;
			const slits: Opening[] = [2, 6.6, 11.2, 15.8].map((y) => ({
				x: w / 2,
				y: y + (i % 2),
				w: 0.95,
				h: 3,
				head: c.detail ? 'point' : 'flat'
			}));
			const lamp: Opening = { x: w / 2, y: 22.2, w: 1.5, h: 3.9, head: 'point' };
			const holes = seen ? [...slits, lamp] : [lamp];
			churchWall(c, [0, -1.5, w, top], holes, TERRA, {
				glass: dim(PANES, c.detail ? 1 : 0.5),
				deep: 0.45
			});
			if (c.detail) for (const o of holes) surround(c, o, 0.16, 0.14, PALE);
			box(c, [0, -1.5, 0], [0.5, top + 1.5, 0.5], PALE, 'down up');
			box(c, [w / 2, top + 0.2, -0.1], [w, 1, 0.22], c.detail ? OPEN : PALE, 'down', PALE);
		})
	);
	for (const [y, out] of [
		[8.6, 0.4],
		[12.1, 0.35],
		[21, 0.5],
		[top - 0.8, 0.75]
	] as const)
		if (c.detail || y > 20)
			moulding(c, ring, y, (c.detail ? cornice : ledge)(out, out * 1.4), PALE);
	cap(c, ring, top + 0.3, ROOF);
	const tips = c.detail ? ring : ring.filter((_, i) => i % 2);
	for (const [px, pz] of tips) pinnacle(c, [px, top, pz], 0.55, 3.4, PALE);
}

const FRONT: Plan = { x0: -10.4, x1: 10.4, front: 0, back: -24.8 };

/** The middle: five axes, the highest cornice, a gable with the arms and three bronze figures. */
export function middle(c: Clay): void {
	const { x0, x1, front, back } = FRONT;
	c.along([x0, front], [x1, front], 0, (w) => nave(c, w, 5, HIGH));
	c.at(x0, 0, front, 0, () => {
		for (const k of [1, 2, 3]) entrance(c, (k + 0.5) * ((x1 - x0) / 5), 2.83);
	});
	flank(c, [x1, front], [x1, back], 10, HIGH.top);
	flank(c, [x0, back], [x0, front], 10, HIGH.top);
	backside(c, FRONT, HIGH.top);
	lid(c, FRONT, HIGH.top + 0.3, 2.2);
	const y = HIGH.top + 1.2;
	c.at(0, 0, -0.35, 0, () => {
		box(c, [0, HIGH.top, -0.5], [12.6, 1.4, 1], TERRA, 'n down');
		pediment(c, [-6.3, 6.3], y, 2.5, PALE, { out: 0.45, field: TERRA, deep: 1.2, roof: ROOF });
		if (c.detail) wheel(c, [0, y + 0.95, 0.12], 0.8, 0.3, ROSE, 14);
		for (const s of [-1, 1]) {
			box(c, [s * 8.2, HIGH.top + 0.2, -0.3], [1.5, 1.7, 1.3], TERRA, 'down');
			virtue(c, s * 8.2, HIGH.top + 1.9, 2.5, s);
		}
		box(c, [0, y + 2.4, -0.35], [1.3, 0.9, 1.1], TERRA, 'down');
		virtue(c, 0, y + 3.3, 3.1, 0);
	});
}

/** Double doors of oak under the glass of the three middle arches, two steps, a lamp to each side. */
function entrance(c: Clay, x: number, w: number): void {
	if (!c.detail) return;
	for (const k of [0, 1])
		box(c, [x, -0.3 + k * 0.17, 0.1 - k * 0.3], [w + 0.9 - k * 0.5, 0.36, 1.3], PALE, 'n down');
	c.at(x, 0.2, -1.55, 0, () => {
		box(c, [0, 0, 0], [w, 2.75, 0.12], OAK, 'n');
		box(c, [0, 2.75, 0.03], [w, 0.24, 0.24], TERRA, 'n');
		for (const s of [-1, 1]) {
			box(c, [s * w * 0.25, 0.25, 0.08], [w * 0.36, 0.8, 0.06], dim(OAK, 0.75), 'n');
			box(c, [s * w * 0.25, 1.2, 0.08], [w * 0.36, 1.35, 0.06], dim(PANES, 0.5), 'n');
			box(c, [s * 0.1, 1.05, 0.12], [0.04, 0.4, 0.06], GOLD, 'n');
		}
	});
	for (const s of [-1, 1]) {
		const at = x + s * w * 0.72;
		limb(c, [at, 3.1, 0.3], [at, 3.35, 0.85], 0.03, IRON, 1);
		c.at(at, 2.6, 0.85, 0, () => {
			lathe(c, LAMP, LIT, { sides: 6, faces: true });
			lathe(c, HAT, IRON, { sides: 6, faces: true });
		});
	}
}
const IRON = skin('plain', 0x23221f);
const LIT = { ...PANES, tint: [2.4, 1.5, 0.75] as const };
const LAMP: V2[] = [
	[0.09, 0],
	[0.17, 0.5]
];
const HAT: V2[] = [
	[0.21, 0.5],
	[0.06, 0.68],
	[0.02, 0.8]
];

/** Justice with sword and scales in the middle, Faith with a cross, Wisdom with a book. */
function virtue(c: Clay, x: number, y: number, h: number, who: number): void {
	figure(c, [x, y, -0.3], h, BRONZE, who * -0.15);
	if (!c.detail) return;
	c.at(x, y, -0.3, 0, () => {
		if (who === 0) {
			limb(c, [-0.55, h * 0.45, 0.3], [-0.75, h * 1.1, 0.35], 0.045, GOLD, 0.5);
			limb(c, [0.35, h * 0.8, 0.5], [1, h * 0.8, 0.5], 0.03, GOLD, 1);
			for (const s of [0.38, 0.98]) lump(c, [s, h * 0.6, 0.5], [0.17, 0.05, 0.17], GOLD, 7);
		} else if (who < 0) {
			limb(c, [0.6, 0, 0.3], [0.6, h * 1.15, 0.3], 0.05, BRONZE, 1);
			limb(c, [0.25, h * 0.92, 0.3], [0.95, h * 0.92, 0.3], 0.05, BRONZE, 1);
		} else box(c, [0.2, h * 0.55, 0.5], [0.42, 0.52, 0.12], BRONZE, 'none');
	});
}
