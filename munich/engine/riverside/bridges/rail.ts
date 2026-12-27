// What runs along both edges of a bridge: cornices, walls to lean on, iron railings, and lamps.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { box, lathe } from '../../landmarks/kit/shapes';
import { dim, PANES, type Skin, skin } from '../../landmarks/kit/skins';
import { bothSides, type Body } from './span';

export const IRON = skin('plain', 0x2f3a36);
export const STEEL = skin('plain', 0x6f777a);
/** Zinc, pale as new. */
export const ZINC = skin('plain', 0xa8aeae);
/** A lamp's glass: milky by day, and at night the warmest thing on the river. */
const GLOBE = { ...PANES, tint: [1, 0.74, 0.42] as const };

/** A profile of [out of the face, above the pavement], pulled along one edge of the bridge. */
export function sweep(
	c: Clay,
	[from, to]: readonly [number, number],
	level: (x: number) => number,
	profile: readonly V2[],
	skin: Skin,
	ends = true
): void {
	// On the skyline a bridge bends in longer pieces.
	const n = Math.max(Math.round(Math.abs(to - from) / (c.detail ? 5 : 16)), 1);
	const at = (i: number) => from + ((to - from) * i) / n;
	for (let i = 0; i < n; i++) {
		const [a, b] = [at(i), at(i + 1)];
		const [ya, yb] = [level(a), level(b)];
		for (let k = 0; k + 1 < profile.length; k++) {
			const [[o0, u0], [o1, u1]] = [profile[k]!, profile[k + 1]!];
			c.flat(
				[
					[a, ya + u0, o0],
					[b, yb + u0, o0],
					[b, yb + u1, o1],
					[a, ya + u1, o1]
				],
				skin
			);
		}
	}
	if (!ends) return;
	for (const [x, way] of [
		[from, -1],
		[to, 1]
	] as const) {
		const y = level(x);
		const cap = profile.map(([o, u]): V3 => [x, y + u, o]);
		c.flat(way > 0 ? cap : cap.reverse(), skin);
	}
}

/** A wall of stone to lean on, with a broad cap; it stands on the edge and leans out a little. */
export const WALL = (high: number, thick: number, over = 0.05): V2[] => [
	[-0.02, -0.02],
	[0, 0],
	[0, high - 0.2],
	[over, high - 0.18],
	[over, high - 0.04],
	[-thick * 0.5, high],
	[-thick - over, high - 0.04],
	[-thick - over, high - 0.18],
	[-thick, high - 0.2],
	[-thick, -0.15]
];
/** The band of stone at the street's height that keeps the rain off the face. */
export const LEDGE = (out: number, high: number): V2[] => [
	[-0.02, -high],
	[out * 0.35, -high * 0.92],
	[out * 0.45, -high * 0.6],
	[out * 0.92, -high * 0.42],
	[out, -high * 0.3],
	[out, 0],
	[-0.1, 0.02]
];

/** The same profile along both edges, from end to end or over some stretches. */
export function edges(
	c: Clay,
	body: Body,
	profile: readonly V2[],
	skin: Skin,
	stretches: readonly (readonly [number, number])[] = [[0, body.long]]
): void {
	bothSides(c, body, (along, side) => {
		const level = (x: number) => body.level(along(x), (side * body.wide) / 2);
		for (const [a, b] of stretches) {
			const [p, q] = [along(a), along(b)];
			sweep(c, [Math.min(p, q), Math.max(p, q)], level, profile, skin);
		}
	});
}

export type Bars = {
	high: number;
	/** Metres between posts, and between the thin bars. */
	posts: number;
	bars: number;
	skin?: Skin;
	/** Width of a post. */
	post?: number;
	/** Metres in from the edge. */
	inset?: number;
	/** Rails instead of upright bars. */
	lying?: number;
};

/** An iron railing along one edge, following the street up and down. */
export function railing(
	c: Clay,
	[from, to]: readonly [number, number],
	level: (x: number) => number,
	{ high, posts, bars, skin = IRON, post = 0.07, inset = 0.12, lying = 0 }: Bars
): void {
	const n = Math.max(Math.round((to - from) / posts), 1);
	const rod = (a: V3, b: V3, w: number, h: number) => {
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
		c.at(a[0], a[1], a[2], 0, () => {
			const k = (b[1] - a[1]) / (b[0] - a[0]);
			// A rail on a slope is a box pushed up at its far end.
			const y = (x: number, v: number) => k * x + v;
			const x1 = b[0] - a[0];
			const [s, t] = [w / 2, h / 2];
			for (const z of [s, -s])
				c.flat(
					z > 0
						? [
								[0, y(0, -t), z],
								[x1, y(x1, -t), z],
								[x1, y(x1, t), z],
								[0, y(0, t), z]
							]
						: [
								[x1, y(x1, -t), z],
								[0, y(0, -t), z],
								[0, y(0, t), z],
								[x1, y(x1, t), z]
							],
					skin
				);
			c.flat(
				[
					[0, y(0, t), s],
					[x1, y(x1, t), s],
					[x1, y(x1, t), -s],
					[0, y(0, t), -s]
				],
				skin
			);
		});
		return l;
	};
	const z = -inset;
	for (let i = 0; i <= n; i++) {
		const x = from + ((to - from) * i) / n;
		if (c.detail || i % 2 === 0) box(c, [x, level(x), z], [post, high + 0.02, post], skin, 'down');
		if (i === n) break;
		const x1 = from + ((to - from) * (i + 1)) / n;
		const [y0, y1] = [level(x), level(x1)];
		rod([x, y0 + high, z], [x1, y1 + high, z], 0.07, 0.05);
		if (!lying) rod([x, y0 + 0.1, z], [x1, y1 + 0.1, z], 0.04, 0.04);
		if (!c.detail) {
			if (!lying) continue;
			rod([x, y0 + high * 0.5, z], [x1, y1 + high * 0.5, z], 0.03, 0.06);
			continue;
		}
		for (let k = 1; k <= lying; k++) {
			const u = (high * k) / (lying + 1);
			rod([x, y0 + u, z], [x1, y1 + u, z], 0.03, 0.035);
		}
		if (lying) continue;
		const m = Math.max(Math.round((x1 - x) / bars), 1);
		for (let k = 1; k < m; k++) {
			const t = k / m;
			const y = y0 + (y1 - y0) * t;
			box(c, [x + (x1 - x) * t, y + 0.1, z], [0.018, high - 0.12, 0.018], skin, 'up down');
		}
	}
}

export function railings(
	c: Clay,
	body: Body,
	how: Bars,
	stretches: readonly (readonly [number, number])[] = [[0, body.long]]
): void {
	bothSides(c, body, (along, side) => {
		const level = (x: number) => body.level(along(x), (side * body.wide) / 2);
		for (const [a, b] of stretches) {
			const [p, q] = [along(a), along(b)];
			railing(c, [Math.min(p, q), Math.max(p, q)], level, how);
		}
	});
}

export type LampKind = 'globe' | 'lantern' | 'twin' | 'mast';
/** Metres from the foot to the light, by kind. */
export const LAMP_HIGH: Record<LampKind, number> = {
	...{ globe: 4.1, lantern: 4.4 },
	...{ twin: 6, mast: 8.6 }
};

/** A lamp on a cast-iron post. */
export function lamp(c: Clay, [x, y, z]: V3, kind: LampKind, turn = 0): void {
	const high = LAMP_HIGH[kind];
	const sides = c.detail ? 10 : 4;
	if (kind === 'mast') {
		c.at(x, y, z, turn, () => mastLamp(c, high, sides));
		return;
	}
	c.at(x, y, z, turn, () => {
		lathe(
			c,
			[
				[0.2, 0],
				[0.2, 0.14],
				[0.13, 0.24],
				[0.11, 0.8],
				[0.14, 0.86],
				[0.075, 0.98],
				[0.05, high - 0.5],
				[0.08, high - 0.46],
				[0.05, high - 0.4]
			],
			IRON,
			{ sides }
		);
		const heads: number[] = kind === 'twin' ? [-0.62, 0.62] : [0];
		if (kind === 'twin') {
			box(c, [0, high - 0.44, 0], [1.3, 0.06, 0.06], IRON, 'none');
			if (c.detail)
				for (const s of heads) box(c, [s * 0.55, high - 0.62, 0], [0.05, 0.2, 0.05], IRON, 'none');
		}
		for (const s of heads) c.at(s, high, 0, 0, () => head(c, kind, sides));
	});
}

/** The tall grey mast of a street of today, its flat light on a short arm over the road. */
function mastLamp(c: Clay, high: number, sides: number): void {
	const pole: V2[] = [
		[0.1, 0],
		[0.1, 1.1],
		[0.075, 1.2],
		[0.045, high]
	];
	lathe(c, pole, STEEL, { sides });
	box(c, [0, high - 0.02, 0], [0.16, 0.1, 0.62], STEEL, 'none');
	box(c, [0, high - 0.08, 0], [0.13, 0.07, 0.52], GLOBE, 'up');
}

function head(c: Clay, kind: LampKind, sides: number): void {
	const globe = kind !== 'lantern';
	const glass: V2[] = globe
		? [-1, -0.75, -0.3, 0.3, 0.75, 1].map(
				(s): V2 => [Math.sqrt(1 - s * s) * 0.21 + 0.004, s * 0.21]
			)
		: [
				[0.1, -0.34],
				[0.2, 0.12]
			];
	lathe(c, glass, GLOBE, { sides: globe ? sides : 6, faces: !globe });
	lathe(
		c,
		globe
			? [
					[0.07, -0.42],
					[0.1, -0.24],
					[0.06, -0.19]
				]
			: [
					[0.06, -0.42],
					[0.11, -0.36],
					[0.11, -0.33]
				],
		IRON,
		{ sides }
	);
	lathe(
		c,
		globe
			? [
					[0.1, 0.18],
					[0.05, 0.25],
					[0, 0.32]
				]
			: [
					[0.25, 0.12],
					[0.2, 0.2],
					[0.07, 0.3],
					[0.03, 0.42],
					[0, 0.44]
				],
		IRON,
		{ sides: globe ? sides : 6, faces: !globe }
	);
}

/** The same stone after a hundred floods: darker and greener near the water. */
export const soaked = (s: Skin): Skin => ({
	...dim(s, 0.62),
	tint: [s.tint[0] * 0.56, s.tint[1] * 0.62, s.tint[2] * 0.52]
});
