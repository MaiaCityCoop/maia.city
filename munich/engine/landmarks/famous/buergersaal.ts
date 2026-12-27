// The Bürgersaal, 1709-1710 by Viscardi: a hall of prayer in two floors, one over the other, behind
// a baroque front of old rose and white. Two flights of stairs lead up to its portal. Metres along
// the front from west (x 0) to east (x 18), z out over Neuhauser Strasse.
import type { Clay, V2, V3 } from '../kit/clay';
import { railing } from '../kit/classic';
import type { Opening } from '../kit/openings';
import { finial, lump } from '../kit/ornament';
import { box, cornice, gable, ledge, prism, rectangle } from '../kit/shapes';
import { dim, GOLD, LEAD, OAK, type Skin, skin } from '../kit/skins';
import type { Famous } from '.';
import { cutout } from './kit-far';
import { frame, type Hole, oblong, pier, pierced, run } from './kit-neuhauser';
import { leaves } from './kit-neuhauser-fit';
import { statue } from './kit-statue';

const ROSE = skin('plaster', 0xb78674);
const WHITE = skin('plaster', 0xcdc3b0);
const TRIM = skin('plain', 0xc7bca6);
/** The great mouldings have weathered more than the piers. */
const BEAM = skin('plain', 0xb5a993);
const SOCKLE = skin('ashlar', 0xa79c8a);
const IRON = skin('plain', 0x23252a);
const NEEDLE = skin('copper', 0x3f4844);
const TILES = skin('tiles', 0x8b5545);
const GREEN = skin('copper', 0x9cbdab);
/** The floors of the front, its eaves, the tip of the gable, and the ridge behind. */
const UP = { floor: 8.7, eaves: 18.3, tip: 23.7, ridge: 24.6 };
const W = 18.03;
const DEEP = -47.9;
const [BAYS, MID] = [[4.05, W / 2, W - 4.05], W / 2];
/** Where the white piers stand, in pairs. */
const PIERS = [0.8, 2.05, 6.05, 7.2, W - 7.2, W - 6.05, W - 2.05, W - 0.8];

function lower(c: Clay): void {
	const door: Hole = {
		x: MID,
		y: 2.1,
		w: 2.1,
		h: 4.1,
		head: 'round',
		sash: { glass: OAK, deep: 0.7 }
	};
	const down: Hole = {
		x: MID,
		y: -0.2,
		w: 1.5,
		h: 1.9,
		head: 'flat',
		sash: { glass: OAK, deep: 0.7 }
	};
	const lights = [BAYS[0]!, BAYS[2]!].map(
		(x): Hole => ({ x, y: 2.5, w: 1.7, h: 3.6, head: 'round', sash: { glass: LEAD, deep: 0.45 } })
	);
	pierced(c, oblong(0, -1.5, W, UP.floor), [down, door, ...lights], ROSE);
	for (const o of lights) framed(c, o);
	leaves(c, door, 0.7, OAK);
	for (const x of PIERS) {
		box(c, [x, -1, 0.24], [1.15, 2.6, 0.48], SOCKLE, 'n down');
		pier(c, x, 1.6, 0.85, 5.6, 0.34, TRIM, true);
	}
	for (const s of [-1, 1]) pier(c, MID + s * 1.55, 2.1, 0.45, 4.2, 0.5, TRIM, true);
	run(c, MID - 2, MID + 2, 6.35, cornice(0.4, 0.5), TRIM, 0.4);
	box(c, [W / 2, UP.floor - 1.3, 0.16], [W, 0.6, 0.32], BEAM, 'n up');
	run(c, 0, W, UP.floor - 1.5, ledge(0.2, 0.4), BEAM, 0.3);
	run(c, 0, W, UP.floor - 0.75, cornice(0.7, 0.8), BEAM, 0.3);
	stair(c);
}

const framed = (c: Clay, o: Opening) => {
	frame(c, o, 0.28, 0.14, TRIM, true, true);
	if (c.detail)
		run(c, o.x - o.w / 2 - 0.45, o.x + o.w / 2 + 0.45, o.y + o.h + 0.45, ledge(0.3, 0.35), TRIM);
};

/** Two flights along the wall that meet before the portal; the door to the lower church is below. */
function stair(c: Clay): void {
	const [high, steps] = [2.1, 13];
	const [half, run2, out] = [1.7, 4.6, 1.9];
	box(c, [MID, -1.5, out / 2], [half * 2, high + 1.5, out], SOCKLE, 'n down s');
	// The arch under the landing.
	c.at(0, 0, out, 0, () => {
		const arch: Hole = {
			x: MID,
			y: -0.5,
			w: 1.5,
			h: 2.1,
			head: 'low',
			sash: { through: true, deep: out }
		};
		pierced(c, oblong(MID - half, -1.5, MID + half, high), [arch], SOCKLE);
	});
	for (const s of [-1, 1]) {
		for (let i = 0; i < (c.detail ? steps : 3); i++) {
			const n = c.detail ? steps : 3;
			const w = run2 / n;
			const h = (high * (n - i)) / (n + 1);
			box(
				c,
				[MID + s * (half + (i + 0.5) * w), -1.5, out / 2],
				[w + 0.01, h + 1.5, out],
				SOCKLE,
				'n down'
			);
		}
		if (!c.detail) continue;
		c.at(MID + s * half, high, out - 0.08, 0, () => rail(c, s, run2, high));
	}
	c.at(MID - half, high, out - 0.08, 0, () => railing(c, half * 2, 0, 0.95, IRON));
}

/** The handrail down one flight. */
function rail(c: Clay, s: number, wide: number, high: number): void {
	const n = 16;
	for (let i = 0; i < n; i++) {
		const [t, u] = [i / n, (i + 1) / n];
		const at = (k: number): V2 => [s * wide * k, -high * k * 0.95];
		const [[ax, ay], [bx, by]] = [at(t), at(u)];
		box(c, [ax, ay, 0], [0.03, 0.95, 0.03], IRON, 'up down');
		for (const y of [0.12, 0.95]) {
			const p: V3[] = [
				[ax, ay + y, 0.03],
				[bx, by + y, 0.03],
				[bx, by + y + 0.06, 0.03],
				[ax, ay + y + 0.06, 0.03]
			];
			c.flat(s > 0 ? p : p.reverse(), IRON);
			const q: V3[] = p.map(([px, py]): V3 => [px, py, -0.03]);
			c.flat([...q].reverse(), IRON);
		}
	}
}

function upper(c: Clay): void {
	const [y0, y1] = [UP.floor, UP.eaves];
	const lights = [0, 2].map(
		(i): Hole => ({
			x: BAYS[i]!,
			y: y0 + 1.7,
			w: 1.9,
			h: 4.6,
			head: 'round',
			sash: { glass: LEAD, deep: 0.45 }
		})
	);
	const niche: Hole = {
		x: MID,
		y: y0 + 1.6,
		w: 2.1,
		h: 4.6,
		head: 'round',
		sash: { glass: dim(ROSE, c.detail ? 0.75 : 0.5), deep: 0.9 }
	};
	pierced(c, oblong(0, y0, W, y1 - 1.95), [lights[0]!, niche, lights[1]!], ROSE);
	for (const o of [...lights, niche]) framed(c, o);
	// Mary with the child on a globe, crowned.
	if (c.detail) statue(c, [MID, niche.y + 0.5, -0.1], 3, WHITE, { arms: 1, stout: 1.1 });
	else cutout(c, [MID, niche.y + 0.3, 0.12], 3.2, WHITE, 1.1);
	if (c.detail) {
		lump(c, [MID, niche.y + 0.25, 0], [0.55, 0.45, 0.5], WHITE, 9);
		lump(c, [MID + 0.32, niche.y + 2.35, 0.25], [0.2, 0.36, 0.2], WHITE, 7);
	}
	for (const x of PIERS) pier(c, x, y0 + 0.5, 0.85, y1 - y0 - 2.9, 0.34, TRIM, true);
	box(c, [W / 2, y1 - 2.1, 0.16], [W, 1.1, 0.32], BEAM, 'n up');
	run(c, 0, W, y1 - 2.4, ledge(0.2, 0.4), BEAM, 0.3);
	pierced(c, oblong(0, y1 - 1.95, W, y1 - 1), [], WHITE);
	run(c, 0, W, y1 - 1.05, cornice(0.95, 1.05), BEAM, 0.3);
}

/** How far the curved top runs back over the hall. */
const BACK = 6.4;
/** The gable over the middle: a rose field with a round light, under a bow of copper. */
function crown(c: Clay): void {
	const [y, half] = [UP.eaves, 4.1];
	const eye: Hole = {
		x: MID,
		y: y + 1.1,
		w: 1.5,
		h: 1.5,
		head: 'round',
		sash: { glass: LEAD, deep: 0.35 }
	};
	pierced(c, oblong(MID - half, y, MID + half, y + 3.6), [eye], ROSE);
	frame(c, eye, 0.24, 0.12, TRIM);
	for (const s of [-1, 1]) {
		pier(c, MID + s * (half - 0.5), y + 0.2, 0.75, 3.2, 0.3, TRIM, true);
		c.along(
			s > 0 ? [MID + half, 0] : [MID - half, -BACK],
			s > 0 ? [MID + half, -BACK] : [MID - half, 0],
			0,
			(l) => pierced(c, oblong(0, y, l, y + 3.6), [], ROSE)
		);
	}
	run(c, MID - half, MID + half, y + 3.2, cornice(0.5, 0.5), TRIM, 0.2);
	bowed(c, half + 0.3, y + 3.7, UP.tip - y - 3.7);
	for (const x of [0.95, 3.3, W - 3.3, W - 0.95]) needle(c, x, y);
	finial(c, [MID, UP.tip, -1.2], 0.2, 1.4, GOLD);
}

function bowed(c: Clay, half: number, y: number, rise: number): void {
	const n = c.detail ? 14 : 5;
	const at = (i: number): V2 => {
		const a = Math.PI * (1 - i / n);
		return [MID + Math.cos(a) * half, y + Math.sin(a) ** 0.8 * rise];
	};
	const line = Array.from({ length: n + 1 }, (_, i) => at(i));
	c.flat(
		[...line].reverse().map(([x, h]): V3 => [x, h, 0.1]),
		ROSE
	);
	for (let i = 0; i < n; i++) {
		const [[ax, ay], [bx, by]] = [line[i]!, line[i + 1]!];
		c.flat(
			[
				[ax, ay, 0.55],
				[bx, by, 0.55],
				[bx, by, -BACK],
				[ax, ay, -BACK]
			],
			GREEN
		);
		const low = (x: number, h: number): V2 => [MID + (x - MID) * 0.86, y + (h - y) * 0.72 - 0.05];
		const [p, q] = [low(ax, ay), low(bx, by)];
		c.flat(
			[
				[p[0], p[1], 0.5],
				[q[0], q[1], 0.5],
				[bx, by, 0.5],
				[ax, ay, 0.5]
			],
			TRIM
		);
		if (c.detail)
			c.flat(
				[
					[p[0], p[1], 0.1],
					[q[0], q[1], 0.1],
					[q[0], q[1], 0.5],
					[p[0], p[1], 0.5]
				],
				dim(TRIM, 0.7)
			);
	}
	c.flat(
		line.map(([x, h]): V3 => [x, h, -BACK]),
		ROSE
	);
}

/** A dark needle on a block, one on each pair of piers. */
function needle(c: Clay, x: number, y: number): void {
	box(c, [x, y, -0.35], [1.15, 1.25, 1.15], GREEN);
	// Its foot flares out over the block.
	prism(c, rectangle(1.1, 1.1, x, -0.35), y + 1.25, y + 1.75, NEEDLE, { taper: 0.62 });
	prism(c, rectangle(0.69, 0.69, x, -0.35), y + 1.74, y + 4.6, NEEDLE, { taper: 0.04 });
}

function body(c: Clay): void {
	// The front block is rose at its sides too; the hall behind it is plain.
	const walls: [V2, V2, Skin][] = [
		[[W, 0], [18.06, -6], ROSE],
		[[18.06, -6], [18.5, DEEP], WHITE],
		[[18.5, DEEP], [0.5, DEEP], WHITE],
		[[0.5, DEEP], [0.06, -6], WHITE],
		[[0.06, -6], [0, 0], ROSE]
	];
	for (const [a, b, stone] of walls)
		c.along(a, b, 0, (l) => {
			const n = stone === ROSE ? 0 : Math.round(l / 6.2);
			const holes = Array.from({ length: n }, (_, i) => ((i + 0.5) * l) / n).flatMap(
				(x): Hole[] => [
					{ x, y: 2.4, w: 1.6, h: 2.2, head: 'flat' },
					{ x, y: 9.6, w: 1.9, h: 5, head: 'round' }
				]
			);
			pierced(c, oblong(0, -1.5, l, UP.eaves - 0.8), holes, stone, { glass: LEAD, deep: 0.4 });
			run(c, 0, l, UP.eaves - 1.3, cornice(0.6, 0.6), TRIM);
		});
	c.at(W / 2 + 0.25, 0, 0, Math.PI / 2, () =>
		gable(c, [DEEP, -W / 2, -0.2, W / 2], UP.eaves - 0.8, UP.ridge - UP.eaves + 0.8, TILES, {
			hips: [6, 4],
			over: 0.4
		})
	);
}

export const buergersaal: Famous = {
	patch: {
		name: 'Bürgersaalkirche',
		ring: [
			[-542, -184],
			[-536, -184],
			[-536, -178],
			[-542, -178]
		]
	},
	model: {
		name: 'Bürgersaalkirche',
		at: [-539.2, -180.8],
		reach: 30,
		near: 80,
		make(c, ground) {
			const y = ground(-547, -157);
			c.flood = { ground: y, reach: 30, level: 0.6 };
			c.along([-555.9, -161.3], [-538.9, -155.3], y, () => {
				lower(c);
				upper(c);
				crown(c);
				body(c);
			});
		}
	}
};
