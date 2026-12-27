// The Rondell on Karlsplatz, 1899-1902: two curved houses that take the Karlstor between them,
// each with a tower beside the gate and a broad end towards the ring road. The plan is the map's.
import type { Clay, V2 } from '../kit/clay';
import { grow } from '../kit/shapes';
import { skin } from '../kit/skins';
import type { Famous } from './index';
import { deck } from './kit-justiz';
import type { Gate } from './kit-storey';
import { dormer, fine, HIGH, lines, pavilion, plain, SLATE, tower } from './rondell-fronts';

const LEADS = skin('plain', 0x7b756b);
/** How a stretch looks: on the round, its broad end, a plain side, or a wall the tower hides. */
type Look = 'fine' | 'end' | 'plain' | 'hidden';
type Corner = readonly [x: number, z: number, look: Look, gates?: readonly Gate[]];
type House = {
	/** The corners, walked so that every wall looks outwards; each names the wall that begins there. */
	ring: readonly Corner[];
	/** The courts, walked so that their walls look into them. */
	courts: readonly (readonly Corner[])[];
	/** The tower's corners: the first two walls stand free, the other two rise out of the house. */
	tower: readonly V2[];
	/** A place on the pavement before the house: its ground floor lies as high. */
	door: V2;
};

const round = (points: readonly V2[]): Corner[] => points.map(([x, z]): Corner => [x, z, 'fine']);

const NORTH: House = {
	door: [-684, -222],
	tower: [
		[-672.75, -206.6],
		[-675.3, -200.4],
		[-669, -197.9],
		[-666.4, -204]
	],
	ring: [
		[-625.69, -317.4, 'plain'],
		[-640.61, -302.68, 'plain'],
		[-645.81, -296.55, 'plain'],
		[
			...([-648.52, -298.82, 'plain'] as const),
			[
				{ x: 9.445, w: 3.15, h: 3.5 },
				{ x: 41.485, w: 3.03, h: 3.4 }
			]
		],
		[-684.19, -257.33, 'fine'],
		[-693.63, -246.37, 'end'],
		...round([
			[-682.1, -236.75],
			[-679.46, -234.55],
			[-677.3, -232.03],
			[-675.51, -229.31],
			[-674.07, -226.53],
			[-672.74, -223.19],
			[-671.9, -219.96],
			[-671.4, -216.56],
			[-671.29, -213.11],
			[-671.59, -209.69]
		]),
		[-672.28, -206.47, 'hidden'],
		[-666.38, -203.97, 'hidden'],
		[-668.67, -198.62, 'plain'],
		[-653.79, -192.95, 'plain'],
		[-648.33, -200.3, 'plain'],
		[-654.02, -204.39, 'plain'],
		[-649.08, -210.83, 'plain'],
		[-646.67, -209.02, 'plain'],
		[-643.06, -213.77, 'plain'],
		[-645.46, -215.58, 'plain'],
		[-624.78, -242.82, 'plain'],
		[-628.2, -245.22, 'plain'],
		[-614.9, -261.18, 'plain'],
		[-612.06, -259.02, 'plain'],
		[-591.37, -283.57, 'plain'],
		[-600.7, -291.44, 'plain'],
		[-598.44, -293.72, 'plain']
	],
	courts: [
		[
			[-668.08, -253.03, 'plain', [{ x: 6.12, w: 3.03, h: 3.4, deep: 13.8 }]],
			[-659.76, -262.89, 'plain'],
			[-643.23, -248.69, 'plain'],
			[-651.61, -238.92, 'plain']
		],
		[
			[-650.09, -272.99, 'plain', [{ x: 11.24, w: 3.15, h: 3.5, deep: 14.44 }]],
			[-641.6, -282.97, 'plain'],
			[-625.8, -269.74, 'plain'],
			[-634.13, -259.51, 'plain']
		]
	]
};

const SOUTH: House = {
	door: [-697, -168],
	tower: [
		[-677.5, -178],
		[-683.8, -180.7],
		[-686.25, -174.45],
		[-680.1, -171.8]
	],
	ring: [
		...round([
			[-686.13, -174.39],
			[-688.19, -171.39],
			[-690.39, -168.86],
			[-692.96, -166.54],
			[-695.81, -164.54]
		]),
		[-698.86, -162.9, 'fine', [{ x: 1.64, w: 2.79, h: 3, deep: 6.6 }]],
		...round([
			[-702.12, -161.64],
			[-705.34, -160.73],
			[-708.66, -160.21],
			[-712.02, -160.08]
		]),
		[-715.1, -160.68, 'end'],
		[-730.13, -162.31, 'fine'],
		[-731.4, -147.5, 'plain'],
		[-732.6, -134.01, 'plain'],
		[-718.12, -132.5, 'plain'],
		[-717.8, -135.99, 'plain'],
		[-706.89, -134.89, 'plain'],
		[-707.23, -131.37, 'plain'],
		[-694.17, -130.07, 'plain'],
		[-693.12, -140.5, 'plain'],
		[-683.12, -139.35, 'plain'],
		[-682.22, -148.33, 'plain'],
		[-692.21, -149.34, 'plain'],
		[-697.54, -148.65, 'plain'],
		[-699.17, -154.25, 'plain', [{ x: 1.77, w: 2.79, h: 3 }]],
		[-689.68, -159.33, 'plain'],
		[-688.24, -156.71, 'plain'],
		[-679.79, -154.05, 'plain'],
		[-671.84, -152.43, 'plain'],
		[-669.43, -159.87, 'plain'],
		[-661.94, -157.47, 'plain'],
		[-657.45, -169.22, 'plain'],
		[-677.87, -177.09, 'hidden'],
		[-680.11, -171.84, 'hidden']
	],
	courts: []
};

/** All walls of one ring. */
function walls(c: Clay, ring: readonly Corner[]): void {
	ring.forEach(([x, z, look, gates], i) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		if (look !== 'hidden')
			c.along([x, z], [u, v], 0, (w) => {
				if (look === 'fine') fine(c, w, gates?.[0]);
				else if (look === 'end') pavilion(c, w);
				else plain(c, w, gates);
			});
	});
}

/** A steep roof all the way round and round the courts, flat on top. */
function roof(c: Clay, rings: readonly (readonly V2[])[]): void {
	const { eaves, roof: top } = HIGH;
	const high = rings.map((r) => grow(r, -2.6));
	rings.forEach((r, k) =>
		r.forEach((a, i) => {
			const j = (i + 1) % r.length;
			const [b, p, q] = [r[j]!, high[k]![i]!, high[k]![j]!];
			const [low, y] = [eaves + 0.02, top];
			c.flat(
				[
					[a[0], low, a[1]],
					[b[0], low, b[1]],
					[q[0], y, q[1]],
					[p[0], y, p[1]]
				],
				SLATE
			);
		})
	);
	deck(c, high, top, LEADS);
}

/** One of the two houses with its tower, its roof and the windows in the roof. */
function house(c: Clay, h: House): void {
	walls(c, h.ring);
	for (const court of h.courts) walls(c, court);
	const rings = [h.ring, ...h.courts].map((r) => r.map(([x, z]): V2 => [x, z]));
	for (const ring of rings) lines(c, ring);
	roof(c, rings);
	h.ring.forEach(([x, z, look], i) => {
		const [u, v] = h.ring[(i + 1) % h.ring.length]!;
		if (look !== 'fine' || (!c.detail && i % 2)) return;
		c.along([x, z], [u, v], 0, (w) => {
			const n = Math.max(Math.round(w / 3.6), 1);
			for (let k = 0; k < n; k++) dormer(c, ((k + 0.5) * w) / n);
		});
	});
	tower(c, h.tower);
}

const famous = (name: string, h: House, at: V2, reach: number, ring: V2[]): Famous => ({
	model: {
		...{ name, at, reach, near: 90 },
		make(c, ground) {
			const y = ground(...h.door);
			c.flood = { ground: y, reach: 25, level: 0.5 };
			c.at(0, y, 0, 0, () => house(c, h));
		}
	},
	patch: { name, ring, least: 40 }
});

export const rondellNord = famous('Rondell Nord', NORTH, [-645, -255], 78, [
	[-673, -204],
	[-673, -200],
	[-668, -200],
	[-640, -254],
	[-642, -257]
]);
export const rondellSued = famous('Rondell Süd', SOUTH, [-695, -155], 45, [
	[-711, -148],
	[-705, -144],
	[-683, -161],
	[-678, -163],
	[-680, -178],
	[-684, -178]
]);
