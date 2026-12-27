// The roofs of the State Library as one sees them from the Alter Peter: red tiles with a hatch to
// every bay, pale mortar on the hips, a crest of small white blocks along the eaves of the front
// wing, green copper gutters on the side wings and a long band of grey sheet below their ridge.
import type { Clay, V2, V3 } from '../kit/clay';
import { limb } from '../kit/ornament';
import { box, gable, ledge, moulding } from '../kit/shapes';
import { dim, skin } from '../kit/skins';
import { plane } from './kit-ludwig';

const TILES = skin('tiles', 0x9b6552);
const SHEET = skin('copper', 0x6e7177);
const ZINC = skin('copper', 0x85898c);
const GUTTER = skin('copper', 0x84968a);
const CREST = skin('plain', 0xe0d8c6);
const MORTAR = skin('plain', 0xc9ab97);
const PANE = skin('plain', 0x4b4f55);
const RISE = 5.2;
const OVER = 0.9;

type Wing = { x0: number; x1: number; z0: number; z1: number; y: number };

/** Hatches on a slope `w` long, one to a bay, and further up the hoods the loft breathes through. */
function hatches(c: Clay, w: number, ends: number): void {
	const n = Math.max(Math.round((w - ends * 2) / 6.08), 1);
	for (let i = 0; i < n; i++) {
		const x = ends + ((i + 0.5) * (w - ends * 2)) / n;
		if (!c.detail) {
			box(c, [x, 1.7, 0.1], [1, 0.8, 0.2], PANE, 'n e w up down');
			continue;
		}
		c.at(x, 0, 0, 0, () => {
			box(c, [0, 1.65, 0.07], [1.05, 0.85, 0.14], dim(PANE, 1.5), 'n');
			box(c, [0, 1.73, 0.15], [0.85, 0.69, 0.02], PANE, 'n e w up down');
			if (i % 2) box(c, [1.4, 5.6, 0.1], [0.4, 0.3, 0.2], dim(TILES, 0.6), 'n');
		});
	}
}

/** A pitched roof along x with what lies on its two slopes. */
function wing(c: Clay, r: Wing, hips: number, band: boolean): void {
	const { x0, x1, z0, z1, y } = r;
	gable(c, [x0, z0, x1, z1], y, RISE, TILES, { hips: [hips, hips], over: OVER });
	const mid = (z0 + z1) / 2;
	const low = y - (OVER * RISE) / ((z1 - z0) / 2);
	for (const s of [1, -1]) {
		const z = s > 0 ? z1 + OVER : z0 - OVER;
		const [a, b]: [V3, V3] = [
			[s > 0 ? x0 : x1, low, z],
			[s > 0 ? x1 : x0, low, z]
		];
		plane(c, a, b, [a[0], y + RISE, mid], (w, h) => {
			hatches(c, w, hips);
			if (!band) return;
			const [y0, y1] = [h - 3.3, h - 1.1];
			c.flat(
				[
					[0, y0, 0.16],
					[w, y0, 0.16],
					[w, y1, 0.16],
					[0, y1, 0.16]
				],
				SHEET
			);
		});
	}
	if (!hips) return;
	for (const [u, v] of [
		[x0 - OVER, x0 + hips],
		[x1 + OVER, x1 - hips]
	] as const)
		for (const z of [z0 - OVER, z1 + OVER])
			limb(c, [u, low, z], [v, y + RISE, mid], 0.14, MORTAR, 1, c.detail ? 6 : 3);
	if (c.detail) limb(c, [x0 + hips, y + RISE, mid], [x1 - hips, y + RISE, mid], 0.13, MORTAR, 1);
}

/** Small white blocks like battlements, close together, along a run of the eaves. */
function crest(c: Clay, a: V2, b: V2, y: number): void {
	c.along(a, b, y, (w) => {
		const run: V2[] = [
			[-0.95, 0.95],
			[w + 0.95, 0.95]
		];
		moulding(c, run, -0.32, ledge(0.12, 0.34), CREST, false);
		if (!c.detail) return;
		const n = Math.round((w + 1.9) / 0.98);
		for (let i = 0; i < n; i++) {
			const x = -0.95 + ((i + 0.5) * (w + 1.9)) / n;
			box(c, [x, 0, 0.88], [0.46, 0.38, 0.22], CREST, 'n down');
		}
	});
}

/** The gutter of a side wing: a bead of green copper with its own shadow. */
function gutter(c: Clay, a: V2, b: V2, y: number): void {
	const trough: V2[] = [
		[0.75, 0],
		[1.12, 0.08],
		[1.12, 0.34],
		[0.9, 0.4]
	];
	moulding(c, [a, b], y - 0.3, c.detail ? trough : trough.slice(1, 3), GUTTER, false);
}

/** All five roofs over walls that end at `top`; the front wing is `half` to both sides. */
export function roofs(c: Clay, half: number, top: number): void {
	const y = top + 0.5;
	wing(c, { x0: -half, x1: half, z0: -18.6, z1: 0, y }, 9.3, false);
	wing(c, { x0: -half, x1: half, z0: -78, z1: -59.6, y }, 9.3, false);
	for (const [x0, x1] of [
		[-74.6, -54.8],
		[54.2, 74.3]
	] as const)
		c.at(0, 0, 0, Math.PI / 2, () =>
			wing(c, { x0: -69, x1: -9, z0: -x1, z1: -x0, y: y - 0.02 }, 0, true)
		);
	// The wing between the courtyards was rebuilt with a lower roof of sheet metal.
	c.at(0, 0, 0, Math.PI / 2, () =>
		gable(c, [-64, -9.1, -14, 9.3], y - 0.3, 2.6, ZINC, { over: 0.3 })
	);
	const corners: V2[] = [
		[-half, -18.6],
		[-half, 0],
		[half, 0],
		[half, -18.8]
	];
	for (let i = 0; i < 3; i++) crest(c, corners[i]!, corners[i + 1]!, top);
	gutter(c, [74.3, -18.8], [74.3, -59.4], top);
	gutter(c, [-74.6, -59.4], [-74.6, -18.6], top);
}
