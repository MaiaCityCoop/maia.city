// The Monopteros, 1836, by Leo von Klenze: ten Ionic columns in a ring under a flat copper dome,
// on a hill heaped up for it. Ring, columns and heights are the map's.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { wheel } from '../../landmarks/kit/classic';
import { limb, lump } from '../../landmarks/kit/ornament';
import { box, cap, lathe, moulding } from '../../landmarks/kit/shapes';
import { COPPER, dim, type Skin, skin } from '../../landmarks/kit/skins';
import type { Model } from '../../landmarks/models/model';
import { HILL } from '../hill';
import { altar, slabs } from './altar';
import { round } from './kit';

const LIME = skin('plain', 0xd2c8b0);
const RED = skin('plain', 0x9c5a41);
const [RING, HIGH, FLOOR] = [4.93, 9.6, 1.25];
/** The round stair: its floor's height and edge, and how high and deep each of the steps is. */
export const STEPS = { floor: FLOOR, edge: 5.6, n: 3, rise: FLOOR / 4, tread: 0.38 } as const;
export const COLUMNS = { n: 10, ring: RING, turn: (14 * Math.PI) / 180, r: 0.45 } as const;

const BLUE = skin('plain', 0x7296b3);
const OCHRE = skin('plain', 0xc79a4a);
/** Lower and upper radius of a shaft, and the heights between which it is fluted. */
const [THICK, LOW, UP] = [0.43, 0.62, HIGH - 0.72];
const swell = (y: number) => THICK * (1 - 0.15 * ((y - LOW) / (UP - LOW)) ** 1.6);

/** Twenty hollows round the shaft with a sharp edge between each two. */
function flutes(c: Clay): void {
	const [n, cut, rows] = [20, 4, 5];
	const at = (k: number, y: number): V3 => {
		const a = (k / (n * cut)) * Math.PI * 2;
		const t = (k % cut) / cut;
		// Half a circle pressed into the stone, run out at both ends of the shaft.
		const ends = Math.min((y - LOW) / 0.12, (UP - y) / 0.12, 1);
		const r = swell(y) - 0.042 * Math.sqrt(1 - (t * 2 - 1) ** 2) * Math.max(ends, 0);
		return [Math.cos(a) * r, y, Math.sin(a) * r];
	};
	const normal = (k: number, t: number): V3 => {
		const a = ((k + t) / (n * cut)) * Math.PI * 2;
		const inner = ((k % cut) + t) / cut;
		const turn = a - (inner - 0.5) * 2.1;
		return [Math.cos(turn), 0, Math.sin(turn)];
	};
	const ys = [
		LOW,
		LOW + 0.12,
		...Array.from({ length: rows }, (_, i) => LOW + 0.12 + ((UP - LOW - 0.24) * (i + 1)) / rows),
		UP
	];
	for (let k = 0; k < n * cut; k++) {
		// Dark at the bottom of a hollow: little sky reaches there.
		const dark = (j: number) => (j % cut === 2 ? 0.66 : j % cut ? 0.8 : 1);
		for (let i = 0; i + 1 < ys.length; i++) {
			const [y0, y1] = [ys[i]!, ys[i + 1]!];
			c.flat([at(k + 1, y0), at(k, y0), at(k, y1), at(k + 1, y1)], LIME, {
				normals: [normal(k, 1), normal(k, 0), normal(k, 0), normal(k, 1)],
				shade: [dark(k + 1), dark(k), dark(k), dark(k + 1)]
			});
		}
	}
}

/** A scroll as a raised line that winds inwards two and a half times to its eye. */
function scroll(c: Clay, x: number, y: number, z: number, way: number): void {
	const [turns, n] = [2.4, 34];
	const spot = (i: number): V3 => {
		const t = i / n;
		const a = Math.PI / 2 - way * t * turns * Math.PI * 2;
		const r = 0.25 * (1 - t) ** 1.15 + 0.03;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
	};
	for (let i = 0; i < n; i++)
		limb(c, spot(i), spot(i + 1), 0.021 * (1 - (0.5 * i) / n), LIME, 1, 4);
	wheel(c, [x, y, z - 0.02], 0.05, 0.06, LIME, 8);
}

/** Two bolsters side by side with scrolls on their ends, eggs between them, a thin slab on top. */
function capital(c: Clay): void {
	const y = HIGH - 0.48;
	lathe(
		c,
		[
			[THICK * 0.86, UP],
			[THICK * 0.95, UP + 0.05],
			[THICK * 0.88, UP + 0.09],
			[THICK * 1.12, UP + 0.26]
		],
		LIME,
		{ sides: 24 }
	);
	for (let k = 0; k < 16; k++) {
		const a = (k / 16) * Math.PI * 2;
		lump(c, [Math.cos(a) * 0.43, UP + 0.18, Math.sin(a) * 0.43], [0.05, 0.075, 0.05], LIME, 6);
	}
	for (const s of [-1, 1]) {
		bolster(c, s * 0.47, y);
		for (const f of [-1, 1])
			c.at(0, 0, 0, f > 0 ? 0 : Math.PI, () => scroll(c, s * 0.47, y, 0.475, s));
	}
	for (const f of [-1, 1]) {
		box(c, [0, y + 0.2, f * 0.45], [0.96, 0.07, 0.07], LIME, 'none');
		box(c, [0, y + 0.02, f * 0.42], [0.9, 0.19, 0.05], dim(LIME, 0.85), 'none');
	}
	box(c, [0, HIGH - 0.21, 0], [1.02, 0.08, 1.02], dim(LIME, 0.9), 'none');
	box(c, [0, HIGH - 0.13, 0], [1.12, 0.13, 1.12], LIME, 'none');
}
/** A bolster: drawn in at its middle like a rolled cushion, its axis along z. */
function bolster(c: Clay, x: number, y: number): void {
	const parts = 8;
	const r = (t: number) => 0.255 - 0.075 * Math.sin(t * Math.PI) ** 0.6;
	for (let i = 0; i < parts; i++) {
		const [t0, t1] = [i / parts, (i + 1) / parts];
		for (let k = 0; k < 14; k++) {
			const at = (j: number, t: number): V3 => {
				const a = (j / 14) * Math.PI * 2;
				return [x + Math.cos(a) * r(t), y + Math.sin(a) * r(t), -0.47 + 0.94 * t];
			};
			c.flat([at(k + 1, t1), at(k, t1), at(k, t0), at(k + 1, t0)], LIME);
		}
	}
	for (const f of [-1, 1]) wheel(c, [x, y, f * 0.462], 0.25, 0.02, dim(LIME, 0.8), 18);
}

/** Base, shaft and capital; from far away a plain post with a slab. */
function ionic(c: Clay): void {
	const foot: V2[] = [
		[THICK * 1.42, 0],
		[THICK * 1.42, 0.12],
		[THICK * 1.36, 0.14],
		[THICK * 1.42, 0.2],
		[THICK * 1.36, 0.27],
		[THICK * 1.14, 0.31],
		[THICK * 1.16, 0.38],
		[THICK * 1.27, 0.44],
		[THICK * 1.2, 0.51],
		[THICK * 1.02, 0.55],
		[THICK, LOW]
	];
	if (c.detail) {
		lathe(c, foot, LIME, { sides: 28 });
		flutes(c);
		capital(c);
		return;
	}
	const [r, high] = [THICK, HIGH];
	const shaft: V2[] = [
		[r * 1.42, 0],
		[r * 1.3, 0.32],
		[r, 0.6],
		[r * 0.97, high * 0.45],
		[r * 0.84, high - 0.7],
		[r * 1.15, high - 0.5]
	];
	lathe(c, shaft, LIME, { sides: 8 });
	box(c, [0, high - 0.5, 0], [1.16, 0.5, 1], LIME, 'down');
}

/** The steps, the floor and the ten columns on it. */
function floorAndColumns(c: Clay): void {
	const { edge, n, rise, tread } = STEPS;
	const floor = round(0, 0, edge, 60);
	// Close by the floor is laid of slabs, and this is the dark in their joints.
	cap(c, floor, c.detail ? FLOOR - 0.005 : FLOOR, c.detail ? dim(LIME, 0.42) : LIME);
	if (c.detail) slabs(c, FLOOR, edge);
	for (let i = 0; i <= n; i++) {
		const out = i * tread;
		moulding(
			c,
			floor,
			FLOOR - (i + 1) * rise,
			[
				[out - 0.02, i === n ? -1.2 : 0],
				[out - 0.02, rise - 0.07],
				[out, rise - 0.05],
				[out, rise - 0.015],
				[out - 0.015, rise],
				...(i ? ([[out - tread - 0.02, rise]] as V2[]) : [])
			],
			dim(LIME, 1 - (i % 2) * 0.04)
		);
	}
	for (let k = 0; k < COLUMNS.n; k++) {
		const a = COLUMNS.turn + (k / COLUMNS.n) * Math.PI * 2;
		c.at(Math.cos(a) * RING, FLOOR, Math.sin(a) * RING, a - Math.PI / 2, () => ionic(c));
	}
}

/** The ring of stone the columns carry, with its painted band. */
function beamRing(c: Clay, top: number, sides: number): void {
	const beam: V2[] = [
		[4.45, top],
		[5.4, top],
		[5.4, top + 0.62],
		[5.46, top + 0.66],
		[5.36, top + 0.72],
		[5.36, top + 1.3],
		[5.95, top + 1.55],
		[6.05, top + 1.8],
		[5.8, top + 1.95]
	];
	lathe(c, beam, LIME, { sides });
	// Painted band, as Klenze wanted his Greeks: red ground behind the ornament.
	lathe(
		c,
		[
			[5.375, top + 0.8],
			[5.375, top + 1.2]
		],
		RED,
		{ sides }
	);
	lathe(
		c,
		[
			[4.45, top + 1.4],
			[4.45, top]
		],
		dim(LIME, 0.75),
		{ sides }
	);
}

/** What only somebody below it sees: blocks under the cornice, palmettes on the red band. */
function ornament(c: Clay, top: number): void {
	const blocks = 96;
	for (let k = 0; k < blocks; k++) {
		const a = ((k + 0.5) / blocks) * Math.PI * 2;
		c.at(Math.cos(a) * 5.46, top + 1.3, Math.sin(a) * 5.46, a - Math.PI / 2, () =>
			box(c, [0, 0, 0], [0.2, 0.13, 0.22], LIME, 'up n')
		);
	}
	for (let k = 0; k < 60; k++) {
		const a = (k / 60) * Math.PI * 2;
		c.at(Math.cos(a) * 5.385, top + 0.84, Math.sin(a) * 5.385, a - Math.PI / 2, () => {
			const leaf = (turn: number, high: number, paint: Skin) => {
				const [s, u] = [Math.sin(turn) * high, Math.cos(turn) * high];
				const [px, py] = [Math.cos(turn) * 0.028, -Math.sin(turn) * 0.028];
				c.flat(
					[
						[0, 0, 0.008],
						[s * 0.6 + px, u * 0.6 + py, 0.008],
						[s, u, 0.008],
						[s * 0.6 - px, u * 0.6 - py, 0.008]
					],
					paint
				);
			};
			for (const i of [-2, -1, 0, 1, 2])
				leaf(
					i * 0.5,
					k % 2 ? 0.2 - 0.03 * Math.abs(i) : 0.3 - 0.05 * Math.abs(i),
					k % 2 ? BLUE : OCHRE
				);
		});
	}
}

/** Painted coffers in the shell: ochre frames, blue ground, a gilt knob in each. */
function coffers(c: Clay, top: number): void {
	const [n, rows] = [20, 4];
	const shell = (q: number): V2 => {
		const line: V2[] = [
			[4.45, 1.4],
			[4, 2.3],
			[2.6, 3.1],
			[0, 3.6]
		];
		const at = q * 3;
		const i = Math.min(Math.floor(at), 2);
		const [a, b] = [line[i]!, line[i + 1]!];
		return [a[0] + (b[0] - a[0]) * (at - i), a[1] + (b[1] - a[1]) * (at - i)];
	};
	for (let row = 0; row < rows; row++)
		for (let k = 0; k < n; k++) {
			const [q0, q1] = [0.05 + row * 0.2, 0.22 + row * 0.2];
			const plate = (less: number, down: number, paint: Skin) => {
				const [t0, t1] = [q0 + less * 0.028, q1 - less * 0.028];
				const p = (q: number, u: number): V3 => {
					const [r, y] = shell(q);
					const a = ((k + 0.5 + u * (0.44 - less * 0.14)) / n) * Math.PI * 2;
					return [Math.cos(a) * (r - down * 0.7), top + y - down, Math.sin(a) * (r - down * 0.7)];
				};
				c.flat([p(t1, 1), p(t1, -1), p(t0, -1), p(t0, 1)], paint);
			};
			plate(0, 0.03, OCHRE);
			// The smaller a flat plate, the closer it keeps to the round shell: it needs more lift.
			plate(1, 0.075, BLUE);
			plate(2.3, 0.115, OCHRE);
		}
}

/** The copper dome with its cone, and the shell one sees from below. */
function domeOver(c: Clay, top: number, sides: number): void {
	const dome: V2[] = [
		[5.8, top + 1.95],
		[5.3, top + 2.05],
		[4.9, top + 2.7],
		[4, top + 3.5],
		[2.6, top + 4.15],
		[1.1, top + 4.5],
		[0, top + 4.55]
	];
	lathe(c, dome, COPPER, { sides });
	// From below one sees a coffered shell and not the sky.
	lathe(
		c,
		[
			[0, top + 3.6],
			[2.6, top + 3.1],
			[4, top + 2.3],
			[4.45, top + 1.4]
		],
		skin('plain', 0xf2ead6),
		{ sides }
	);
	const cone: V2[] = [
		[0.5, top + 4.5],
		[0.34, top + 4.75],
		[0.42, top + 5],
		[0.3, top + 5.5],
		[0, top + 5.8]
	];
	lathe(c, cone, COPPER, { sides: 8 });
}

export const monopteros: Model = {
	name: 'Monopteros',
	at: HILL.at as V2,
	reach: 7.5,
	near: 170,
	make(c, ground) {
		const y = ground(...HILL.at) + HILL.high;
		c.flood = { ground: y, reach: 26, level: 0.95 };
		c.at(HILL.at[0], y, HILL.at[1], 0, () => {
			floorAndColumns(c);
			const sides = c.detail ? 60 : 20;
			beamRing(c, FLOOR + HIGH, sides);
			domeOver(c, FLOOR + HIGH, sides);
			if (c.detail) {
				ornament(c, FLOOR + HIGH);
				coffers(c, FLOOR + HIGH);
			}
			altar(c, FLOOR);
		});
	}
};
