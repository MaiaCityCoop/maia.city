// The dome of the Justizpalast: a square body of stone with three great windows on every side, a
// shallow vault of iron and glass between four ribs, a terrace on scrolls and a slender lantern.
import type { Clay, V2, V3 } from '../kit/clay';
import { finial, limb, lump } from '../kit/ornament';
import { box, cap, cornice, lathe, moulding, prism, rectangle } from '../kit/shapes';
import { DARK, GOLD, type Skin, skin } from '../kit/skins';
import { evenly, LEVEL, STONE, TRIM } from './justiz-fronts';
import { glassDome, obelisk, run } from './kit-justiz';
import { rail, storey } from './kit-storey';

const RIBS = skin('plain', 0x8fa48f);
const SKY = skin('panes', 0x8a6a45);
const AT: V2 = [0, -0.5];
/** Half the width of the stone body and of the glass, and the heights of both. */
const BODY = { half: 16.4, from: 24, sill: 27.6, top: 38.2 };
const GLASS = { half: 15.2, from: 39.2, rise: 10.4 };

/** The house between the courts, a storey higher than the wings, under a flat copper roof. */
function middle(c: Clay, copper: Skin): void {
	const ring = rectangle(57.8, 30.4, 0, -0.6);
	prism(c, ring, LEVEL.eaves - 1, LEVEL.eaves + 1.2, STONE, { top: copper });
	if (c.detail) moulding(c, ring, LEVEL.eaves + 0.5, cornice(0.4, 0.7), TRIM);
	const across = rectangle(31, 60, -0.3, -0.4);
	cap(c, across, LEVEL.eaves + 0.6, copper);
}

function body(c: Clay): void {
	const { half, from, sill, top } = BODY;
	const ring = rectangle(half * 2, half * 2);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const x = evenly(3, w, 3.2);
			storey(
				c,
				[0, from, w, top],
				{ x, y: sill, w: 5.4, h: 7.6, head: 'round', rim: 0.5, deep: 0.9, frame: TRIM },
				STONE
			);
			if (c.detail)
				for (const p of [
					1.2,
					2.9,
					...[1, 2].map((k) => 3.2 + (k * (w - 6.4)) / 3),
					w - 2.9,
					w - 1.2
				])
					box(c, [p, from, 0.2], [1.1, top - 1.6 - from, 0.4], TRIM, 'n up down');
			run(
				c,
				[0, w],
				top - 1.7,
				c.detail
					? cornice(1.1, 1.7)
					: [
							[0, 0],
							[1.1, 1],
							[1.1, 1.7]
						],
				TRIM
			);
			box(c, [w / 2, top, 0.2], [w + 0.4, 1, 0.4], TRIM, c.detail ? 'e w down' : 'n e w down');
		})
	);
	cap(c, ring, top, TRIM);
	for (const i of [1, -1])
		for (const j of [1, -1]) obelisk(c, [i * (half - 0.6), top, j * (half - 0.6)], 1.1, 5, TRIM);
}

const curve: V2[] = [
	[1, 0],
	[0.975, 0.2],
	[0.92, 0.42],
	[0.83, 0.61],
	[0.7, 0.77],
	[0.54, 0.89],
	[0.36, 0.965],
	[0.2, 1]
];

/** The terrace on the crown of the glass and the lantern over it, up to the gilded ball. */
function lantern(c: Clay): void {
	const y = GLASS.from + GLASS.rise;
	const r = 2.7;
	prism(c, rectangle(r * 2 + 1.2, r * 2 + 1.2), y - 0.9, y, RIBS, { top: RIBS });
	const ring = rectangle(r * 2, r * 2);
	ring.forEach((a, i) => c.along(a, ring[(i + 1) % 4]!, 0, (w) => rail(c, w, y, 1.1, RIBS)));
	// The scrolls that carry the terrace grow out of the four ribs.
	for (let i = 0; i < 4 && c.detail; i++)
		c.at(0, y, 0, Math.PI / 4 + (i * Math.PI) / 2, () => {
			limb(c, [6.6, -2.2, 0], [5.3, -0.5, 0], 0.35, RIBS, 1.1);
			limb(c, [5.3, -0.5, 0], [4.4, 0.1, 0], 0.4, RIBS, 1);
			lump(c, [4.2, 0.5, 0], [0.7, 0.7, 0.35], RIBS, 6);
		});
	const posts = c.detail ? 8 : 0;
	for (let i = 0; i < posts; i++) {
		const a = Math.PI / 8 + (i / posts) * Math.PI * 2;
		const at = (h: number): V3 => [Math.cos(a) * 1.35, y + h, Math.sin(a) * 1.35];
		limb(c, at(0), at(7.4), 0.22, RIBS, 1, c.detail ? 6 : 3);
	}
	const sides = c.detail ? 14 : 5;
	lathe(
		c,
		[
			[0.95, y],
			[0.95, y + 7.2]
		],
		DARK,
		{ sides }
	);
	const roof: V2[] = [
		[1.5, 6.9],
		[2.05, 7.3],
		[2.05, 7.7],
		[1.75, 8.3],
		[1.55, 9.2],
		[0.95, 10],
		[0.6, 10.7],
		[0.7, 11.2],
		[0.42, 11.7],
		[0.3, 13.2],
		[0.12, 15.6]
	];
	lathe(
		c,
		(c.detail ? roof : roof.filter((_, i) => i % 3 === 1)).map(([q, h]): V2 => [q, y + h]),
		RIBS,
		{ sides }
	);
	finial(c, [0, y + 15.4, 0], 0.55, 0, GOLD);
	limb(c, [0, y + 16.3, 0], [0, y + 17.2, 0], 0.06, GOLD, 0.5, 4);
}

export function crown(c: Clay, copper: Skin): void {
	middle(c, copper);
	c.at(AT[0], 0, AT[1], 0, () => {
		body(c);
		c.at(0, GLASS.from, 0, 0, () => {
			const { half, rise } = GLASS;
			prism(c, rectangle(half * 2 + 0.7, half * 2 + 0.7), -1.2, 0.35, RIBS, { top: RIBS });
			const steps = c.detail ? curve : curve.filter((_, i) => i !== 1 && i !== 3 && i !== 6);
			glassDome(c, {
				half: [half, half],
				curve: steps.map(([q, t]): V2 => [q, 0.3 + t * (rise - 0.3)]),
				lights: [20, 20],
				glass: SKY,
				iron: RIBS
			});
		});
		lantern(c);
	});
}
