// The Ludwigskirche, 1829-1844 by Friedrich von Gärtner: the first great church in round arches,
// of white limestone, with two pointed towers of 71 m that close the view along Schellingstrasse,
// five statues over the porch and a roof laid in coloured lozenges. Metres to the south along the
// front from its middle (x), and out over Ludwigstrasse (z); the nave runs back to z -72.
import type { Clay, V2, V3 } from '../kit/clay';
import { cornice, moulding } from '../kit/shapes';
import { skin } from '../kit/skins';
import type { Famous } from '.';
import { arcades, front } from './ludwigskirche-front';
import { mosaic } from './ludwigskirche-roof';
import { tower } from './ludwigskirche-tower';
import { type Fill, lisene, pierced, rank, roundels } from './kit-ludwig';

export const STONE = skin('plaster', 0xddd6c6);
export const TRIM = skin('plain', 0xe0dacb);
export const FRAME = skin('plain', 0x4d4a45);
export const GLASS = skin('lead', 0xb98a4a);

const FRONT: [V2, V2] = [
	[397.5, -1296],
	[387.4, -1264.7]
];
/** Heights over the street: the eaves and ridge of the nave, and of the aisles beside it. */
export const NAVE = { half: 8.4, eaves: 28, ridge: 37.4, back: -72.2 };
export const AISLE = { half: 16.4, eaves: 14.5, lean: 20 };
const ARM = { from: -55, to: -38.8, half: 20 };

export const line = (w: number): V2[] => [
	[0, 0],
	[w, 0]
];

/** Aisle walls and the walls of the nave above them, with a window in every bay. */
function sides(c: Clay): void {
	const window: Fill = { glass: GLASS, frame: FRAME, posts: 1, bars: [0.5], deep: 0.7, n: 8 };
	const wall = (a: V2, b: V2, y0: number, y1: number, o: { y: number; w: number; h: number }) =>
		c.along(a, b, 0, (w) => {
			const n = Math.max(Math.round(w / 6), 1);
			pierced(c, [0, y0, w, y1], rank(n, 0, w, o), STONE, {
				...window,
				rings: [{ wide: 0.3, proud: 0.12, skin: TRIM }]
			});
			// The first and the last end flush with the wall, or they would stand free before the front.
			for (let i = 0; i <= n; i++) {
				const x = Math.min(Math.max((i * w) / n, 0.45), w - 0.45);
				lisene(c, x, [y0, y1 - 1], [0.9, 0.28], TRIM);
			}
			roundels(c, [0, w], y1 - 1.7, 0.85, 0.28, 0.85, TRIM);
			moulding(c, line(w), y1 - 0.85, cornice(0.6, 0.85), TRIM, false);
		});
	const { half, eaves } = AISLE;
	for (const [z0, z1] of [
		[-9, ARM.to],
		[ARM.from, NAVE.back]
	] as const) {
		const [low, high] = [
			{ y: 5, w: 1.9, h: 5.8 },
			{ y: 21.4, w: 1.9, h: 4.2 }
		];
		wall([half, z0], [half, z1], -1.5, eaves, low);
		wall([-half, z1], [-half, z0], -1.5, eaves, low);
		const front = z0 === -9 ? 0 : z0;
		wall([NAVE.half, front], [NAVE.half, z1], AISLE.lean, NAVE.eaves, high);
		wall([-NAVE.half, z1], [-NAVE.half, front], AISLE.lean, NAVE.eaves, high);
	}
	// The straight end of the choir, where the great fresco is inside: no window at all.
	c.along([NAVE.half, NAVE.back], [-NAVE.half, NAVE.back], 0, (w) => {
		pierced(c, [0, -1.5, w, NAVE.eaves], [], STONE);
		roundels(c, [0, w], NAVE.eaves - 1.7, 0.85, 0.28, 0.85, TRIM);
		gableEnd(c, w);
	});
	for (const s of [1, -1])
		c.at(0, 0, 0, 0, () => {
			const [a, b]: V2[] = [
				[s > 0 ? half : -NAVE.half, NAVE.back],
				[s > 0 ? NAVE.half : -half, NAVE.back]
			];
			wall(a!, b!, -1.5, eaves, { y: 5, w: 1.8, h: 5 });
			const slope: V3[] = [
				[s * half, eaves - 0.3, NAVE.back],
				[s * NAVE.half, eaves - 0.3, NAVE.back],
				[s * NAVE.half, AISLE.lean, NAVE.back]
			];
			c.flat(s > 0 ? slope : slope.reverse(), STONE);
		});
}

/** The two arms of the transept, each with a gable and a round window. */
function arms(c: Clay): void {
	const { from, to, half } = ARM;
	for (const s of [1, -1]) {
		const [a, b]: [V2, V2] =
			s > 0
				? [
						[half, to],
						[half, from]
					]
				: [
						[-half, from],
						[-half, to]
					];
		c.along(a, b, 0, (w) => {
			const fill: Fill = { glass: GLASS, frame: FRAME, posts: 1, bars: [0.34, 0.67], deep: 0.8 };
			const rings = [{ wide: 0.4, proud: 0.16, skin: TRIM }];
			pierced(c, [0, -1.5, w, NAVE.eaves], rank(3, 1.6, w - 1.6, { y: 9, w: 2, h: 11 }), STONE, {
				...{ ...fill, rings }
			});
			gableEnd(c, w);
		});
		for (const z of [to, from]) {
			const [p, q]: [V2, V2] =
				(z === to) === s > 0
					? [
							[NAVE.half, z],
							[half, z]
						]
					: [
							[half, z],
							[NAVE.half, z]
						];
			const turned = (v: V2): V2 => [v[0] * s, v[1]];
			c.along(turned(p), turned(q), 0, (w) => pierced(c, [0, -1.5, w, NAVE.eaves], [], STONE));
		}
	}
}

/** A gable over a wall `w` wide: the slope with its stone edge. */
export function gableEnd(c: Clay, w: number, rise = NAVE.ridge - NAVE.eaves): void {
	const y = NAVE.eaves;
	c.flat(
		[
			[0, y, 0],
			[w, y, 0],
			[w / 2, y + rise, 0]
		],
		STONE
	);
	for (const s of [1, -1]) {
		const at = (x: number, up: number, z: number): V3 => [w / 2 + s * x, y + up, z];
		const [t, out] = [0.7, 0.45];
		const face = (...p: V3[]) => c.flat(s > 0 ? p : p.reverse(), TRIM);
		const [foot, tip] = [w / 2 + 0.5, rise + 0.3];
		face(at(foot, -t, out), at(foot, 0.3, out), at(0, tip + 0.3, out), at(0, tip - t, out));
		face(at(foot, 0.3, out), at(foot, 0.3, -0.5), at(0, tip + 0.3, -0.5), at(0, tip + 0.3, out));
		face(at(foot, -t, 0), at(foot, -t, out), at(0, tip - t, out), at(0, tip - t, 0));
		// The edge stands over the roof, so it is also seen from behind.
		if (c.detail)
			face(at(foot, 0.3, -0.5), at(foot, -t, -0.5), at(0, tip - t, -0.5), at(0, tip + 0.3, -0.5));
	}
}

function lids(c: Clay): void {
	const { half, eaves, lean } = AISLE;
	mosaic(c, NAVE, ARM);
	const sheet = skin('copper', 0x7e8782);
	for (const s of [1, -1])
		for (const [z0, z1] of [
			[-0.7, ARM.to],
			[ARM.from, NAVE.back - 0.4]
		] as const) {
			const p: V3[] = [
				[s * (half + 0.4), eaves - 0.2, z0],
				[s * (half + 0.4), eaves - 0.2, z1],
				[s * NAVE.half, lean, z1],
				[s * NAVE.half, lean, z0]
			];
			c.flat(s > 0 ? p : p.reverse(), sheet);
		}
}

export const ludwigskirche: Famous = {
	model: {
		name: 'Ludwigskirche',
		at: [423, -1270],
		reach: 52,
		near: 100,
		make(c, ground) {
			const y = ground(391, -1280);
			c.flood = { ground: y, reach: 60, level: 0.7 };
			c.along(...FRONT, y, (w) =>
				c.at(w / 2, 0, 0, 0, () => {
					sides(c);
					arms(c);
					lids(c);
					front(c);
					arcades(c);
					c.at(-19.9, 0, -4, 0, () => tower(c));
					c.at(20.3, 0, -4, 0, () => tower(c));
				})
			);
		}
	},
	patch: {
		name: 'Ludwigskirche',
		ring: [
			[383, -1243],
			[388, -1243],
			[395, -1256],
			[434, -1246],
			[445, -1282],
			[408, -1316],
			[402, -1314]
		]
	},
	tips: [
		{ metres: 71, x: 402.4, z: -1298.1, within: 5 },
		{ metres: 71, x: 390.5, z: -1259.6, within: 5 }
	]
};
