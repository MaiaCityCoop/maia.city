// St. Lukas on the Isar, 1893-1896 by Albert Schmidt: a Greek cross of red brick and yellow
// stone under a green dome, 63.7 m to the tip of its cross, with two towers looking over the
// river. Its frame: the middle of the dome, x towards the river, z along it to the south-west.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Opening, surround, wall } from '../kit/openings';
import { balustrade, limb } from '../kit/ornament';
import { box, lathe, outward, prism, rectangle } from '../kit/shapes';
import { DARK } from '../kit/skins';
import type { Famous } from '.';
import { rose, roundArches, tent } from './kit-churches';
import { type Portal, portal } from './kit-gothic';
import { roseFar } from './kit-yonder';
import { ASHLAR, BRICK, GREEN, LIGHTS, side, STONE, windows } from './lukas-parts';
import { dome, gablet, riverTower } from './lukas-towers';

const [EAVES, RIDGE, HALF] = [25, 32, 7.3];

/** An arm of the cross that ends in a gable: s is 1 to the south-west and -1 to the north-east. */
function arm(c: Clay, s: 1 | -1): void {
	c.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
		const end = 22;
		side(c, [-HALF, end], [HALF, end], [-4, 9.6], windows(3, 3, 1.5, 4.4), { plinth: true });
		side(c, [-HALF, end], [HALF, end], [9.6, EAVES], () => []);
		c.along([-HALF, end], [HALF, end], 0, (w) => {
			c.at(0, 0, 0.3, 0, () => {
				if (c.detail) surround(c, { x: w / 2, y: 15.4, w: 6, h: 6, head: 'round' }, 0.01, 0, STONE);
				if (c.detail) rose(c, [w / 2, 18.4], 3, STONE, { petals: 8 });
				else roseFar(c, [w / 2, 18.4], 3, STONE);
			});
			gablet(c, w, EAVES, RIDGE - EAVES + 0.5, 0.8, 1);
		});
		for (const [a, b] of [
			[
				[HALF, end],
				[HALF, HALF]
			],
			[
				[-HALF, HALF],
				[-HALF, end]
			]
		] as [V2, V2][])
			side(c, a, b, [-4, EAVES], windows(2, 17.4, 1.9, 4.4), { plinth: true });
		for (const t of [1, -1]) {
			const slope: V3[] = [
				[t * (HALF + 0.6), EAVES - 0.3, end - 0.2],
				[t * (HALF + 0.6), EAVES - 0.3, 0],
				[0, RIDGE, 0],
				[0, RIDGE, end - 0.2]
			];
			c.flat(t > 0 ? slope : slope.reverse(), GREEN);
		}
		limb(c, [0, RIDGE, 0], [0, RIDGE, end], 0.16, GREEN, 1);
	});
}

/** The ends of the cross towards the river and the square: half of eight sides under a tent. */
function apse(c: Clay, s: 1 | -1): void {
	c.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
		const ring: V2[] = [
			[HALF, HALF],
			[14.3, HALF + 0.2],
			[18.6, 3.2],
			[18.6, -3.2],
			[14.3, -HALF - 0.2],
			[HALF, -HALF]
		];
		for (let i = 0; i < 5; i++)
			side(c, ring[i]!, ring[i + 1]!, [12, EAVES], windows(1, 16.4, 2, 5.4), { strips: 0.6 });
		const rim = ring.map(([x, z]): V2 => [x > 8 ? x + 0.5 : x, z * 1.07]);
		tent(
			c,
			rim.slice(0, 6),
			EAVES - 0.3,
			[
				[0, RIDGE, 0],
				[11.6, RIDGE, 0]
			],
			GREEN
		);
	});
}

/** A ring of lower chapels around an apse; the longer sides have a gable and a roof of their own. */
function chapels(c: Clay, ring: V2[], inner: V2[], [eaves, top]: readonly [number, number]): void {
	const near = ([x, z]: V2): V2 =>
		inner.reduce((q, r) =>
			Math.hypot(q[0] - x, q[1] - z) <= Math.hypot(r[0] - x, r[1] - z) ? q : r
		);
	for (let i = 0; i + 1 < ring.length; i++) {
		const [a, b] = [ring[i]!, ring[i + 1]!];
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const tall = eaves > 17;
		side(
			c,
			a,
			b,
			[tall ? 9 : -4, eaves],
			windows(1, tall ? 10.4 : 4.4, tall ? 2.6 : 1.8, tall ? 7.2 : 5),
			{
				strips: 0.7,
				plinth: !tall
			}
		);
		if (tall) side(c, a, b, [-4, 9], windows(2, 3, 1.2, 3.6), { strips: 0.7, plinth: true });
		const [p, q] = [near(a), near(b)];
		const at = ([x, z]: V2, y: number, out = 1): V3 => [x * out, y, z * out];
		const [foot, end] = [at(a, eaves - 0.2, 1.02), at(b, eaves - 0.2, 1.02)];
		if (!tall || l < 5.5) {
			c.flat(p === q ? [foot, end, at(p, top)] : [foot, end, at(q, top), at(p, top)], GREEN);
			continue;
		}
		c.along(a, b, 0, (w) => gablet(c, w, eaves, top - eaves, 0.45, 0.4));
		const mid: V3 = at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], top + 0.1, 1.01);
		const back = at([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], top + 0.1);
		c.flat([foot, mid, back], GREEN);
		c.flat([mid, end, back], GREEN);
		c.flat([foot, back, at(p, top - 1)], GREEN);
		c.flat([back, end, at(q, top - 1)], GREEN);
	}
}

/** The four square blocks in the corners of the cross. */
function corners(c: Clay): void {
	for (const z of [-11.4, 11.4]) {
		const ring = rectangle(8.2, 7.8, -11.2, z);
		ring.forEach((a, i) => {
			const b = ring[(i + 1) % 4]!;
			// Two of its sides lean against the cross, and nobody sees them from afar.
			const x = Math.min(a[0], b[0]);
			if (!c.detail && (x > -8 || Math.max(Math.abs(a[1]), Math.abs(b[1])) < 8)) return;
			side(c, a, b, [-4, 21], windows(1, 13, 1.7, 4.6), { strips: 0.7 });
		});
		prism(c, rectangle(8.9, 8.5, -11.2, z), 20.9, 25.4, GREEN, { taper: 0 });
	}
}

const EAST: V2[] = [
	[7.2, 16.8],
	[14.3, 16.7],
	[20.5, 14],
	[24.8, 9.7],
	[27.7, 3.3],
	[27.7, -3],
	[25.1, -9.2],
	[20.8, -13.7],
	[14.3, -16.7],
	[7.2, -16.7]
];
const WEST: V2[] = [
	[-15.3, -15.3],
	[-19.2, -17],
	[-21.2, -14],
	[-19.3, -11.9],
	[-24.1, -7.4],
	[-25.6, -3.7],
	[-25.6, 3.6],
	[-24.2, 7.3],
	[-19.1, 11.8],
	[-21.2, 14],
	[-19.2, 17.3],
	[-15.3, 15.4]
];
const RIM: V2[] = [
	[14.3, 7.6],
	[18.6, 3.2],
	[18.6, -3.2],
	[14.3, -7.6]
];

/** A round stair turret with a pointed copper cap. */
function turret(c: Clay, x: number, z: number, r: number, [eaves, tip]: readonly [number, number]) {
	c.at(x, 0, z, 0, () => {
		const sides = c.detail ? 14 : 6;
		lathe(
			c,
			[
				[r, -4],
				[r, eaves - 0.7]
			],
			BRICK,
			{ sides }
		);
		if (c.detail)
			lathe(
				c,
				[
					[r, eaves - 0.8],
					[r + 0.3, eaves - 0.2],
					[r + 0.3, eaves]
				],
				STONE,
				{ sides }
			);
		lathe(
			c,
			[
				[r + 0.35, eaves],
				[0, tip]
			],
			GREEN,
			{ sides }
		);
		if (!c.detail) return;
		for (let k = 0; k < 6; k++) {
			const a = k * 2.2;
			c.at(Math.cos(a) * r, 2 + ((eaves - 5) * k) / 6, Math.sin(a) * r, a - Math.PI / 2, () =>
				box(c, [0, 0, -0.02], [0.32, 1.3, 0.12], DARK, 'n')
			);
		}
	});
}

/** The narrow piece of the house by which a river tower holds on to the church. */
function link(c: Clay, s: number): void {
	const at = (n: number, t: number): V2 => [(n + t) * Math.SQRT1_2, s * (n - t) * Math.SQRT1_2];
	const ring = [at(23.5, 4.4), at(23.5, 10.4), at(28.3, 10.4), at(28.3, 4.4)];
	const roof = ([x, z]: V2): V3 => [x, 15.5 + (Math.hypot(x, z) < 26 ? 2.4 : 0), z];
	outward(ring).forEach((a, i, all) => {
		const b = all[(i + 1) % 4]!;
		if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 5.5) return;
		side(c, a, b, [-4, 15.6], windows(1, 6, 1.1, 4.4), { strips: 0, plinth: true });
		// The wall goes on under the slope, or its copper would hang in the air like a loose sheet.
		const [p, q] = [roof(a), roof(b)];
		c.flat([[a[0], 15.5, a[1]], [b[0], 15.5, b[1]], p[1] > q[1] ? p : q], BRICK);
	});
	c.flat(outward(ring).map(roof), GREEN);
}

/** The way in from the river: a porch of three arches between two low terraces, and its stairs. */
function entrance(c: Clay): void {
	const [near, far, half] = [27.2, 31.8, 3.2];
	const floor = -0.6;
	const walls: [V2, V2][] = [
		[
			[near, half],
			[far, half]
		],
		[
			[far, half],
			[far, -half]
		],
		[
			[far, -half],
			[near, -half]
		]
	];
	for (const [a, b] of walls)
		c.along(a, b, 0, (w) => {
			if (w < 5) {
				const low: Opening = { x: w / 2, y: 1, w: 1.1, h: 2.4, head: 'round' };
				wall(c, [0, -4, w, 5.4], [low], BRICK, LIGHTS);
				return;
			}
			const way: Portal = {
				door: { x: w / 2, y: floor, w: 3.7, h: 5.1, head: 'round' },
				steps: 3,
				back: 0.42,
				lintel: 2.9
			};
			wall(c, [0, -4, w, 5.4], [{ ...way.door, fill: { through: true, deep: 0.05 } }], STONE);
			portal(c, way, STONE, ASHLAR);
			if (c.detail) surround(c, way.door, 0.4, 0.16, STONE, false);
			roundArches(c, [0.2, w - 0.2], 5, 0.5, 0.12, 0.5, ASHLAR);
			c.at(0, 0, 0.12, 0, () => gablet(c, w, 5.4, 2.6, 0.5, far - near));
		});
	for (const s of [1, -1]) {
		const roof: V3[] = [
			[near - 2, 8, 0],
			[near - 2, 5.3, s * (half + 0.3)],
			[far + 0.2, 5.3, s * (half + 0.3)],
			[far + 0.2, 8, 0]
		];
		c.flat(s > 0 ? roof : roof.reverse(), GREEN);
		const terrace = [
			[24.8, 9.7],
			[27.7, 3.2],
			[31.3, 3.2],
			[31.3, 8.8],
			[27.6, 12.4]
		].map(([x, z]): V2 => [x!, s * z!]);
		prism(c, outward(terrace), -4, 0.1, ASHLAR, { top: ASHLAR });
		if (!c.detail) continue;
		c.along(s > 0 ? [28.2, 11.9] : [31.3, -8.8], s > 0 ? [31.3, 8.8] : [28.2, -11.9], 0.1, (w) =>
			balustrade(c, w, 0, 1, STONE)
		);
		c.along(s > 0 ? [31.3, 8.8] : [31.3, -3.4], s > 0 ? [31.3, 3.4] : [31.3, -8.8], 0.1, (w) =>
			balustrade(c, w, 0, 1, STONE)
		);
	}
	const n = c.detail ? 9 : 2;
	for (let i = 0; i < n; i++) {
		const out = 0.4 + (3 * (i + 1)) / n;
		box(
			c,
			[far + out / 2, -4, 0],
			[out, 4 + floor - (2.4 * i) / n, 2 * half + 0.4],
			ASHLAR,
			'w down'
		);
	}
}

export const lukas: Famous = {
	model: {
		name: 'St. Lukas',
		at: [881.9, 243],
		reach: 36,
		near: 100,
		make(c, ground) {
			const y = ground(879.35, 241.35);
			c.flood = { ground: y, reach: 50, level: 0.6 };
			c.at(879.35, y, 241.35, 0.5698, () => {
				arm(c, 1);
				arm(c, -1);
				apse(c, 1);
				apse(c, -1);
				chapels(c, EAST, RIM, [20.4, 24]);
				chapels(
					c,
					WEST,
					RIM.map(([x, z]): V2 => [-x, z]),
					[13.6, 18.7]
				);
				corners(c);
				dome(c);
				entrance(c);
				for (const s of [1, -1]) {
					link(c, s);
					riverTower(c, 27.6, s * 16.8, Math.PI / 4);
					turret(c, 21, s * 15.7, 1.75, [11.4, 15]);
					turret(c, -10, s * 18.5, 2, [26.6, 32]);
				}
			});
		}
	},
	patch: {
		name: 'St. Lukas',
		ring: [
			[869.6, 206.6],
			[920.9, 239.5],
			[895, 279.9],
			[843.7, 247]
		]
	},
	tips: [{ metres: 63.7, x: 879.35, z: 241.35, within: 5 }]
};
