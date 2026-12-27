// The stonework that makes a quay of a wall: the cap that lies on it, the rough foot of rubble
// concrete the river washes, and the old buttresses along the Isar. Each is a way to join two
// marks along a wall; walls.ts walks the outline and calls them.

export type Mark = {
	x: number;
	z: number;
	/** The way to the water, one metre long. */
	outX: number;
	outZ: number;
	top: number;
	foot: number;
	/** Height of the water. */
	wet: number;
	along: number;
	/** 1 or -1: on which side of the outline the water lies. */
	side: number;
	/** A quay of the Isar, tall enough for a foot and buttresses. */
	great: boolean;
	/** No wall at all but a grown bank. */
	grown: boolean;
};
export type Shape = { at: number[]; stone: number[]; faces: number[] };
export type Join = (shape: Shape, a: Mark, b: Mark) => void;

/** Metres the cap reaches back over the lawn's own hem, and how far its front hangs over. */
const BACK = 0.42;
const LAP = 0.05;
const THICK = 0.24;
/** Metres the earth stands behind a grown bank's outline. */
const HEM = 0.25;
/** Told to the shader with the wall's height: what kind of stone this is. */
const RUBBLE = 100;
const BLOCKS = 200;
const EARTH = 300;
const IRON = 400;
/** Metres from buttress to buttress, and half the width of one: from a photograph of May 2025. */
const EVERY = 6;
const HALF = 0.38;

type Corner = readonly [x: number, y: number, z: number, along: number];

/** Four corners: two at one mark, two at the next. */
function quad({ at, stone, faces }: Shape, four: readonly Corner[], m: Mark, kind: number): void {
	const n = at.length / 3;
	for (const [x, y, z, along] of four) {
		at.push(x, y, z);
		stone.push(along, y - m.wet, m.top - m.wet + kind);
	}
	if (m.side > 0) faces.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
	else faces.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
}
const spot = (m: Mark, out: number, y: number): Corner => [
	m.x + m.outX * out,
	y,
	m.z + m.outZ * out,
	m.along
];

export const face: Join = (shape, a, b) => {
	if (a.grown || b.grown) return;
	quad(
		shape,
		[a, b].flatMap((m) => [spot(m, 0, m.top), spot(m, 0, m.foot)]),
		a,
		0
	);
};

/**
 * Earth behind a grown bank. From far away the bank is drawn with so few points that its line falls
 * short of the lawn's, and through the gap one would look under the city.
 */
export const hem: Join = (shape, a, b) => {
	if (a.grown || b.grown)
		quad(
			shape,
			[a, b].flatMap((m) => [spot(m, -HEM, m.top - 0.12), spot(m, -HEM, m.wet - 0.5)]),
			a,
			EARTH
		);
};

/** The cap: its flat top and its front, a little proud, so that it throws a line of shadow. */
export const cap: Join = (shape, a, b) => {
	if (a.grown || b.grown) return;
	const strip = (out0: number, y0: number, out1: number, y1: number) =>
		quad(
			shape,
			[a, b].flatMap((m) => [spot(m, out0, m.top + y0), spot(m, out1, m.top + y1)]),
			a,
			0
		);
	strip(-BACK, 0.002, LAP, 0.002);
	strip(LAP, 0.002, LAP, -THICK);
	strip(LAP, -THICK, 0, -THICK);
};

export const foot: Join = (shape, a, b) => {
	if (!a.great || !b.great) return;
	const line = [
		[0, 0.74],
		[0.3, 0.52],
		[0.62, -0.7]
	] as const;
	for (let i = 1; i < line.length; i++) {
		const [[out0, y0], [out1, y1]] = [line[i - 1]!, line[i]!];
		const four = [a, b].flatMap((m) => [spot(m, out0, m.wet + y0), spot(m, out1, m.wet + y1)]);
		quad(shape, four, a, RUBBLE);
	}
};

export const buttress: Join = (shape, a, b) => {
	const next = Math.ceil(a.along / EVERY) * EVERY;
	if (!a.great || !b.great || next >= b.along || b.along - a.along < 2 * HALF) return;
	const t = (next - a.along) / (b.along - a.along);
	const [wx, wz] = [(b.x - a.x) / (b.along - a.along), (b.z - a.z) / (b.along - a.along)];
	const [cx, cz] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
	const top = a.top - THICK - 0.12;
	const at = (u: number, out: number, y: number): Corner => [
		cx + wx * u + a.outX * out,
		y,
		cz + wz * u + a.outZ * out,
		next + u
	];
	const [head, toe] = [0.2, 0.44];
	const low = a.wet - 0.7;
	quad(
		shape,
		[at(-HALF, head, top), at(-HALF, toe, low), at(HALF, head, top), at(HALF, toe, low)],
		a,
		BLOCKS
	);
	quad(
		shape,
		[at(-HALF, 0, top), at(-HALF, 0, low), at(-HALF, head, top), at(-HALF, toe, low)],
		a,
		BLOCKS
	);
	quad(
		shape,
		[at(HALF, head, top), at(HALF, toe, low), at(HALF, 0, top), at(HALF, 0, low)],
		a,
		BLOCKS
	);
	quad(
		shape,
		[at(-HALF, 0, top + 0.1), at(-HALF, head, top), at(HALF, 0, top + 0.1), at(HALF, head, top)],
		a,
		0
	);
};

/** Where the quay before the museum is a public walk: x and z, from and to. */
const WALK = { x: [312, 399], z: [890, 968] } as const;
const POST = 2;
const HIGH = 1.08;
/** Heights of the bars over the cap, and half the thickness of each. */
const BARS = [
	[HIGH, 0.024],
	[0.86, 0.011],
	[0.64, 0.011],
	[0.42, 0.011],
	[0.2, 0.011]
] as const;
const SET_BACK = 0.14;

/** The iron railing along the walk before the museum: posts, a hand rail and four thin bars. */
export const rail: Join = (shape, a, b) => {
	const inside = ({ x, z }: Mark) =>
		x > WALK.x[0] && x < WALK.x[1] && z > WALK.z[0] && z < WALK.z[1];
	if (!a.great || !b.great || !inside(a) || !inside(b)) return;
	const strip = (out0: number, y0: number, out1: number, y1: number) =>
		quad(
			shape,
			[a, b].flatMap((m) => [spot(m, out0, m.top + y0), spot(m, out1, m.top + y1)]),
			a,
			IRON
		);
	for (const [y, half] of BARS) {
		strip(-SET_BACK + half, y + half, -SET_BACK + half, y - half);
		strip(-SET_BACK - half, y - half, -SET_BACK - half, y + half);
		strip(-SET_BACK - half, y + half, -SET_BACK + half, y + half);
	}
	const long = b.along - a.along;
	const [wx, wz] = [(b.x - a.x) / long, (b.z - a.z) / long];
	for (let at = Math.ceil(a.along / POST) * POST; at < b.along; at += POST) {
		const t = (at - a.along) / long;
		const top = a.top + (b.top - a.top) * t;
		const corner = (u: number, out: number, y: number): Corner => [
			a.x + wx * (at - a.along + u) + a.outX * (out - SET_BACK),
			top + y,
			a.z + wz * (at - a.along + u) + a.outZ * (out - SET_BACK),
			at + u
		];
		const e = 0.02;
		for (const [u0, o0, u1, o1] of [
			[-e, e, e, e],
			[e, e, e, -e],
			[e, -e, -e, -e],
			[-e, -e, -e, e]
		] as const)
			quad(
				shape,
				[corner(u0, o0, HIGH), corner(u0, o0, 0), corner(u1, o1, HIGH), corner(u1, o1, 0)],
				a,
				IRON
			);
	}
};
