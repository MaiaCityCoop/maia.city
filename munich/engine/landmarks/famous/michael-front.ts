// The gable front of Sankt Michael on Neuhauser Strasse: two portals of red marble with the archangel
// in bronze between them, two rows of six dukes in niches, three emperors above, Christ on top.
import type { Clay, V2, V3 } from '../kit/clay';
import { wheel } from '../kit/classic';
import { finial, limb, lump } from '../kit/ornament';
import { box, cornice, ledge } from '../kit/shapes';
import { BRONZE, dim, LEAD, OAK, skin } from '../kit/skins';
import { cutout } from './kit-far';
import { frame, type Hole, oblong, pier, pierced, run, sweep } from './kit-neuhauser';
import { leaves, plinth } from './kit-neuhauser-fit';
import { statue } from './kit-statue';

export const PLASTER = skin('plaster', 0xd9d1bd);
export const STONE = skin('plain', 0xbfb59f);
const FIGURE = skin('plain', 0xb9ae98);
const RED = skin('plaster', 0x9c5546);
const MARBLE = skin('plain', 0x8a675c);
/** Metres over the pavement: the three floors of the front, the tip of its gable, the roof. */
const FLOORS = [0, 10.4, 17.6, 23.4] as const;
export const EAVES = 22.4;
export const RIDGE = 37.5;

/** A round-headed niche with its red back, and somebody of stone in it. */
function niche(c: Clay, x: number, y: number, h: number): Hole {
	const glass = dim(RED, c.detail ? 1 : 0.4);
	return { x, y, w: h * 0.44, h, head: 'round', sash: { glass, deep: 0.75 } };
}
function figures(c: Clay, niches: readonly Hole[], arms = 0): void {
	niches.forEach((o, i) => {
		if (!c.detail) {
			cutout(c, [o.x, o.y + 0.05, 0.12], o.h * 0.88, FIGURE, 1.35);
			return;
		}
		frame(c, o, 0.2, 0.1, STONE);
		box(c, [o.x, o.y - 0.38, 0.14], [o.w + 0.5, 0.36, 0.42], STONE, 'n');
		const lean = i % 2 ? 1 : -1;
		const pose = {
			lean,
			arms: ((i + arms) % 3) as 0 | 1 | 2,
			turn: (i % 3) * 0.2 - 0.2,
			stout: 1.15
		};
		statue(c, [o.x, o.y + 0.05, -0.12], o.h * 0.78, FIGURE, pose as Parameters<typeof statue>[4]);
	});
}

const window = (x: number, y: number, w: number, h: number): Hole => ({
	...{ x, y, w, h, head: 'round' as const },
	sash: { glass: LEAD, deep: 0.7 }
});

function floor(c: Clay, w: number, k: 1 | 2): void {
	const [y0, y1] = [FLOORS[k], FLOORS[k + 1]!];
	const h = y1 - y0;
	const mid = w / 2;
	const lights = [-10.6, 0, 10.6].map((d) => window(mid + d, y0 + 1.5, 2.5, h * 0.6));
	const niches = [-14.1, -7.06, -3.53, 3.53, 7.06, 14.1].map((d) =>
		niche(c, mid + d, y0 + 1.7, h * 0.52)
	);
	pierced(c, oblong(0, y0, w, y1), [...lights, ...niches], PLASTER);
	for (const o of lights) frame(c, o, 0.35, 0.16, STONE);
	figures(c, niches, k);
	for (const d of [-16.5, -12.3, -8.9, -5.3, -1.95, 1.95, 5.3, 8.9, 12.3, 16.5])
		pier(c, mid + d, y0 + 0.4, 0.75, h - 1.5, 0.2, STONE, true);
	run(c, 0, w, y0 + 0.2, ledge(0.18, 0.3), STONE, 0.05);
	run(c, 0, w, y1 - 0.9, cornice(0.75, 0.9), STONE, 0.12);
}

/** A doorway of red marble: two half columns, a beam and a broken gable around a round arch. */
function portal(c: Clay, x: number): void {
	const door: Hole = { x, y: 0.3, w: 2.7, h: 5.2, head: 'round' };
	frame(c, door, 0.4, 0.4, MARBLE, false);
	for (const s of [-1, 1]) {
		box(c, [x + s * 2.3, 0, 0.35], [1, 1.5, 0.7], MARBLE, 'n down');
		pier(c, x + s * 2.3, 1.5, 0.72, 4.9, 0.5, MARBLE, true);
		box(c, [x + s * 2.3, 6.4, 0.35], [1.1, 0.5, 0.7], MARBLE, 'n');
	}
	run(c, x - 3, x + 3, 6.7, cornice(0.4, 0.8), MARBLE, 0.4);
	for (const s of [-1, 1])
		c.flat(
			(
				[
					[x + s * 3.2, 7.5, 0.5],
					[x + s * 3.2, 7.75, 0.5],
					[x + s * 0.9, 8.8, 0.5],
					[x + s * 0.9, 7.5, 0.5]
				] as V3[]
			)[s > 0 ? 'slice' : 'reverse'](),
			MARBLE
		);
	// A tablet between the arch and the beam, and the keystone under it.
	box(c, [x, 6.05, 0.1], [3.4, 0.62, 0.2], STONE, 'n');
	box(c, [x, 5.2, 0.25], [0.42, 0.9, 0.5], dim(MARBLE, 1.2), 'n');
	box(c, [x, 7.5, 0.25], [1.3, 1.7, 0.5], STONE, 'n');
	for (let i = 0; i < 2; i++)
		box(
			c,
			[x, -0.2 + i * 0.15, 0.9 - i * 0.3],
			[5.6 - i * 0.5, 0.35, 1.8 - i * 0.6],
			STONE,
			'n down'
		);
}

/** Hubert Gerhard's bronze: the archangel with his lance over the fallen one. */
function archangel(c: Clay, x: number, y: number): void {
	box(c, [x, y - 1.3, 0.35], [2.9, 1.3, 1.3], MARBLE, 'n');
	statue(c, [x, y + 0.9, 0.35], 2.9, BRONZE, { arms: 1, stout: 1.05 });
	if (!c.detail) return;
	for (const s of [-1, 1]) {
		const wing: V3[] = [
			[x + s * 0.2, y + 2.4, 0.1],
			[x + s * 1.25, y + 3.1, -0.15],
			[x + s * 1.35, y + 4.2, -0.25],
			[x + s * 0.35, y + 3.3, 0.05]
		];
		c.flat(wing, BRONZE);
		c.flat([...wing].reverse(), BRONZE);
	}
	limb(c, [x - 0.9, y + 4.2, 0.9], [x + 0.75, y + 0.5, 0.95], 0.045, BRONZE, 1);
	// The fallen one lies on his back under the angel's foot: trunk, head, an arm, legs and a tail.
	const down = (...p: [V3, V3, number, number][]) => {
		for (const [a, b, r, thin] of p)
			limb(c, [x + a[0], y + a[1], a[2]], [x + b[0], y + b[1], b[2]], r, BRONZE, thin);
	};
	down(
		[[-0.55, 0.42, 0.5], [0.45, 0.72, 0.6], 0.3, 1.15],
		[[0.45, 0.72, 0.6], [0.85, 0.85, 0.7], 0.14, 0.9],
		[[0.35, 0.75, 0.75], [0.95, 0.3, 1.05], 0.11, 0.7],
		[[-0.5, 0.4, 0.6], [-1.05, 0.75, 0.85], 0.17, 0.75],
		[[-1.05, 0.75, 0.85], [-1.3, 0.1, 0.95], 0.12, 0.6],
		[[-0.5, 0.35, 0.35], [-1.25, 0.35, 0.3], 0.16, 0.6],
		[[-1.25, 0.35, 0.3], [-1.42, 1.15, 0.2], 0.09, 0.3]
	);
	lump(c, [x + 0.86, y + 0.9, 0.72], [0.19, 0.22, 0.19], BRONZE, 8);
	lump(c, [x - 0.05, y + 0.55, 0.55], [0.62, 0.27, 0.32], BRONZE, 9);
}

function ground(c: Clay, w: number): void {
	const mid = w / 2;
	const doors = [-5.45, 5.45].map(
		(d): Hole => ({
			x: mid + d,
			y: 0.3,
			w: 2.7,
			h: 5.2,
			head: 'round',
			sash: { glass: OAK, deep: 0.9 }
		})
	);
	const angel: Hole = {
		x: mid,
		y: 2.6,
		w: 3.1,
		h: 6.2,
		head: 'round',
		sash: { glass: dim(MARBLE, 0.7), deep: 1.1 }
	};
	const lights = [-12.9, 12.9].map((d) => window(mid + d, 3.2, 2.6, 5));
	pierced(c, oblong(0, -1.5, w, FLOORS[1]), [...doors, angel, ...lights], PLASTER);
	for (const o of lights) frame(c, o, 0.35, 0.16, STONE);
	frame(c, angel, 0.4, 0.3, MARBLE);
	archangel(c, mid, 2.9);
	for (const o of doors) {
		portal(c, o.x);
		leaves(c, o, 0.9, OAK);
	}
	for (const d of [-16.5, -15, -10.6, -9.2, 9.2, 10.6, 15, 16.5])
		pier(c, mid + d, 0, 0.95, 9.2, 0.28, STONE, true);
	plinth(c, w, 0.9, 0.24, dim(STONE, 0.85), doors);
	run(c, 0, w, FLOORS[1] - 1.1, cornice(0.85, 1.1), STONE, 0.15);
}

/** The gable: three steps that sweep in, each with its row of figures and windows. */
function gable(c: Clay, w: number): void {
	const mid = w / 2;
	const y = FLOORS[3];
	const first = [-5.6, 0, 5.6].map((d) => niche(c, mid + d, y + 1.5, 3.4));
	const lights = [-9.1, 9.1].map((d) => window(mid + d, y + 1.4, 1.1, 1.9));
	sweep(c, mid, [y, y + 6.2], [w / 2, 9.2], [...first, ...lights], PLASTER, STONE);
	figures(c, first, 1);
	run(c, mid - 9.4, mid + 9.4, y + 5.6, cornice(0.6, 0.7), STONE, 0.1);
	const round = window(mid, y + 7.6, 2.2, 3);
	sweep(c, mid, [y + 6.2, y + 11.6], [8.8, 4.4], [round], PLASTER, STONE);
	frame(c, round, 0.3, 0.15, STONE);
	run(c, mid - 4.6, mid + 4.6, y + 11, cornice(0.5, 0.6), STONE, 0.1);
	const top = niche(c, mid, y + 12.3, 3);
	sweep(c, mid, [y + 11.6, y + 16], [3.8, 1.5], [top], PLASTER, STONE);
	figures(c, [top]);
	run(c, mid - 1.9, mid + 1.9, y + 15.8, cornice(0.4, 0.5), STONE, 0.1);
	finial(c, [mid, y + 16.3, -0.4], 0.35, 2);
	// The curls that end every sweep.
	if (!c.detail) return;
	for (const [half, up, r] of [
		[w / 2 - 0.9, 0.62, 0.62],
		[8.2, 6.75, 0.5],
		[3.4, 12, 0.36]
	] as const)
		for (const s of [1, -1]) wheel(c, [mid + s * half, y + up, -0.4], r, 1.3, STONE, 14);
}

export function front(c: Clay, w: number): void {
	ground(c, w);
	floor(c, w, 1);
	floor(c, w, 2);
	gable(c, w);
	const side: V2[] = oblong(0, -1.5, 0.85, FLOORS[3]);
	c.along([w, 0], [w, -0.85], 0, () => pierced(c, side, [], PLASTER));
	c.along([0, -0.85], [0, 0], 0, () => pierced(c, side, [], PLASTER));
}
