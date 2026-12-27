// What stands on Marienplatz itself: the Mariensaeule of 1638 with its golden Virgin, 11.6 m to
// her crown, and the Fischbrunnen of 1954.
import type { Clay, V2, V3 } from '../kit/clay';
import { balustrade, column, figure, limb, lump } from '../kit/ornament';
import {
	box,
	cap,
	cornice,
	lathe,
	ledge,
	moulding,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { BRONZE, dim, GOLD, skin, type Skin } from '../kit/skins';
import type { Model } from './model';

const MARBLE = skin('plain', 0x8f5a4c);
const PALE = skin('ashlar', 0xc9bfa9);
const GILT: Skin = { ...GOLD, tint: [0.82, 0.5, 0.11] };
const NAGELFLUH = skin('ashlar', 0x9d968a);
export const WATER = skin('lead', 0x000000);

/** The Virgin on her crescent: crown, sceptre and the child on her left arm; 2.15 m. */
function virgin(c: Clay, y: number): void {
	c.at(0, y, 0, 0, () => {
		if (!c.detail) {
			lathe(
				c,
				[
					[0.42, 0],
					[0.34, 1],
					[0.12, 1.75],
					[0, 2.15]
				],
				GILT,
				{ sides: 6 }
			);
			return;
		}
		const robe: V2[] = [
			[0.42, 0],
			[0.45, 0.12],
			[0.34, 0.55],
			[0.3, 0.95],
			[0.34, 1.3],
			[0.32, 1.5],
			[0.12, 1.66],
			[0.08, 1.72]
		];
		lathe(c, robe, GILT, { sides: 12 });
		lump(c, [0, 1.85, 0.02], [0.13, 0.17, 0.14], GILT, 10);
		lathe(
			c,
			[
				[0.15, 1.95],
				[0.2, 2.15],
				[0.1, 2.05]
			],
			GILT,
			{ sides: 9 }
		);
		// The mantle, blown a little aside, keeps her from being a cone.
		limb(c, [-0.3, 1.4, 0.05], [-0.46, 0.35, 0.12], 0.13, GILT, 1.3, 6);
		limb(c, [0.3, 1.38, 0.1], [0.5, 1.1, 0.34], 0.09, GILT);
		lump(c, [0.4, 1.36, 0.3], [0.14, 0.24, 0.14], GILT, 7);
		lump(c, [0.42, 1.65, 0.32], [0.09, 0.1, 0.09], GILT, 7);
		limb(c, [-0.3, 1.36, 0.1], [-0.5, 1.12, 0.32], 0.08, GILT);
		limb(c, [-0.5, 0.95, 0.34], [-0.54, 1.75, 0.3], 0.025, GILT, 1);
		for (let i = 0; i < 6; i++) {
			const [a, b] = [Math.PI * (i / 6), Math.PI * ((i + 1) / 6)];
			const at = (t: number): V3 => [Math.cos(t) * 0.62, 0.3 - Math.sin(t) * 0.3, 0.12];
			limb(c, at(a), at(b), 0.07 * Math.sin(Math.max(a, 0.25)) + 0.02, GILT, 1);
		}
	});
}

/** One of the four armoured children who fight hunger, war, plague and heresy as beasts. */
function putto(c: Clay, x: number, z: number, turn: number): void {
	c.at(x, 2.05, z, turn, () => {
		lump(c, [0, 0.2, 0.05], [0.34, 0.2, 0.5], BRONZE, 7);
		lump(c, [0.22, 0.34, 0.42], [0.16, 0.14, 0.2], BRONZE, 6);
		limb(c, [-0.2, 0.25, -0.35], [-0.42, 0.55, -0.5], 0.06, BRONZE, 0.4);
		if (!c.detail) return;
		limb(c, [-0.1, 0.35, 0.1], [-0.12, 0.75, 0], 0.09, BRONZE, 1.2, 6);
		limb(c, [0.14, 0.35, 0.2], [0.06, 0.75, 0], 0.09, BRONZE, 1.2, 6);
		lump(c, [-0.02, 0.98, 0], [0.19, 0.26, 0.16], BRONZE, 8);
		lump(c, [0, 1.33, 0.03], [0.13, 0.15, 0.13], BRONZE, 8);
		limb(c, [0.15, 1.1, 0], [0.32, 1.42, 0.08], 0.05, BRONZE);
		limb(c, [0.32, 1.52, 0.08], [0.1, 0.62, 0.5], 0.022, BRONZE, 1);
		limb(c, [-0.15, 1.1, 0], [-0.3, 0.85, 0.2], 0.05, BRONZE);
	});
}

function saeule(c: Clay): void {
	for (const [i, s] of [9, 8.4, 7.8].entries()) box(c, [0, -0.4, 0], [s, 0.55 + i * 0.15, s], PALE);
	const ring = rectangle(7, 7);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0.45, (w) => {
			for (const part of [0, w * 0.58])
				c.at(part, 0, 0, 0, () => balustrade(c, w * 0.42, 0, 0.95, PALE));
		})
	);
	for (const [x, z] of ring) {
		box(c, [x * 0.96, 0.45, z * 0.96], [0.62, 1.2, 0.62], MARBLE);
		lathe(c, [[0, 0]], MARBLE);
		c.at(x * 0.96, 1.65, z * 0.96, 0, () => {
			limb(c, [0, 0, 0], [0, 1.1, 0], 0.05, BRONZE);
			lathe(
				c,
				[
					[0.1, 1.1],
					[0.24, 1.55],
					[0.1, 1.8],
					[0, 2]
				],
				dim(GOLD, 0.8),
				{ sides: 6, faces: true }
			);
		});
	}
	prism(c, rectangle(3, 3), 0.4, 1.3, MARBLE, { top: MARBLE });
	for (const s of [
		[1, 1],
		[1, -1],
		[-1, -1],
		[-1, 1]
	] as const) {
		box(c, [s[0] * 1.5, 0.4, s[1] * 1.5], [1.15, 1.65, 1.15], MARBLE);
		putto(c, s[0] * 1.5, s[1] * 1.5, Math.atan2(s[1], s[0]) - Math.PI / 2);
	}
	const foot = rectangle(1.7, 1.7);
	prism(c, foot, 1.2, 3.3, MARBLE);
	moulding(c, foot, 1.3, ledge(0.12, 0.25), MARBLE);
	moulding(c, foot, 3.2, cornice(0.25, 0.4), MARBLE);
	cap(c, rectangle(2, 2), 3.58, MARBLE);
	column(c, [0, 3.55, 0], 0.4, 5.7, MARBLE, 'leafed');
	box(c, [0, 9.2, 0], [0.8, 0.25, 0.8], GILT);
	virgin(c, 9.45);
}

function fischbrunnen(c: Clay): void {
	const ring = polygon(8, 3.05, Math.PI / 8);
	const rim = polygon(8, 2.6, Math.PI / 8);
	prism(c, ring, -0.5, 0.78, NAGELFLUH);
	moulding(
		c,
		ring,
		0.58,
		[
			[0, 0],
			[0.12, 0.08],
			[0.12, 0.2]
		],
		NAGELFLUH
	);
	ring.forEach((a, i) => {
		const j = (i + 1) % 8;
		const [b, p, q] = [ring[j]!, rim[i]!, rim[j]!];
		const k = 1.04;
		c.flat(
			[
				[a[0] * k, 0.78, a[1] * k],
				[b[0] * k, 0.78, b[1] * k],
				[q[0], 0.78, q[1]],
				[p[0], 0.78, p[1]]
			],
			NAGELFLUH
		);
		c.flat(
			[
				[q[0], 0.3, q[1]],
				[p[0], 0.3, p[1]],
				[p[0], 0.78, p[1]],
				[q[0], 0.78, q[1]]
			],
			NAGELFLUH
		);
	});
	cap(c, rim, 0.6, WATER);
	for (const [i, s] of [4, 3.6].entries())
		prism(c, polygon(8, s, Math.PI / 8), -0.6, -0.05 + i * 0.14, NAGELFLUH, { top: NAGELFLUH });
	prism(c, polygon(8, 0.62, 0), 0, 2.3, NAGELFLUH, { taper: 0.85, top: NAGELFLUH });
	// The fish on the pillar, mouth up, and the three butcher's boys who empty their buckets.
	limb(c, [-0.1, 2.3, 0], [0.12, 3, 0], 0.16, BRONZE, 1.4, 8);
	lump(c, [0.16, 3.15, 0], [0.24, 0.4, 0.18], BRONZE, 8);
	limb(c, [-0.1, 2.45, 0], [-0.5, 2.7, 0], 0.1, BRONZE, 2.2, 4);
	for (let i = 0; i < 3; i++) {
		const a = 0.5 + (i * Math.PI * 2) / 3;
		const [x, z] = [Math.cos(a) * 1.55, Math.sin(a) * 1.55];
		prism(c, polygon(6, 0.35, 0, x, z), 0, 1.05, NAGELFLUH, { top: NAGELFLUH });
		figure(c, [x, 1.05, z], 1.45, BRONZE, a - Math.PI / 2);
		if (c.detail)
			limb(c, [x * 1.2, 1.75, z * 1.2], [x * 1.42, 1.6, z * 1.42], 0.15, BRONZE, 1.2, 7);
	}
}

export const marienplatz: Model = {
	name: 'Mariensäule and Fischbrunnen',
	at: [27, 20],
	reach: 29,
	make(c, ground) {
		const [x, z] = [3.4, 22.6];
		c.flood = { ground: ground(x, z), reach: 40, level: 0.7 };
		c.at(x, ground(x, z), z, 0.319, () => saeule(c));
		c.at(50.6, ground(50.6, 18.1), 18.1, 0.319, () => fischbrunnen(c));
	}
};
