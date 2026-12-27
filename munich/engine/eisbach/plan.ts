// The standing wave of the Eisbach and its place, as numbers everybody shares: walls, kerbs, deck,
// bridge, queues, trees, and the shape of the water, once for the surfer and once for the card.
//
// h is metres over ZERO, the stream's level right below the wave. Where a number is from:
// (map)     the open map's corners, metres east and south of Marienplatz.
// (may14)   SurfingInTheEnglishGardenMunich.JPG, May 2014, through a camera solved against the
//           mapped kerb and the people on it: about 0.5 m across the stream, 1.5 m along it.
// (nov22)   "Surfer auf der Eisbachwelle Bild 4", 19 November 2022, the same way, about 1 m.
// (assumed) by eye or common knowledge, not measured.
import type { Pt } from '../../city/geo';
import type { Water } from '../water/surface';

export const ZERO = -12.05;
/** x, z, height over ZERO. */
export type P3 = readonly [x: number, z: number, h: number];

/** River edge of deck and kerb, from the bridge down the stream (map); heights (may14, nov22). */
export const WEST: readonly P3[] = [
	[905.2, -670, 0.6],
	[906.5, -684.3, 0.6],
	[903.4, -688, 0.45],
	[903.6, -705.9, 0.45],
	[904.6, -730, 0.45]
];
export const EAST: readonly P3[] = [
	[916.5, -666.3, 2.7],
	[917.65, -679.5, 2.7],
	[917.66, -679.6, 0.45],
	[918.3, -687.3, 0.45],
	[919.6, -724.8, 0.45],
	[919.5, -730, 0.45]
];
/** The stretch this place draws, along z. */
export const STRETCH = { south: -670.5, north: -730 } as const;

/** The bridge's face runs along one mapped line; its heights are (nov22), +-0.4 m. */
export const BRIDGE = {
	west: [894.8, -673.4] as Pt,
	east: [920.4, -665] as Pt,
	/** Both ends of the open mouth, and the crown of its arch. */
	mouth: [905.2, 916.5] as Pt,
	crown: 2,
	/** The smaller arch over the shallow water behind the deck. */
	side: { from: 901.6, to: 904.4, crown: 1.2 },
	...{ band: 2.8, footway: 3.4, top: 4.4 },
	/** The parapet ends in the west in a post with a stone ball. */
	ball: [900.7, -671.5, 5.1] as P3
} as const;
/** The bridge's face at a place across the stream. */
export const bridgeZ = (x: number): number => -670 + (x - 905.2) * 0.3274;

/** Timber deck in the west: river edge is WEST. It is wide where the queue stands and only two dark
 * beams nearer to the bridge; behind it ankle-deep brown water over concrete, up to INNER. */
export const DECK = { wide: 1.7, from: -679, to: -684.3, top: 0.6, beams: -670.6 } as const;
export const INNER: readonly P3[] = [
	[901.6, -671.2, 0.45],
	[901.1, -677.5, 0.45],
	[902, -683, 0.45],
	[903.4, -688, 0.45]
];
/** A seat beside the bridge: the heads in (may14) ask for one at 1.8; what it is, is (assumed). */
export const PERCH = { from: [904.6, -672.6] as Pt, to: [905.15, -676.4] as Pt, top: 1.7 } as const;
/** Stained concrete in the east: a thicker foot up to `step`, on top a fence of brown boards, gone
 * by (nov22). Its end face leaves the water at `end` and runs back to `back` (may14). */
export const WALL = {
	...{ top: 2.7, step: 1.3, thick: 0.45, fence: 4.55, end: -679.5 },
	back: [919.3, -682] as Pt
} as const;
/** Wire fence between queue and wood (may14): a post every 2.2 m, 1.7 m high. */
export const FENCE: readonly Pt[] = [
	[919.4, -688],
	[920, -694],
	[921, -712],
	[921.2, -728]
];

export type Kind = 'maple' | 'lime' | 'hornbeam' | 'chestnut' | 'robinia' | 'bush' | 'spruce';
export type Tree = readonly [x: number, z: number, Kind, tall: number, wide: number, bole: number];
/** What one sees from the wave: the first seven trunks as in the photographs, then the mapped wood,
 * thickened to a trunk every 3 to 4 m as in (may14). Kinds and heights are (assumed). */
export const TREES: readonly Tree[] = [
	[899.8, -684.6, 'lime', 21, 11, 0.42],
	[901.3, -688.7, 'maple', 20, 10, 0.36],
	[896.8, -695.9, 'lime', 21, 11, 0.45],
	[922.4, -678.5, 'chestnut', 20, 11, 0.5],
	[923.3, -687, 'maple', 19, 10, 0.34],
	[921.1, -695.8, 'hornbeam', 14, 6, 0.13],
	[920.4, -697.2, 'hornbeam', 13, 5.5, 0.11],
	[897.2, -677.8, 'robinia', 18, 10, 0.3],
	[900, -674.6, 'spruce', 7, 5.5, 0.14],
	[899, -676.9, 'bush', 4, 4, 0.05],
	[902, -692.4, 'bush', 2.6, 3, 0.04],
	[896.1, -704.8, 'maple', 18, 10.5, 0.36],
	[900.8, -708.5, 'hornbeam', 15, 8, 0.22],
	[898.8, -722.8, 'lime', 21, 11, 0.4],
	[901.6, -716.4, 'maple', 16, 9, 0.28],
	[925.8, -682.2, 'hornbeam', 16, 8, 0.24],
	[926.4, -690.2, 'lime', 19, 9, 0.3],
	[922.6, -691.6, 'hornbeam', 11, 6, 0.12],
	[924.4, -697.5, 'maple', 17, 9, 0.26],
	[922.3, -702.2, 'maple', 18, 10, 0.3],
	[921.8, -710.5, 'maple', 17.3, 10.7, 0.34],
	[924.1, -723.4, 'robinia', 16, 10.7, 0.3],
	[921.6, -718.2, 'hornbeam', 13, 7, 0.16],
	[930, -693, 'lime', 17, 9.4, 0.3],
	[933, -689.5, 'maple', 18, 9.4, 0.3],
	[929.8, -700.8, 'hornbeam', 15, 8, 0.2],
	[921.6, -688.9, 'bush', 2.4, 3, 0.04],
	[921.4, -692.7, 'bush', 2, 2.6, 0.04],
	[921.8, -699.4, 'bush', 3, 3.6, 0.05],
	[922, -705.9, 'bush', 2.6, 3.4, 0.05],
	[924.6, -684.6, 'bush', 2.8, 3.2, 0.05],
	[925.4, -693.9, 'bush', 3, 3.4, 0.05]
];

/** Somebody: feet or seat, and which way they look: radians, 0 north, clockwise seen from above. */
export type Stand = { at: Pt; h: number; turn: number; sits: boolean };
const someone = (x: number, z: number, h: number, turn: number, sits = false): Stand => ({
	...{ at: [x, z], h, turn, sits }
});
/** Surfers in wetsuits, each with a board, the next in line first. */
export const QUEUES: Record<'west' | 'east', readonly Stand[]> = {
	/** On the deck (nov22). */
	west: [
		someone(905.8, -683.9, 0.6, 1.9),
		someone(905.6, -683.1, 0.6, 1.6),
		someone(905.5, -682.3, 0.6, 1.5),
		someone(905.4, -681.1, 0.6, 1.7),
		someone(904.8, -680.4, 0.6, 1.5)
	],
	/** On the kerb below the end of the wall (may14). */
	east: [
		someone(918.35, -681.4, 0.47, 4.6),
		someone(918.5, -682.9, 0.47, 4.5),
		someone(918.55, -683.7, 0.47, 4.9),
		someone(918.65, -684.5, 0.47, 4.4),
		someone(918.9, -685.7, 0.47, 4.2),
		someone(918.75, -686.3, 0.47, 4.6),
		someone(918.9, -687.3, 0.47, 4.3)
	]
};
/** Leaning on the parapet (nov22), sitting beside the deck (may14), on the slope, on the path. */
export const WATCHERS: readonly Stand[] = [
	...[901.4, 902, 902.6, 904.2, 905, 906.6, 907.3, 908.8, 910.2, 911, 912.9, 914.4].map((x) =>
		someone(x, bridgeZ(x) + 0.45, BRIDGE.footway, (911 - x) * 0.05)
	),
	...[-673.3, -673.9, -674.5, -675.3, -676].map((z) => someone(904.95, z, PERCH.top, 0.9, true)),
	...[someone(898.4, -680.6, 1.06, 1.5), someone(898, -681.3, 1.3, 1.6)],
	...[someone(902.7, -688.8, 0.5, 1.2, true), someone(902.9, -689.6, 0.5, 1.1, true)],
	...[
		someone(921.4, -677, 2.7, 4.5),
		someone(921, -676.1, 2.7, 4.6),
		someone(921.8, -681, 1.45, 4.6)
	]
];

/** Sun through the crowns, a summer noon (assumed): x, z, half length, half width, share of sun. */
export const LIGHT: readonly (readonly [number, number, number, number, number])[] = [
	[911, -676, 5, 3.4, 0.85],
	[910.6, -683, 3.6, 2.2, 0.55],
	[913.4, -693, 4, 1.6, 0.6],
	[909, -704, 5, 2, 0.5],
	[904.5, -682, 1.3, 0.8, 0.45],
	[897.6, -690, 2.2, 1.2, 0.4],
	[920.2, -686, 1.2, 0.6, 0.3]
];

/** Middle colour of patches in the two pictures, sRGB. Lit is (may14), dark and near (nov22). */
export const TONES = {
	...{ tongueLit: [90, 112, 62], tongueDark: [18, 19, 16], shallows: [39, 27, 16] },
	...{ face: [97, 104, 88], faceNear: [119, 127, 108], faceSky: [234, 238, 242] },
	...{ foamLit: [229, 232, 232], foamShade: [202, 203, 210], foamValley: [149, 152, 152] },
	...{ wood: [40, 59, 23], woodFloor: [24, 21, 17], leafSlope: [64, 43, 33], trunk: [26, 16, 14] },
	...{ wall: [59, 61, 35], wallWet: [31, 31, 19], kerb: [38, 35, 26], bridge: [28, 22, 17] },
	deck: [52, 37, 34]
} as const;

/** What the shape has to keep to. */
export const MEASURED = {
	/** Wall to wall at the wave (map). */
	width: [11, 12],
	/** Foot of the face to its crest: 0.5 to 0.7 (may14), 0.6 to 0.9 (nov22). */
	height: [0.5, 1],
	/** White share; 10 and 20 m behind the crest it is 0.33 and 0.13 to 0.25. */
	white: { broken: 0.76, heap: 0.94, after10: 0.33, after20: 0.19, tongue: 0.03 }
} as const;

/** Where metres down the stream (u) and across it to the east (v) are counted from. */
export const WAVE = { at: [911.4, -680.4] as Pt, down: [0.02, -0.9998] as Pt } as const;
export const toWave = (x: number, z: number): [u: number, v: number] => {
	const [px, pz] = [x - WAVE.at[0], z - WAVE.at[1]];
	return [px * WAVE.down[0] + pz * WAVE.down[1], pz * WAVE.down[0] - px * WAVE.down[1]];
};
export const wavePoint = (u: number, v: number): Pt => [
	WAVE.at[0] + u * WAVE.down[0] - v * WAVE.down[1],
	WAVE.at[1] + u * WAVE.down[1] + v * WAVE.down[0]
];

/** A polyline as a start and slopes, so that card and script read it without a branch. */
const slopes = (line: readonly P3[]) =>
	line.slice(1).map(([x, z], i) => {
		const [px, pz] = line[i]!;
		return { from: pz, long: pz - z, slope: (x - px) / (pz - z) };
	});
const EDGE = { west: slopes(WEST), east: slopes(EAST) };
const edgeAt = (line: readonly P3[], runs: ReturnType<typeof slopes>, z: number): number => {
	let x = line[0]![0];
	for (const r of runs) x += r.slope * Math.min(Math.max(r.from - z, 0), r.long);
	return x;
};
export const westAt = (z: number): number => edgeAt(WEST, EDGE.west, z);
export const eastAt = (z: number): number => edgeAt(EAST, EDGE.east, z);
/** Whether this place's own running water lies here; the city's water leaves it out. */
export const inPlace = (x: number, z: number): boolean =>
	z > STRETCH.north && z < bridgeZ(x) && x > westAt(z) && x < eastAt(z);
/** The ring of that water, closed. */
export const OUTLINE: readonly Pt[] = [...EAST, ...[...WEST].reverse(), EAST[0]!].map(
	([x, z]): Pt => [x, z]
);

const { exp, sin, cos, min, max, abs } = Math;
const clamp = (v: number, a: number, b: number) => min(max(v, a), b);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
const bump = (u: number, wide: number) => exp(-(u * u) / (wide * wide));

/** Where the crest runs: bowed down the stream in the middle, back at both walls, never still. */
export const crestAt = (v: number, time: number): number =>
	2.2 +
	0.063 * v -
	0.0857 * v * v +
	0.09 * sin(1.1 * time + 0.5 * v) +
	0.05 * sin(2.3 * time + 1.3 * v);

export type Shape = { h: number; foam: number; glass: number; speed: number };
/** Height over ZERO, foam 0..1, how glassy, metres a second. SURFACE_GLSL is the same, line by line. */
export function shapeAt(x: number, z: number, time: number, out: Shape): Shape {
	const [px, pz] = [x - WAVE.at[0], z - WAVE.at[1]];
	const u = px * WAVE.down[0] + pz * WAVE.down[1];
	const v = pz * WAVE.down[0] - px * WAVE.down[1];
	const [dw, de] = [max(x - westAt(z), 0), max(eastAt(z) - x, 0)];
	const s = u - crestAt(v, time) / (1 + max(u - 4, 0) / 6);
	// The shoulder of the break wanders: far in the east, a little at the deck.
	const east = smoothstep(2.4, 4, v + 0.35 * sin(0.37 * time) + 0.2 * sin(0.83 * time + 1));
	const west = smoothstep(2.9, 4.2, -v + 0.25 * sin(0.53 * time + 2));
	const broken = max(east, 0.85 * west);
	const front = mix(1.2, -1.35, broken) + 0.16 * sin(1.9 * time + 2.3 * v);
	const white = 0.96 * smoothstep(front - 0.45, front + 0.55, s) * exp(-max(s - 4.5, 0) / 8.5);
	// Broken water off the bridge's pier crosses the tongue: strong in (nov22), missing in (may14).
	const lane = v + 2.4 - 0.55 * (u + 7);
	const band =
		(0.3 + 0.1 * sin(0.21 * time)) *
		bump(lane, 1.1 + 0.08 * clamp(u + 8, 0, 7)) *
		smoothstep(-11, -8, u) *
		(1 - smoothstep(-1.6, 0.2, u));
	const rims = max(0.45 * exp(-dw / 0.35), 0.3 * exp(-de / 0.3)) * smoothstep(-12, -7, u);
	out.foam = clamp(max(white, max(band, rims)) * (1 - smoothstep(24, 36, s)), 0, 1);
	out.glass = smoothstep(-5, -3, s) * (1 - smoothstep(front - 0.7, front + 0.1, s));
	const run = s < 0 ? 2.6 + 1.3 * smoothstep(-6, -1.5, s) : 1.5 + 2.4 * exp(-s / 5);
	out.speed = run * (0.55 + 0.45 * smoothstep(0, 1.2, min(dw, de)));
	const side = min(abs(v - 0.67) / 5.65, 1);
	const breath = 1 + 0.05 * sin(1.7 * time + 0.7 * v) + 0.035 * sin(2.9 * time - 1.3 * v);
	const rise = 0.52 * breath * (1 - 0.45 * side * side * side * side);
	let h = 0.14 * (1 - smoothstep(-10, -1, u)) - 0.0046 * max(u, 0);
	h += rise * bump(s, s < 0 ? 1.2 : 1.45) - 0.34 * bump(s + 2.5, 1.35);
	h += 0.4 * bump(s - 3.1, 1.5) * (1 + 0.12 * sin(1.3 * time + 0.9 * v));
	h += 0.16 * smoothstep(4.4, 6.5, s) * exp(-max(s - 7.4, 0) / 8) * cos((s - 7.5) * 1.428);
	// White water seethes in lumps; the calm tongue only shows long streaks.
	const a = sin(2.3 * u - 3.1 * time + 1.7 * sin(1.1 * v + 0.7 * time));
	const b = sin(1.9 * v + 1.3 * sin(0.8 * u + 1.1 * time));
	const c = sin(4.1 * u - 4.3 * time + 2 * v) * sin(3.7 * v + 2.9 * time);
	h += 0.06 * out.foam * (a * b + 0.5 * c);
	out.h = h + 0.012 * (1 - out.foam) * sin(2.7 * v + 0.7 * sin(0.5 * u - 1.2 * time));
	return out;
}
/** The bed over ZERO: some 0.5 m under the tongue, 1.2 m behind the wave (assumed). */
const bedOf = (x: number, z: number): number => {
	const u = (x - WAVE.at[0]) * WAVE.down[0] + (z - WAVE.at[1]) * WAVE.down[1];
	const near = max(min(x - westAt(z), eastAt(z) - x), 0);
	return mix(-0.72, -1.2, smoothstep(1, 6, u)) - 0.0046 * max(u, 0) + 0.2 * exp(-near / 0.8);
};
export const bedAt = (x: number, z: number): number => ZERO + bedOf(x, z);

/** What the city's waterAt() answers, and how white and how glassy the water is there. */
export type Here = Water & { foam: number; glass: number };
export const here = (): Here => ({
	...{ level: 0, depth: 0, flowX: 0, flowZ: 0, up: [0, 1, 0], foam: 0, glass: 0 }
});
const shared = here();
const [mid, off]: [Shape, Shape] = [
	{ h: 0, foam: 0, glass: 0, speed: 0 },
	{ h: 0, foam: 0, glass: 0, speed: 0 }
];
const FEEL = 0.12;
/** The one question about this water, in the form of engine/water/surface.ts; null outside it. */
export function surfaceAt(x: number, z: number, time: number, out: Here = shared): Here | null {
	if (!inPlace(x, z)) return null;
	shapeAt(x, z, time, mid);
	out.level = ZERO + mid.h;
	out.depth = max(mid.h - bedOf(x, z), 0.05);
	out.flowX = mid.speed * WAVE.down[0];
	out.flowZ = mid.speed * WAVE.down[1];
	out.foam = mid.foam;
	out.glass = mid.glass;
	const dx = (mid.h - shapeAt(x + FEEL, z, time, off).h) / FEEL;
	const dz = (mid.h - shapeAt(x, z + FEEL, time, off).h) / FEEL;
	const long = Math.sqrt(dx * dx + 1 + dz * dz);
	out.up[0] = dx / long;
	out.up[1] = 1 / long;
	out.up[2] = dz / long;
	return out;
}

/** The rider: to and fro across the glassy face, a touch before the crest; one way in 3.4 s. */
export function rideAt(time: number): { x: number; z: number; v: number; going: number } {
	const v = 0.35 + 2.1 * sin((time * Math.PI) / 3.4) + 0.3 * sin(time * 1.31);
	const [x, z] = wavePoint(crestAt(v, time) - 1.15 + 0.2 * sin(time * 1.7), v);
	return { x, z, v, going: cos((time * Math.PI) / 3.4) };
}

/** Height of the land: kerb, a flat ledge, slopes up to the city's level, the street's embankment. */
export function landAt(x: number, z: number): number {
	const plain = 2.25 + (z + 680) * 0.0158;
	const west = z > -688 ? edgeAt(INNER, INNER_RUNS, z) : westAt(z);
	const inland = x < 911 ? west - x : x - eastAt(z);
	// Behind the concrete wall the ground stands at its top; past its end it is a slope of roots.
	const held = x > 911 ? smoothstep(-681, WALL.end, z) : 0;
	const slope = 0.45 + (plain - 0.45) * smoothstep(1.1, 6.5, inland);
	const bank = inland < 0 ? 0.45 : mix(slope, max(plain, 2.7), held);
	const street = smoothstep(-3.2, 0.2, z - bridgeZ(x));
	return ZERO + mix(bank, BRIDGE.footway, street * (1 - smoothstep(18, 45, z - bridgeZ(x))));
}
const INNER_RUNS = slopes(INNER);

const f = (v: number) => v.toFixed(5);
const edgeGlsl = (line: readonly P3[], runs: ReturnType<typeof slopes>) =>
	runs.reduce(
		(sum, r) => `${sum} + (${f(r.slope)}) * clamp(${f(r.from)} - z, 0.0, ${f(r.long)})`,
		f(line[0]![0])
	);
/** For the card: needs `uniform float uTime`. eisbachSurface(world xz) gives x height over ZERO,
 * y foam, z glass, w metres a second; eisbachBed(world xz) the bed over ZERO. */
export const SURFACE_GLSL = /* glsl */ `
vec2 eisbachWalls(float z) {
	return vec2(${edgeGlsl(WEST, EDGE.west)}, ${edgeGlsl(EAST, EDGE.east)});
}
float eisbachBump(float u, float wide) { return exp(-(u * u) / (wide * wide)); }
vec4 eisbachSurface(vec2 at) {
	vec2 p = vec2(at.x - (${f(WAVE.at[0])}), at.y - (${f(WAVE.at[1])}));
	float u = p.x * ${f(WAVE.down[0])} - p.y * ${f(-WAVE.down[1])};
	float v = p.y * ${f(WAVE.down[0])} + p.x * ${f(-WAVE.down[1])};
	vec2 w = eisbachWalls(at.y);
	float dw = max(at.x - w.x, 0.0), de = max(w.y - at.x, 0.0);
	float crest = 2.2 + 0.063 * v - 0.0857 * v * v + 0.09 * sin(1.1 * uTime + 0.5 * v) + 0.05 * sin(2.3 * uTime + 1.3 * v);
	float s = u - crest / (1.0 + max(u - 4.0, 0.0) / 6.0);
	float east = smoothstep(2.4, 4.0, v + 0.35 * sin(0.37 * uTime) + 0.2 * sin(0.83 * uTime + 1.0));
	float west = smoothstep(2.9, 4.2, -v + 0.25 * sin(0.53 * uTime + 2.0));
	float broken = max(east, 0.85 * west);
	float front = mix(1.2, -1.35, broken) + 0.16 * sin(1.9 * uTime + 2.3 * v);
	float white = 0.96 * smoothstep(front - 0.45, front + 0.55, s) * exp(-max(s - 4.5, 0.0) / 8.5);
	float band = (0.3 + 0.1 * sin(0.21 * uTime)) * eisbachBump(v + 2.4 - 0.55 * (u + 7.0), 1.1 + 0.08 * clamp(u + 8.0, 0.0, 7.0)) * smoothstep(-11.0, -8.0, u) * (1.0 - smoothstep(-1.6, 0.2, u));
	float rims = max(0.45 * exp(-dw / 0.35), 0.3 * exp(-de / 0.3)) * smoothstep(-12.0, -7.0, u);
	float foam = clamp(max(white, max(band, rims)) * (1.0 - smoothstep(24.0, 36.0, s)), 0.0, 1.0);
	float glass = smoothstep(-5.0, -3.0, s) * (1.0 - smoothstep(front - 0.7, front + 0.1, s));
	float run = s < 0.0 ? 2.6 + 1.3 * smoothstep(-6.0, -1.5, s) : 1.5 + 2.4 * exp(-s / 5.0);
	float speed = run * (0.55 + 0.45 * smoothstep(0.0, 1.2, min(dw, de)));
	float side = min(abs(v - 0.67) / 5.65, 1.0);
	float breath = 1.0 + 0.05 * sin(1.7 * uTime + 0.7 * v) + 0.035 * sin(2.9 * uTime - 1.3 * v);
	float rise = 0.52 * breath * (1.0 - 0.45 * side * side * side * side);
	float h = 0.14 * (1.0 - smoothstep(-10.0, -1.0, u)) - 0.0046 * max(u, 0.0);
	h += rise * eisbachBump(s, s < 0.0 ? 1.2 : 1.45) - 0.34 * eisbachBump(s + 2.5, 1.35);
	h += 0.4 * eisbachBump(s - 3.1, 1.5) * (1.0 + 0.12 * sin(1.3 * uTime + 0.9 * v));
	h += 0.16 * smoothstep(4.4, 6.5, s) * exp(-max(s - 7.4, 0.0) / 8.0) * cos((s - 7.5) * 1.428);
	float a = sin(2.3 * u - 3.1 * uTime + 1.7 * sin(1.1 * v + 0.7 * uTime));
	float b = sin(1.9 * v + 1.3 * sin(0.8 * u + 1.1 * uTime));
	float c = sin(4.1 * u - 4.3 * uTime + 2.0 * v) * sin(3.7 * v + 2.9 * uTime);
	h += 0.06 * foam * (a * b + 0.5 * c);
	h += 0.012 * (1.0 - foam) * sin(2.7 * v + 0.7 * sin(0.5 * u - 1.2 * uTime));
	return vec4(h, foam, glass, speed);
}
float eisbachBed(vec2 at) {
	float u = (at.x - (${f(WAVE.at[0])})) * ${f(WAVE.down[0])} - (at.y - (${f(WAVE.at[1])})) * ${f(-WAVE.down[1])};
	vec2 w = eisbachWalls(at.y);
	float near = max(min(at.x - w.x, w.y - at.x), 0.0);
	return mix(-0.72, -1.2, smoothstep(1.0, 6.0, u)) - 0.0046 * max(u, 0.0) + 0.2 * exp(-near / 0.8);
}
`;
