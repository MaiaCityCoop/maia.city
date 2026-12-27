// The three works of red marble and bronze on the west front of the Residenz: two portals with
// lions beside them and Virtues lying on their gables, and the shrine of the Virgin of 1616, whose
// lamp has burned below her ever since.
import type { Clay, V2, V3 } from '../kit/clay';
import { entablature } from '../kit/classic';
import { outline, sheet, surround, wall } from '../kit/openings';
import { limb, lump } from '../kit/ornament';
import { box, cornice, lathe, ledge, moulding } from '../kit/shapes';
import { dim, GOLD, OAK, PANES, skin } from '../kit/skins';
import { lying, virgin } from './kit-bronze';
import { framed } from './kit-fronts';
import { lion } from './kit-lion';

const MARBLE = skin('ashlar', 0x85665e);
const POLISHED = skin('plain', 0x7d5c54);
/** Four hundred years old: brown where it is touched and green where it rains. */
const BRONZE = skin('plain', 0x625e4b);
const FLAME = { ...PANES, tint: [3, 0.9, 0.35] as const };

/** A square pier of alternating blocks, as the portals' columns are banded. */
function banded(c: Clay, x: number, y: number, w: number, h: number, out: number): void {
	box(c, [x, y, out / 2], [w, h, out], MARBLE, 'n down');
	if (!c.detail) return;
	const n = Math.round(h / 0.95);
	for (let i = 0; i < n; i += 2)
		box(
			c,
			[x, y + (i * h) / n, (out + 0.1) / 2],
			[w + 0.2, h / n - 0.04, out + 0.1],
			POLISHED,
			'n'
		);
	box(c, [x, y + h - 0.45, (out + 0.16) / 2], [w + 0.3, 0.45, out + 0.16], POLISHED, 'n');
}

/** Half a broken gable: a sloping beam that ends in a scroll before the middle. */
function halves(c: Clay, half: number, y: number, rise: number): void {
	for (const s of [-1, 1]) {
		const [a, b]: [V3, V3] = [
			[s * half, y + 0.18, 0.45],
			[s * half * 0.36, y + 0.18 + rise, 0.45]
		];
		const turn = Math.atan2(b[1] - a[1], Math.abs(b[0] - a[0]));
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const at = (u: number, v: number): V2 => [
			a[0] - s * (Math.cos(turn) * u + Math.sin(turn) * -v),
			a[1] + Math.sin(turn) * u + Math.cos(turn) * v
		];
		const ring = [at(-0.2, -0.18), at(l, -0.18), at(l, 0.26), at(-0.2, 0.26)];
		const front = (z: number): V3[] => ring.map(([x, h]) => [x, h, z]);
		c.flat(s > 0 ? front(0.85).reverse() : front(0.85), POLISHED);
		ring.forEach((p, i) => {
			const q = ring[(i + 1) % 4]!;
			const side: V3[] = [
				[p[0], p[1], 0],
				[q[0], q[1], 0],
				[q[0], q[1], 0.85],
				[p[0], p[1], 0.85]
			];
			c.flat(s > 0 ? side.reverse() : side, POLISHED);
		});
		lump(c, [b[0], b[1] + 0.05, 0.45], [0.3, 0.3, 0.42], POLISHED, 9);
	}
}

/** The crowned arms between the Virtues. */
function arms(c: Clay, y: number): void {
	box(c, [0, y, 0.3], [1.5, 0.7, 0.6], POLISHED, 'n');
	lump(c, [0, y + 1.6, 0.35], [0.82, 1.05, 0.28], POLISHED, 12);
	lump(c, [0, y + 1.6, 0.5], [0.6, 0.8, 0.2], BRONZE, 12);
	lump(c, [0, y + 2.75, 0.4], [0.5, 0.28, 0.3], GOLD, 9);
	lump(c, [0, y + 3.1, 0.4], [0.1, 0.12, 0.1], GOLD, 6);
}

/** What the skyline shows of it: a block of marble with a dark opening. */
function distant(c: Clay, x: number, [w, h]: V2, [wide, high, y]: V3): void {
	box(c, [x, 0, 0.4], [w, h, 0.8], MARBLE, 'n down');
	box(c, [x, y, 0.42], [wide, high, 0.82], dim(MARBLE, 0.3), 'n down');
}

/** One portal, its middle at `x`; `open` where the way leads through, else its gate is shut. */
export function portal(c: Clay, x: number, open: boolean): void {
	if (!c.detail) {
		distant(c, x, [7, 7.2], [3.4, 5.4, 0]);
		for (const s of [-1, 1]) lying(c, [x + s * 1.75, 7.2, 0.6], 2.1, 0.42, s < 0, BRONZE);
		return;
	}
	c.at(x, 0, 0, 0, () => {
		const door = { x: 0, y: 0, w: 3.4, h: 3.55, head: 'flat' as const };
		const arch = { x: 0, y: 3.8, w: 3.4, h: 1.7, head: 'round' as const };
		c.at(0, 0, 0.35, 0, () => {
			wall(c, [-2.9, -1.5, 2.9, 6.6], [{ ...door, fill: { through: true, deep: 0.35 } }], MARBLE);
			c.at(0, 0, 0.02, 0, () => sheet(c, outline(arch, c.detail), [], dim(BRONZE, 0.7)));
			surround(c, arch, 0.4, 0.16, POLISHED);
			if (!open) shut(c);
			if (c.detail) for (let i = -3; i <= 3; i++) ray(c, i);
		});
		for (const s of [-1, 1]) {
			c.flat(end(s * 2.9), MARBLE);
			box(c, [s * 2.45, -1.5, 0.6], [1.3, 2.6, 1.2], POLISHED, 'n down');
			banded(c, s * 2.45, 1.1, 0.85, 4.7, 0.85);
			beast(c, s);
			lying(c, [s * 1.75, 8.15, 0.6], 2.1, 0.42, s < 0, BRONZE);
		}
		entablature(c, [-3.1, 3.1], 5.8, 1.35, 0.55, POLISHED, 0.85);
		box(c, [0, 6.4, 0.45], [6.2, 0.75, 0.9], POLISHED, 'n');
		halves(c, 3.3, 7.15, 1.25);
		arms(c, 7.1);
	});
}

/** The gate of the northern portal, closed, and the two steps before it where the street falls. */
function shut(c: Clay): void {
	box(c, [0, 0, -0.3], [3.4, 3.55, 0.12], OAK, 'n');
	for (const s of [-1, 1]) {
		for (const [y, h] of [
			[0.25, 0.75],
			[1.2, 1.1],
			[2.5, 0.8]
		] as const)
			box(c, [s * 0.86, y, -0.23], [1.25, h, 0.06], dim(OAK, 0.8), 'n');
		lump(c, [s * 0.16, 1.45, -0.16], [0.07, 0.07, 0.07], GOLD, 7);
	}
	for (const k of [0, 1])
		box(c, [0, -1.5, 0.2 + k * 0.2], [3.4, 1.5 - k * 0.17, 1 + k * 0.4], MARBLE, 'n down');
}

const end = (x: number): V3[] => {
	const p: V3[] = [
		[x, -1.5, 0.35],
		[x, -1.5, 0],
		[x, 6.6, 0],
		[x, 6.6, 0.35]
	];
	return x > 0 ? p : p.reverse();
};

/** A bar of the fan of iron over the gate. */
function ray(c: Clay, i: number): void {
	const a = Math.PI / 2 + (i * Math.PI) / 8;
	limb(c, [0, 3.85, 0.08], [Math.cos(a) * 1.65, 3.85 + Math.sin(a) * 1.65, 0.08], 0.03, BRONZE, 1);
}

/** The lion on its high base, turned a little towards the gate. */
function beast(c: Clay, s: number): void {
	box(c, [s * 3.95, -1.5, 0.95], [1.15, 2.75, 1.7], MARBLE, 'n down');
	box(c, [s * 3.95, 1.25, 0.95], [1.35, 0.2, 1.9], POLISHED, 'n');
	lion(c, [s * 3.95, 1.45, 0.85], 1.75, s > 0 ? 1 : -1);
}

/** The Virgin's shrine: columns, a gable, her niche, the words below and the lamp. */
export function shrine(c: Clay, x: number): void {
	if (!c.detail) {
		distant(c, x, [4.6, 12.2], [2.1, 5.2, 5.4]);
		box(c, [x, 5.75, 0.9], [1, 3, 0.4], BRONZE, 'n down');
		return;
	}
	c.at(x, 0, 0, 0, () => {
		const niche = { x: 0, y: 5.4, w: 2.1, h: 5.2, head: 'round' as const };
		c.at(0, 0, 0.1, 0, () =>
			wall(
				c,
				[-2.2, 1, 2.2, 11.6],
				[{ ...niche, fill: { deep: 0.9, glass: dim(POLISHED, 0.5) } }],
				MARBLE
			)
		);
		c.at(0, 0, 0.1, 0, () => surround(c, niche, 0.32, 0.18, POLISHED));
		for (const s of [-1, 1]) {
			box(c, [s * 1.75, 3.9, 0.35], [0.8, 1.3, 0.7], MARBLE, 'n');
			c.at(s * 1.75, 5.2, 0.38, 0, () => lathe(c, column, POLISHED, { sides: c.detail ? 12 : 4 }));
		}
		entablature(c, [-2.3, 2.3], 10.7, 1, 0.45, POLISHED, 0.75);
		halves(c, 2.4, 11.6, 0.9);
		moulding(c, base, 3.4, cornice(0.35, 0.5), POLISHED, false);
		box(c, [0, 1.95, 0.12], [2.9, 1.42, 0.24], POLISHED, 'n');
		box(c, [0, 2.08, 0.16], [2.6, 1.16, 0.24], skin('plain', 0x26241f), 'n');
		framed(c, [-1.24, 2.14, 1.24, 3.18], 0.035, GOLD, 0.285);
		moulding(c, base, 1.4, ledge(0.25, 0.4), POLISHED, false);
		virgin(c, [0, 5.75, 0.1], 3, BRONZE);
		lantern(c);
	});
}
const base: V2[] = [
	[-2.25, 0],
	[-2.25, 0.5],
	[2.25, 0.5],
	[2.25, 0]
];
const column: V2[] = [
	[0.34, 0],
	[0.34, 0.18],
	[0.27, 0.3],
	[0.27, 1.8],
	[0.235, 5],
	[0.34, 5.35],
	[0.34, 5.5]
];

function lantern(c: Clay): void {
	if (!c.detail) return;
	limb(c, [0, 4.75, 0.4], [0, 4.85, 1.25], 0.035, BRONZE, 1);
	limb(c, [0, 4.85, 1.25], [0, 4.6, 1.25], 0.02, BRONZE, 1);
	c.at(0, 3.75, 1.25, 0, () => {
		lathe(
			c,
			[
				[0.05, 0],
				[0.17, 0.12],
				[0.2, 0.6],
				[0.06, 0.86]
			],
			FLAME,
			{ sides: 6, faces: true }
		);
	});
}
