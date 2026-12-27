// The ways into the six courts of the Neues Rathaus: from Marienplatz through the gate under the
// tower into the Prunkhof, and from there through the wings into the others. Here is where
// they run, and the vaulted passages themselves.
import type { HeightAt } from '../../../city/height';
import type { Clay, V2, V3 } from '../kit/clay';
import { paving, type Way } from '../kit/fort';
import { type Head, type Opening, outline } from '../kit/openings';
import { box } from '../kit/shapes';
import { BRONZE, OAK, PANES, type Skin } from '../kit/skins';
import { LIME, SMOOTH } from './rathaus-bays';

/** One end of a passage: the middle of its foot, and the way its wall runs, from left to right for
 * whoever stands before it. */
type Mouth = { at: V2; along: V2 };
type Passage = { from: Mouth; to: Mouth; wide: number; high: number; head: Head; gate?: boolean };

/** The one from Marienplatz begins behind the porch of the tower; its floor is the square's. */
export const PASSAGES: readonly Passage[] = [
	{
		from: { at: [-0.73, -8.04], along: [0.95, 0.3125] },
		to: { at: [4.52, -24], along: [-0.952, -0.3062] },
		wide: 3.8,
		high: 5.8,
		head: 'point',
		gate: true
	},
	{
		from: { at: [29.1, -48.55], along: [-0.393, 0.9196] },
		to: { at: [39.4, -45.45], along: [0.2941, -0.9558] },
		wide: 3.4,
		high: 4.1,
		head: 'low'
	},
	{
		from: { at: [61.95, -47.17], along: [0.9447, 0.3279] },
		to: { at: [65.2, -57.12], along: [-0.9493, -0.3142] },
		wide: 3.2,
		high: 4,
		head: 'low'
	},
	{
		from: { at: [28.2, -55.55], along: [0.947, 0.3203] },
		to: { at: [31.53, -65.43], along: [-0.9767, -0.2147] },
		wide: 3.2,
		high: 4,
		head: 'low'
	},
	{
		from: { at: [48.9, -35.79], along: [-0.9475, -0.3197] },
		to: { at: [42.8, -17.93], along: [0.9487, 0.3162] },
		wide: 3,
		high: 3.6,
		head: 'low'
	},
	{
		from: { at: [63.9, -30.72], along: [-0.9475, -0.3197] },
		to: { at: [58.1, -13.45], along: [0.9444, 0.3289] },
		wide: 3,
		high: 3.6,
		head: 'low'
	}
];

/** Metres a way reaches past the walls it leads through; the first one past the tower's porch. */
const [OVER, PORCH] = [0.3, 3.2];
/** What the map has to open, for whoever walks. A shoulder's breadth stays free of the walls. */
export const rathausWays: readonly Way[] = PASSAGES.map(({ from, to, wide }, i) => {
	const [dx, dz] = [to.at[0] - from.at[0], to.at[1] - from.at[1]];
	const l = Math.hypot(dx, dz);
	const back = (i ? OVER : PORCH) / l;
	return {
		from: [from.at[0] - dx * back, from.at[1] - dz * back],
		to: [to.at[0] + (dx * OVER) / l, to.at[1] + (dz * OVER) / l],
		wide: wide - 0.3
	};
});

/** The gates in a court's wall that runs from a to b, as openings of that wall. */
export function gatesOn(a: V2, b: V2, sunk: number): Opening[] {
	const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
	return PASSAGES.flatMap(({ from, to, wide, high, head }) =>
		[from, to].flatMap(({ at: [x, z] }): Opening[] => {
			const along = (x - a[0]) * ux + (z - a[1]) * uz;
			const off = Math.abs((x - a[0]) * uz - (z - a[1]) * ux);
			if (off > 0.5 || along < wide / 2 || along > l - wide / 2) return [];
			return [{ x: along, y: 0, w: wide, h: high + sunk, head }];
		})
	);
}

/** The line of an arch at a share `t` of a passage, laid on the map; `by` makes it wider. */
function rib({ from, to, wide, high, head }: Passage, c: Clay, t: number, y: number, by = 0) {
	const ring = outline({ x: 0, y: -1, w: wide, h: high + 1, head }, c.detail, by);
	// Seen from the other end left is right: the far mouth's line is turned round.
	const mix = (k: 0 | 1, u: V2, v: V2) => u[k] + (v[k] - u[k]) * t;
	const back: V2 = [-to.along[0], -to.along[1]];
	const [ox, oz] = [mix(0, from.at, to.at), mix(1, from.at, to.at)];
	const [ax, az] = [mix(0, from.along, back), mix(1, from.along, back)];
	return ring.map(([x, h]): V3 => [ox + ax * x, y + h, oz + az * x]);
}

const strip = (c: Clay, a: V3[], b: V3[], skin: Skin, [p, q]: V2) => {
	for (let i = 1; i < a.length; i++) {
		const j = (i + 1) % a.length;
		c.flat([a[i]!, a[j]!, b[j]!, b[i]!], skin, { shade: [p, p, q, q] });
	}
};

/** Daylight comes in from both mouths and is spent in the middle. */
const light = (t: number) => 0.95 - 0.42 * Math.sin(t * Math.PI);

/** Two wings of oak, folded back against the walls behind the mouth. */
function wings(c: Clay, p: Passage, y: number): void {
	const { at, along } = p.from;
	const half = p.wide / 2;
	const arch = outline({ x: 0, y: 0.06, w: p.wide, h: p.high - 0.16, head: p.head }, c.detail);
	const right = arch.filter(([x, h]) => x > -0.01 && h > 0.07);
	for (const side of [-1, 1]) {
		const spot = (deep: number, h: number, thick: number): V3 => {
			const s = side * (half - thick);
			return [
				at[0] + along[0] * s + along[1] * deep,
				y + h,
				at[1] + along[1] * s - along[0] * deep
			];
		};
		const leaf = [[half, 0.06] as V2, ...right, [0, 0.06] as V2];
		const face = leaf.map(([x, h]) => spot(0.35 + half - x, h, 0.17));
		c.flat(side > 0 ? face : face.reverse(), OAK);
		const [low, high] = [0.06, p.high - 0.3];
		const edge = [spot(0.35 + half, low, 0.17), spot(0.35 + half, low, 0.02)];
		const over = [spot(0.35 + half, high, 0.02), spot(0.35 + half, high, 0.17)];
		c.flat(side > 0 ? [...edge, ...over] : [...edge, ...over].reverse(), OAK);
	}
}

/** Walls, vault, ribs, lanterns and paving of all passages; `y` is the height of their floor. */
export function passages(c: Clay, ground: HeightAt, y: number): void {
	PASSAGES.forEach((p, k) => {
		const long = Math.hypot(p.to.at[0] - p.from.at[0], p.to.at[1] - p.from.at[1]);
		const n = Math.max(Math.round(long / 2.8), 2);
		for (let i = 0; i < n; i++) {
			const [t, u] = [i / n, (i + 1) / n];
			strip(c, rib(p, c, t, y), rib(p, c, u, y), k ? SMOOTH : LIME, [light(t), light(u)]);
		}
		if (c.detail)
			for (let i = 1; i < n; i++) {
				const [t, by] = [i / n, 0.17 / long];
				const [a, b] = [rib(p, c, t - by, y, -0.13), rib(p, c, t + by, y, -0.13)];
				const l = light(t);
				strip(c, a, b, SMOOTH, [l, l]);
				strip(c, rib(p, c, t - by, y), a, SMOOTH, [l, l]);
				strip(c, b, rib(p, c, t + by, y), SMOOTH, [l * 0.9, l * 0.9]);
			}
		if (p.gate) wings(c, p, y);
		for (const t of long > 14 ? [0.28, 0.72] : [0.5]) {
			const [x, z] = [0, 1].map((i) => p.from.at[i]! + (p.to.at[i]! - p.from.at[i]!) * t);
			box(c, [x!, y + p.high - 1.15, z!], [0.3, 0.46, 0.3], PANES);
			box(c, [x!, y + p.high - 0.69, z!], [0.4, 0.07, 0.4], BRONZE);
			box(c, [x!, y + p.high - 0.62, z!], [0.03, 0.62, 0.03], BRONZE);
		}
		const way = rathausWays[k]!;
		paving(c, ground, way.from, way.to, p.wide);
	});
}
