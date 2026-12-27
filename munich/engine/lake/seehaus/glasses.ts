// Models of what stands on the tables: mugs of a litre, tall half litres, foam, pretzels, plates,
// trays, mats. Sizes are those of the real things: a litre mug is 19 cm high and 10 across.
import { Mould, type V2, type V3 } from './mould';

export const MUG = { high: 0.19, r: 0.052, wall: 0.006 } as const;
export const HALF = { high: 0.235, r: 0.037, wall: 0.003 } as const;

const AMBER: V3 = [0.5, 0.235, 0.02];
const FOAM: V3 = [0.95, 0.91, 0.82];

/** Beer and its foam, drawn for a full glass; an emptier one is the same, pressed flat. */
export function drink(kind: 'mug' | 'half', sides: number, tint = AMBER): Mould {
	const m = new Mould();
	const { high, r, wall } = kind === 'mug' ? MUG : HALF;
	const inner = r - wall;
	const [foot, top] = [0.014, high * 0.78];
	const wide = (y: number) =>
		kind === 'mug' ? inner : inner * (0.66 + 0.36 * Math.sin((y / high) * 2.1));
	m.tint = tint;
	const body: V2[] = [
		[0.004, foot],
		[wide(foot) * 0.94, foot + 0.002]
	];
	for (let i = 1; i <= 4; i++) body.push([wide((top * i) / 4), foot + ((top - foot) * i) / 4]);
	m.turned([0, 0, 0], body, sides);
	m.tint = FOAM;
	const rim = wide(high);
	m.turned(
		[0, 0, 0],
		[
			[rim * 1.005, top],
			[rim * 1.01, high - 0.006],
			[rim * 0.93, high + 0.005],
			[rim * 0.5, high + 0.012],
			[0.001, high + 0.01]
		],
		sides
	);
	return m;
}

/** The glass around it, with a thick foot; the mug's handle, and its round dimples as facets. */
export function vessel(kind: 'mug' | 'half', sides: number): Mould {
	const m = new Mould();
	const { high, r } = kind === 'mug' ? MUG : HALF;
	if (kind === 'half') {
		const wide = (y: number) => r * (0.7 + 0.34 * Math.sin((y / high) * 2.1));
		const line: V2[] = [
			[0.001, 0.001],
			[r * 0.82, 0],
			[r * 0.84, 0.008]
		];
		for (let i = 1; i <= 6; i++) line.push([wide((high * i) / 6), (high * i) / 6]);
		line.push([wide(high) - 0.002, high]);
		return m.turned([0, 0, 0], line, sides);
	}
	const line: V2[] = [
		[0.001, 0.001],
		[r * 0.96, 0],
		[r * 1.03, 0.008]
	];
	// Two rows of dimples: the wall goes in and out, which breaks up the light.
	for (let i = 0; i <= 8; i++)
		line.push([r * (1 - 0.045 * Math.sin((i / 8) * Math.PI * 2) ** 2), 0.02 + i * 0.0165]);
	line.push([r, high - 0.004], [r - 0.003, high], [r - 0.006, high - 0.004]);
	m.turned([0, 0, 0], line, sides);
	const bow: V3[] = [];
	for (let i = 0; i <= 8; i++) {
		const a = (i / 8) * Math.PI;
		bow.push([r + Math.sin(a) ** 0.6 * 0.042, 0.095 + Math.cos(a) * 0.06, 0]);
	}
	return m.tube(bow, 0.0075, sides > 10 ? 7 : 5);
}

/** A pretzel lies flat: thick bow below, thin crossed arms, a cut that broke open pale. */
export function pretzel(fine: boolean): Mould {
	const m = new Mould();
	const path: V3[] = [];
	const thick: number[] = [];
	const n = fine ? 34 : 16;
	for (let i = 0; i <= n; i++) {
		const t = (i / n) * 2 - 1;
		const a = t * 3.75;
		// Both arms come round the bow, cross in the middle and rest on it.
		const inwards = Math.max(Math.abs(t) - 0.55, 0) / 0.45;
		const r = 0.085 * (1 - inwards * 0.62);
		path.push([
			Math.sin(a) * r * 1.12,
			0.013 + (Math.abs(t) > 0.72 ? 0.012 : 0),
			Math.cos(a) * r * 0.86 + inwards * 0.05
		]);
		thick.push(0.0068 + 0.0125 * Math.exp(-((t / 0.36) ** 2)));
	}
	m.tint = [0.34, 0.125, 0.032];
	m.tube(path, thick, fine ? 9 : 5);
	m.tint = [0.72, 0.5, 0.27];
	m.box([0, 0.031, 0.073], [0.062, 0.004, 0.011]);
	if (!fine) return m;
	m.tint = [0.85, 0.84, 0.8];
	for (let i = 0; i < 26; i++) {
		const p = path[3 + ((i * 11) % (n - 6))]!;
		const a = i * 2.4;
		m.box(
			[p[0] + Math.cos(a) * 0.006, p[1] + 0.012, p[2] + Math.sin(a) * 0.006],
			[0.003, 0.003, 0.003],
			a
		);
	}
	return m;
}

/** A plate and what is left on it: 0 a roast with potato salad, 1 cheese and bread, 2 bones. */
export function plate(what: 0 | 1 | 2): Mould {
	const m = new Mould();
	m.tint = [0.82, 0.81, 0.77];
	const profile: V2[] = [
		[0.07, 0],
		[0.085, 0.006],
		[0.128, 0.019],
		[0.126, 0.021],
		[0.083, 0.009],
		[0.001, 0.008]
	];
	m.turned([0, 0, 0], profile, 18);
	const lump = (x: number, z: number, r: number, h: number, tint: V3) => {
		m.tint = tint;
		m.turned(
			[x, 0.008, z],
			[
				[r, 0],
				[r * 0.95, h * 0.5],
				[r * 0.6, h * 0.92],
				[0.001, h]
			],
			9
		);
	};
	if (what === 0) {
		lump(-0.03, 0.01, 0.052, 0.036, [0.32, 0.13, 0.035]);
		lump(-0.055, -0.03, 0.03, 0.026, [0.38, 0.17, 0.05]);
		lump(0.045, -0.02, 0.042, 0.022, [0.62, 0.5, 0.24]);
		lump(0.03, 0.045, 0.028, 0.014, [0.16, 0.27, 0.06]);
	} else if (what === 1) {
		lump(-0.03, 0, 0.036, 0.03, [0.72, 0.44, 0.2]);
		lump(0.04, 0.02, 0.032, 0.012, [0.76, 0.68, 0.42]);
		lump(0.02, -0.045, 0.026, 0.016, [0.45, 0.08, 0.05]);
	} else {
		lump(0.01, -0.01, 0.024, 0.012, [0.3, 0.16, 0.06]);
		m.tint = [0.86, 0.85, 0.82];
		m.box([-0.03, 0.018, 0.03], [0.07, 0.012, 0.05], 0.6);
	}
	return m;
}

/** The brown tray everybody carries from the stalls, 46 by 34. */
export function tray(): Mould {
	const m = new Mould();
	m.tint = [0.16, 0.075, 0.035];
	m.box([0, 0.004, 0], [0.45, 0.006, 0.33]);
	for (const s of [-1, 1]) {
		m.box([0, 0.012, s * 0.166], [0.46, 0.02, 0.008]);
		m.box([s * 0.226, 0.012, 0], [0.008, 0.02, 0.33]);
	}
	return m;
}
