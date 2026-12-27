// What the room of a tram or a bus is made of, and the small tools its parts are built with. Every
// place is told as in ride.ts: metres to the left of the body's middle, over the rails, and ahead.
import type { Form, P3, Stuff } from '../../under/form';
import type { Cabin } from '../ride';

/** The grain of a surface, as light.glsl.ts draws it. */
export const GRAIN = {
	plain: 0,
	floor: 1,
	cloth: 2,
	panel: 3,
	tread: 4,
	bellows: 5,
	metal: 6,
	/** The outside of a door leaf: it stands in the light of the street. */
	outer: 7,
	/** The panes of the windows as the street sees them; from inside move/glass.ts draws them. */
	window: 8,
	/** The pavement before a door, where the light of the room falls out at night. */
	shine: 9
} as const;
/** What shines by itself, or carries a part of the sheet of writing. */
export const GLOW = { none: 0, lamp: 1, screen: 2, paper: 3, red: 4, green: 5 } as const;

const of = (
	hex: number,
	rough: number,
	grain: keyof typeof GRAIN = 'plain',
	glow: keyof typeof GLOW = 'none',
	metal = 0
): Stuff => {
	const part = (k: number) => {
		const v = ((hex >> k) & 255) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	};
	const colour: P3 = [part(16), part(8), part(0)];
	// The dark world under the streets counts other grains and lights by the same names.
	return { colour, rough, metal, grain: GRAIN[grain], glow: GLOW[glow] } as Stuff;
};

export const S = {
	floor: of(0x8a8d90, 0.42, 'floor'),
	edge: of(0xe3ab0e, 0.55, 'tread'),
	skirt: of(0x62676c, 0.6, 'panel'),
	panel: of(0xd4d6d3, 0.42, 'panel'),
	/** The wall between two windows, a shade darker, and the ceiling. */
	post: of(0xc3c6c5, 0.45, 'panel'),
	ceiling: of(0xe4e4df, 0.5, 'panel'),
	rubber: of(0x27292b, 0.72),
	seam: of(0x26282b, 0.8),
	slot: of(0x0d0e0f, 0.9),
	lamp: of(0xfff3e0, 0.4, 'plain', 'lamp'),
	pole: of(0xf0b010, 0.3),
	steel: of(0x9a9ea1, 0.32, 'metal', 'none', 1),
	shell: of(0x858b90, 0.5),
	cloth: of(0x2c5096, 0.95, 'cloth'),
	box: of(0x6a7177, 0.45),
	machine: of(0x2f639c, 0.35),
	dark: of(0x2c2f33, 0.6),
	desk: of(0x3b3f44, 0.7),
	bellows: of(0x5d6165, 0.85, 'bellows'),
	plate: of(0x8b8f92, 0.4, 'tread', 'none', 0.6),
	grip: of(0x3c4044, 0.5),
	screen: of(0x050607, 0.15, 'plain', 'screen'),
	paper: of(0xf0f0ea, 0.5, 'plain', 'paper'),
	red: of(0xc4150f, 0.35, 'plain', 'red'),
	green: of(0x1fae4c, 0.35, 'plain', 'green'),
	outerBlue: of(0x2070b0, 0.3, 'outer'),
	outerDark: of(0x141516, 0.4, 'outer'),
	/** Glass that is part of the second, clear geometry: colour is what it swallows. */
	clear: of(0xe8efee, 0.05),
	smoked: of(0x2a2f33, 0.05),
	window: of(0xe8efee, 0.05, 'window'),
	shine: of(0xffffff, 0.9, 'shine')
} as const;

/** The measures of one room, which all its parts share. */
export type Plan = {
	cabin: Cabin;
	bus: boolean;
	up: number;
	top: number;
	/** From the middle to the lining between the windows, and to the panes. */
	wall: number;
	pane: number;
	/** The two ends of its lining. */
	back: number;
	front: number;
	/** Posts between the windows, metres ahead of the middle, back to front. */
	posts: readonly number[];
	body: Form;
	glass: Form;
};

export const quadUv: [number, number][] = [
	[0, 0],
	[1, 0],
	[1, 1],
	[0, 1]
];

/** A bent sheet that runs along the car: a cross section of [across, up] pulled from z0 to z1. */
export function along(
	f: Form,
	side: 1 | -1,
	line: readonly (readonly [number, number])[],
	z0: number,
	z1: number,
	cuts = 1
): void {
	const n = Math.max(1, cuts);
	const rows = line.map(([x, y]) =>
		Array.from({ length: n + 1 }, (_, i): P3 => [side * x, y, z0 + ((z1 - z0) * i) / n])
	);
	f.grid(rows, true);
}

/** A window's round corners: points around a hole, each with the corner of the wall it hangs on. */
export function hole(
	[a0, b0]: readonly [number, number],
	[a1, b1]: readonly [number, number],
	r: number
): { at: [number, number]; corner: 0 | 1 | 2 | 3 }[] {
	const out: { at: [number, number]; corner: 0 | 1 | 2 | 3 }[] = [];
	const mid: [number, number][] = [
		[a1 - r, b1 - r],
		[a0 + r, b1 - r],
		[a0 + r, b0 + r],
		[a1 - r, b0 + r]
	];
	for (const corner of [0, 1, 2, 3] as const)
		for (let i = 0; i <= 5; i++) {
			const t = ((corner + i / 5) * Math.PI) / 2;
			const [m, n] = mid[corner]!;
			out.push({ at: [m + Math.cos(t) * r, n + Math.sin(t) * r], corner });
		}
	return out;
}

/** Where the points of a sheet with a hole go: from [along, up] and how far out to a place. */
type Put = (z: number, y: number, out: number) => P3;
/** A sheet from corner to corner with a round-cornered hole, and the rubber that lines it. */
export function pierced(
	f: Form,
	put: Put,
	[z0, y0, z1, y1]: readonly [number, number, number, number],
	inset: readonly [number, number, number, number],
	{ r = 0.07, deep = 0.034, wall = S.post, rubber = S.rubber, leaf = 0 } = {}
): void {
	const ring = hole([z0 + inset[0], y0 + inset[1]], [z1 - inset[2], y1 - inset[3]], r);
	const corners: [number, number][] = [
		[z1, y1],
		[z0, y1],
		[z0, y0],
		[z1, y0]
	];
	const m = [(z0 + z1) / 2, (y0 + y1) / 2] as const;
	const wider = ([z, y]: [number, number]): [number, number] => [
		z + Math.sign(z - m[0]) * 0.016,
		y + Math.sign(y - m[1]) * 0.016
	];
	ring.forEach((p, i) => {
		const q = ring[(i + 1) % ring.length]!;
		const [a, b] = [corners[p.corner]!, corners[q.corner]!];
		f.of(wall, leaf);
		if (p.corner === q.corner) f.tri(put(...a, 0), put(...q.at, 0), put(...p.at, 0));
		else f.quad(put(...a, 0), put(...b, 0), put(...q.at, 0), put(...p.at, 0));
		f.of(rubber, leaf);
		const [v, w] = [wider(p.at), wider(q.at)];
		f.quad(put(...v, -0.007), put(...w, -0.007), put(...q.at, -0.007), put(...p.at, -0.007));
		f.quad(put(...p.at, -0.007), put(...q.at, -0.007), put(...q.at, deep), put(...p.at, deep));
		f.quad(put(...v, 0), put(...w, 0), put(...w, -0.007), put(...v, -0.007));
	});
}

/** A round bar that bends softly through its points. */
export function tube(f: Form, points: P3[], r = 0.016, sides = 10): void {
	f.bar(points, r, sides);
}

/** The same way with its corners bent round, as a tube is that comes from the machine. */
export function bent(way: readonly P3[], radius: number, steps = 4): P3[] {
	const out: P3[] = [way[0]!];
	for (let i = 1; i + 1 < way.length; i++) {
		const [a, b, c] = [way[i - 1]!, way[i]!, way[i + 1]!];
		const cut = (to: P3): P3 => {
			const d = to.map((v, k) => v - b[k]!);
			const t = Math.min(radius / Math.max(Math.hypot(d[0]!, d[1]!, d[2]!), 1e-6), 0.48);
			return [b[0] + d[0]! * t, b[1] + d[1]! * t, b[2] + d[2]! * t];
		};
		const [from, to] = [cut(a), cut(c)];
		for (let n = 0; n <= steps; n++) {
			const t = n / steps;
			const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
			out.push([0, 1, 2].map((k) => u * from[k]! + v * b[k]! + w * to[k]!) as P3);
		}
	}
	out.push(way[way.length - 1]!);
	return out;
}
