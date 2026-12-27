// Sankt Michael, 1583-1597: the largest Renaissance church north of the Alps, behind a gable that
// looks like a town hall's and carries the family tree of the dukes. Metres along the front from
// west (x 0) to east, z out over Neuhauser Strasse; the church lies behind it.
import type { Clay, V2, V3 } from '../kit/clay';
import { finial } from '../kit/ornament';
import { cornice, ledge, moulding, prism, rectangle } from '../kit/shapes';
import { COPPER, LEAD, type Skin, skin } from '../kit/skins';
import type { Famous } from '.';
import { type Hole, lid, oblong, pier, pierced, run } from './kit-neuhauser';
import { EAVES, front, PLASTER, RIDGE, STONE } from './michael-front';

/** The nave's tiles have gone dark; those of the choir and the sacristy are younger. */
const TILES = skin('tiles', 0x6c4a41);
const CHOIR = skin('tiles', 0x905b49);
const CHURCH: Pick<Hole, 'head'> = { head: 'round' };

/** A long side: chapels with their windows below, the tall lights of the nave above. */
function side(c: Clay, w: number, n: number, y1: number): void {
	const each = w / n;
	const holes = Array.from({ length: n }, (_, i) => (i + 0.5) * each).flatMap((x): Hole[] => [
		{ ...CHURCH, x, y: 3.6, w: 2.3, h: 5 },
		{ ...CHURCH, x, y: 12.6, w: 2.6, h: 6.8 }
	]);
	pierced(c, oblong(0, -1.5, w, y1), holes, PLASTER, { glass: LEAD, deep: 0.6, sill: STONE });
	for (let i = 0; i <= n; i++) pier(c, i * each, 0, 1.1, y1 - 1.2, 0.35, STONE);
	run(c, 0, w, 10.4, ledge(0.35, 0.6), STONE);
	run(c, 0, w, y1 - 1.1, cornice(0.8, 1.1), STONE);
}

/** Where the great roof ends and the lower one of the choir begins. */
const NAVE = -62;

/** A roof over x0..x1 from z0 back to z1, its ridge along z in the middle; `end` closes its back. */
function saddle(
	c: Clay,
	[x0, x1]: readonly [number, number],
	[z0, z1]: readonly [number, number],
	[eaves, ridge]: readonly [number, number],
	tiles: Skin,
	end: Skin | null = PLASTER,
	over = 0.7
): void {
	const [mid, half] = [(x0 + x1) / 2, (x1 - x0) / 2];
	const drop = (over * (ridge - eaves)) / half;
	for (const s of [1, -1]) {
		const x = mid + s * (half + over);
		const slope: V3[] = [
			[x, eaves - drop, z0],
			[x, eaves - drop, z1],
			[mid, ridge, z1],
			[mid, ridge, z0]
		];
		c.flat(s > 0 ? slope : slope.reverse(), tiles);
	}
	if (end)
		c.flat(
			[
				[x1, eaves, z1],
				[x0, eaves, z1],
				[mid, ridge, z1]
			],
			end
		);
}

/** The nave under its one great roof, and the choir, narrower, lower and closed in three sides. */
function body(c: Clay, w: number): void {
	const [back, deep] = [-0.8, -76];
	c.along([w, back], [w, deep], 0, (l) => side(c, l, 9, EAVES));
	c.along([0, deep], [0, back], 0, (l) => side(c, l, 9, EAVES));
	c.along([w, deep], [0, deep], 0, (l) => pierced(c, oblong(0, -1.5, l, EAVES), [], PLASTER));
	saddle(c, [0, w], [back, NAVE], [EAVES, RIDGE], TILES);
	// Beside the choir the roof of the nave goes on as a lean-to.
	const mid = w / 2;
	for (const s of [1, -1]) {
		const at = (x: number, y: number, z: number): V3 => [mid + s * x, y, z];
		const slope = [
			at(mid + 0.6, EAVES - 0.3, NAVE),
			at(mid + 0.6, EAVES - 0.3, deep),
			at(12.6, EAVES + 1.6, deep),
			at(12.6, EAVES + 1.6, NAVE)
		];
		c.flat(s > 0 ? slope : slope.reverse(), CHOIR);
		skylights(c, s, w);
	}
	choir(c);
}

/** Two rows of small dormers in each slope, as on every old roof this size. */
function skylights(c: Clay, s: number, w: number): void {
	const mid = w / 2;
	const at = (t: number): V2 => [mid + s * mid * (1 - t), EAVES + (RIDGE - EAVES) * t];
	for (const [t, n] of [
		[0.24, 5],
		[0.54, 4]
	] as const)
		for (let i = 0; i < (c.detail ? n : 0); i++) {
			const [x, y] = at(t);
			// Its own front looks out over the eaves, so x runs along the church here.
			c.at(x, y, -4 - ((i + 0.5) * 56) / n, s > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
				const [a, h] = [0.42, 0.62];
				c.flat(
					[
						[-a, 0, 0.02],
						[a, 0, 0.02],
						[a, h, 0.02],
						[-a, h, 0.02]
					],
					LEAD
				);
				c.flat(
					[
						[-a - 0.2, h, 0.3],
						[a + 0.2, h, 0.3],
						[a + 0.2, h + 0.5, -1.5],
						[-a - 0.2, h + 0.5, -1.5]
					],
					TILES
				);
				c.flat(
					[
						[a, 0, 0],
						[a, h, -0.95],
						[a, h, 0]
					],
					TILES
				);
				c.flat(
					[
						[-a, 0, 0],
						[-a, h, 0],
						[-a, h, -0.95]
					],
					TILES
				);
			});
		}
}

function choir(c: Clay): void {
	const ring: V2[] = [
		[4.8, NAVE],
		[30.4, NAVE],
		[30.2, -84],
		[23.6, -89.5],
		[13.1, -89.7],
		[5.8, -84.2]
	];
	const top = EAVES + 1.6;
	ring.slice(1).forEach((a, i) => {
		const b = ring[(i + 2) % 6]!;
		if (i > 4) return;
		c.along(a, b, 0, (l) => {
			const x = l > 15 ? l - 5 : l / 2;
			const holes: Hole[] = [{ ...CHURCH, x, y: 8, w: 2.4, h: 11 }];
			pierced(c, oblong(0, -1.5, l, top), i === 4 ? [] : holes, PLASTER, {
				glass: LEAD,
				deep: 0.6
			});
			run(c, 0, l, top - 1, cornice(0.7, 1), STONE);
		});
	});
	const [mid, high] = [17.6, RIDGE - 4.6];
	const foot = ring.map(([x, z]): V3 => [mid + (x - mid) * 1.04, top, z === NAVE ? z : z - 0.4]);
	const [near, far]: V3[] = [
		[mid, high, NAVE],
		[mid, high, -80]
	];
	c.flat([foot[1]!, foot[2]!, far!, near!], CHOIR);
	for (const i of [2, 3, 4]) c.flat([foot[i]!, foot[i + 1]!, far!], CHOIR);
	c.flat([foot[5]!, foot[0]!, near!, far!], CHOIR);
}

/** The sacristy along Ettstrasse, and the tower that was never built up after the first one fell. */
function behind(c: Clay): void {
	const low: V2[] = [
		[34.8, -75.9],
		[34.9, -114.8],
		[24, -114.4],
		[23.6, -91.6],
		[23.6, -89.5],
		[30.2, -84],
		[31.7, -75.9]
	];
	const y1 = 9;
	low.forEach((a, i) =>
		c.along(a, low[(i + 1) % low.length]!, 0, (l) => {
			const n = l > 12 ? Math.round(l / 5.2) : 0;
			const holes = Array.from(
				{ length: n },
				(_, k): Hole => ({ x: ((k + 0.5) * l) / n, y: 2.6, w: 1.7, h: 3.8, head: 'round' })
			);
			const how = { glass: LEAD, deep: 0.45, sill: STONE };
			pierced(c, oblong(0, -1.5, l, y1), holes, PLASTER, how);
			if (l > 8) run(c, 0, l, y1 - 0.6, cornice(0.45, 0.6), STONE);
		})
	);
	lid(c, low, y1 - 0.05, CHOIR);
	saddle(c, [23.8, 34.9], [-90, -114.6], [y1, y1 + 5.4], CHOIR, null, 0.4);
	c.flat(
		[
			[24, y1, -90],
			[34.9, y1, -90],
			[29.4, y1 + 5.4, -90]
		],
		PLASTER
	);
	tower(c, [29.4, -120.6]);
}

function tower(c: Clay, [x, z]: V2): void {
	const [size, high] = [11.5, 28];
	const ring = rectangle(size, size, x, z);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (l) => {
			const holes = [5, 12.5, 20].flatMap((y, k): Hole[] =>
				(k === 2 ? [-1.7, 1.7] : [0]).map((d) => ({ ...CHURCH, x: l / 2 + d, y, w: 1.5, h: 3.4 }))
			);
			pierced(c, oblong(0, -1.5, l, high), holes, PLASTER, { glass: LEAD, deep: 0.5 });
			for (const y of [9.6, 18]) run(c, 0, l, y, ledge(0.25, 0.5), STONE);
			for (const p of [0.6, l - 0.6]) pier(c, p, 0, 1.1, high - 0.8, 0.2, STONE);
		})
	);
	if (c.detail) moulding(c, ring, high - 0.9, cornice(0.6, 0.9), STONE);
	prism(c, rectangle(size + 0.9, size + 0.9, x, z), high - 0.1, high + 3.4, COPPER, { taper: 0 });
	finial(c, [x, high + 3.2, z], 0.3, 1.6);
}

export const michael: Famous = {
	patch: {
		name: 'Sankt Michael',
		ring: [
			[-386, -170],
			[-372, -170],
			[-336, -238],
			[-336, -246],
			[-346, -246],
			[-352, -219],
			[-386, -178]
		]
	},
	model: {
		name: 'Sankt Michael',
		at: [-371, -187],
		reach: 74,
		near: 100,
		make(c, ground) {
			const y = ground(-392, -128);
			c.flood = { ground: y, reach: 42, level: 0.75 };
			c.along([-407.6, -136.9], [-374.9, -125.9], y, (w) => {
				front(c, w);
				body(c, w);
				behind(c);
			});
		}
	}
};
