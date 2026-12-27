// Red and pink geraniums in a box on the sill, as Munich hangs them out from May on: a dark mass
// of leaves, and near the eye the leaves and heads of flowers that stand out of it.
import { type Axes, face, type Spot } from './frame';
import { type House, pick } from './houses';
import { slab } from './moulding';
import type { Hole } from './rhythm';
import { bare, type Skin, type Soup, STUFF } from './soup';

/** How many faces the mass has along the box, and what grows out of it. */
const ALONG = 9;
const LEAVES = 34;
const HEADS = 15;
const REDS: Skin['rgb'][] = [
	[196, 36, 34],
	[214, 62, 84],
	[222, 120, 142]
];

/** A single leaf or petal: it brings its own colour, and gives way to fir in winter. */
const grown = (seed: number, rgb: Skin['rgb']): Skin => ({
	...bare(STUFF.bloom, seed, rgb),
	flags: 1
});

/** A steady run of chances for one box. */
function* chances(seed: number): Generator<number, never> {
	for (let i = 0; ; i++) yield pick(seed, 700 + i);
}

export function flowers(
	soup: Soup,
	axes: Axes,
	h: House,
	{ u, y, hx, hy, c, k }: Hole,
	near: boolean
): void {
	const box = bare(STUFF.metal, h.seed, [92, 66, 48]);
	const [y0, half] = [y - hy + 0.02, hx + 0.02];
	slab(soup, axes, [u - half, u + half], [y0, y0 + 0.16], [0.03, 0.22], box);
	const mass = bare(STUFF.bloom, pick(h.seed, 90), [70, 92, 48]);
	const wild = (i: number, salt: number) => pick(h.seed, salt + i * 7 + c * 53 + k * 131);
	// Full and high in one place, thin in the next; long tresses over the edge here and there.
	const spot = (i: number, row: number) => {
		const x = u - half - 0.1 + ((2 * half + 0.2) * i) / ALONG;
		const end = i === 0 || i === ALONG ? 0.5 : 1;
		if (row === 0)
			return axes.at(x, y0 + 0.06 - (0.08 + wild(i, 300) * 0.27) * end, 0.25 + wild(i, 301) * 0.05);
		if (row === 1) return axes.at(x, y0 + 0.15 + wild(i, 302) * 0.09, 0.28 + wild(i, 303) * 0.09);
		return axes.at(x, y0 + 0.2 + wild(i, 304) * 0.2 * end, 0.08);
	};
	// No two boxes hold the same plants: each cuts its own piece out of the picture of leaves.
	const [a0, b0] = [wild(0, 305) * 9, wild(0, 306) * 9];
	for (let i = 0; i < ALONG; i++)
		for (let row = 0; row < 2; row++) {
			const [a, b] = [a0 + i * 0.16, b0 + row * 0.3];
			face(
				soup,
				[spot(i, row), spot(i + 1, row), spot(i + 1, row + 1), spot(i, row + 1)],
				axes.way((wild(i, 307 + row) - 0.5) * 0.7, row ? 1 : 0.35, 0.6),
				mass,
				[
					[a, b],
					[a + 0.16, b],
					[a + 0.16, b + 0.3],
					[a, b + 0.3]
				]
			);
		}
	if (near) sprigs(soup, axes, h, [u - half - 0.05, u + half + 0.05], y0, wild(0, 309));
}

function sprigs(
	soup: Soup,
	axes: Axes,
	h: House,
	[from, to]: readonly [number, number],
	y0: number,
	seed: number
): void {
	const next = chances(seed);
	const any = (a: number, b: number) => a + (b - a) * next.next().value;
	/** A place on the mass: 0 where it hangs over the edge, 1 where it stands up at the pane. */
	const place = () => {
		const [x, t] = [any(from, to), any(0, 1)];
		return { x, y: y0 + 0.42 * t ** 0.7 - 0.17 + any(-0.07, 0.07), out: 0.32 - 0.22 * t * t };
	};
	for (let i = 0; i < LEAVES; i++) {
		const { x, y, out } = place();
		const tone = any(0.6, 1.25);
		const skin = grown(seed, [84 * tone, 122 * tone, 54 * tone]);
		const r = any(0.03, 0.06);
		const [turn, lift] = [any(-1, 1), any(-0.3, 0.9)];
		const at = (a: number, b: number): Spot =>
			axes.at(x + a * r, y + b * r * 0.8, out + (0.02 + 0.6 * r * (a * turn - b * lift)));
		face(soup, [at(-1, 0), at(-0.3, -1), at(0.9, -0.5), at(1, 0.4), at(0, 1)], axes.n, skin);
	}
	const red = REDS[Math.floor(pick(h.seed, 93) * REDS.length)]!;
	for (let i = 0; i < HEADS; i++) {
		const { x, y, out } = place();
		const [r, tone] = [any(0.028, 0.05), any(0.75, 1.1)];
		const skin = grown(seed, red.map((v) => v * tone) as unknown as Skin['rgb']);
		// A ball of petals, seen as the front half of an eight-sided stone.
		const top = axes.at(x, y + 0.03, out + 0.05 + r);
		const rim = [0, 1, 2, 3, 4].map((j) => {
			const a = (j / 5) * Math.PI * 2 + tone * 9;
			return [Math.cos(a), Math.sin(a)] as const;
		});
		rim.forEach(([a, b], j) => {
			const [p, q] = rim[(j + 1) % rim.length]!;
			const edge = (s: number, t: number) => axes.at(x + s * r, y + 0.03 + t * r, out + 0.05);
			face(soup, [top, edge(a, b), edge(p, q)], axes.way(a + p, b + q, 1), skin);
		});
	}
}
