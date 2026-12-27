// Stairs and moving stairs from their two ends: treads and risers of a real size, cheeks, rails.
// The steps of a moving stair stand still here; engine/under/moving.ts draws the running ones.
import { type BufferGeometry, CurvePath, LineCurve3, Mesh, TubeGeometry, Vector3 } from 'three';
import type { RoomKit, Surface, V2, V3 } from '../../rooms/contract';
import { joined, Sheet } from '../../rooms/shapes';
import type { Flight, Plan, Well } from '../plan';
import { heightOn } from '../moving';
import { BRUSHED, TREADS } from './finish.glsl';
import { ownLight, underSky } from './ownlight';
import type { Turn } from './shape';
import { upright, wellFrame } from './shape';

/** A stair's riser; a moving stair's are twenty centimetres. */
const RISER = 0.163;

type Axis = { foot: V2; up: V2; run: number; low: number; high: number };
export function axisOf(f: Flight, turn: Turn, y: number): Axis {
	const [a, b] = [turn.at([f.low[0], f.low[2]]), turn.at([f.high[0], f.high[2]])];
	const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
	return {
		foot: a,
		up: [(b[0] - a[0]) / run, (b[1] - a[1]) / run],
		run,
		low: f.low[1] - y,
		high: f.high[1] - y
	};
}
const at = ({ foot, up }: Axis, along: number, aside: number): V2 => [
	foot[0] + up[0] * along - up[1] * aside,
	foot[1] + up[1] * along + up[0] * aside
];

function steps(sheet: Sheet, a: Axis, wide: number, riser: number): void {
	const n = Math.max(1, Math.round((a.high - a.low) / riser));
	const [rise, tread] = [(a.high - a.low) / n, a.run / n];
	const half = wide / 2;
	for (let i = 0; i < n; i++) {
		const [y0, y1] = [a.low + i * rise, a.low + (i + 1) * rise];
		const [l, r] = [at(a, i * tread, -half), at(a, i * tread, half)];
		upright(sheet, l, r, [y0, y0], [y1, y1]);
		const [bl, br] = [at(a, (i + 1) * tread, -half), at(a, (i + 1) * tread, half)];
		sheet.face(
			[
				[l[0], y1, l[1]],
				[r[0], y1, r[1]],
				[br[0], y1, br[1]],
				[bl[0], y1, bl[1]]
			],
			[
				[0, 0],
				[wide, 0],
				[wide, tread],
				[0, tread]
			]
		);
	}
}

/** A round bar through some places along the flight: metres along it, and height over the floor. */
function tube(a: Axis, aside: number, line: readonly V2[], r: number): BufferGeometry {
	const points = line.map(([along, y]) => {
		const [x, z] = at(a, along, aside);
		return new Vector3(x, y, z);
	});
	const curve = new CurvePath<Vector3>();
	for (let i = 1; i < points.length; i++) curve.add(new LineCurve3(points[i - 1]!, points[i]!));
	const g = new TubeGeometry(curve, (points.length - 1) * 2, r, 8);
	return g;
}

/** The handrail of a stair: along the slope, level for a foot's length at both ends, then down. */
function handrail(a: Axis, aside: number, steel: BufferGeometry[]): void {
	const [low, high] = [a.low + 0.92, a.high + 0.92];
	steel.push(
		tube(
			a,
			aside,
			[
				[-0.3, low - 0.08],
				[-0.27, low],
				[0, low],
				[a.run, high],
				[a.run + 0.27, high],
				[a.run + 0.3, high - 0.08]
			],
			0.021
		)
	);
	// Posts carry it every two metres.
	const n = Math.max(2, Math.round(a.run / 2));
	for (let i = 0; i <= n; i++) {
		const along = 0.06 + ((a.run - 0.12) * i) / n;
		const foot = a.low + ((a.high - a.low) * along) / a.run;
		steel.push(
			tube(
				a,
				aside,
				[
					[along, foot - 0.1],
					[along, foot + 0.92]
				],
				0.014
			)
		);
	}
}

/** A thin upright wall along the flight between two lines given at the same places. */
function band(sheet: Sheet, a: Axis, aside: number, thick: number, line: readonly V3[]): void {
	for (const s of [-1, 1]) {
		const off = aside + (s * thick) / 2;
		for (let i = 1; i < line.length; i++) {
			const [p, q] = s < 0 ? [line[i]!, line[i - 1]!] : [line[i - 1]!, line[i]!];
			upright(sheet, at(a, p[0], off), at(a, q[0], off), [p[1], q[1]], [p[2], q[2]], p[0]);
		}
	}
	for (let i = 1; i < line.length; i++) {
		const [p, q] = [line[i - 1]!, line[i]!];
		const [l0, r0] = [at(a, p[0], aside - thick / 2), at(a, p[0], aside + thick / 2)];
		const [l1, r1] = [at(a, q[0], aside - thick / 2), at(a, q[0], aside + thick / 2)];
		sheet.face(
			[
				[l0[0], p[2], l0[1]],
				[r0[0], p[2], r0[1]],
				[r1[0], q[2], r1[1]],
				[l1[0], q[2], l1[1]]
			],
			[
				[0, p[0]],
				[thick, p[0]],
				[thick, q[0]],
				[0, q[0]]
			]
		);
	}
}

/** The stone string beside a stair; it ends with the last step and never stands over the floor. */
function string(sheet: Sheet, a: Axis, aside: number, thick: number): void {
	const slope = (a.high - a.low) / a.run;
	const end = a.run - 0.17 / slope;
	band(
		sheet,
		a,
		aside,
		thick,
		[0, end, a.run].map((along): V3 => {
			const y = a.low + slope * along;
			return [along, Math.max(y - 0.32, a.low - 0.02), Math.min(y + 0.17, a.high + 0.004)];
		})
	);
}

/**
 * Metres from a flight's edge, on the side `s`, to the wall of its stairwell; nothing where another
 * flight lies between or where the space is wide enough to be meant. Left open it is a black slit.
 */
function slit(w: Well, turn: Turn, y: number, a: Axis, wide: number, s: 1 | -1): number {
	const well = wellFrame(w, turn, y);
	const [o, l, e] = [well.at(0, 0), well.at(0, 1), at(a, a.run / 2, (s * wide) / 2)];
	const off = (e[0] - o[0]) * (l[0] - o[0]) + (e[1] - o[1]) * (l[1] - o[1]);
	const free = w.wide / 2 - Math.abs(off);
	return free > 0.02 && free < 0.6 ? free : 0;
}

/** Metres a moving stair's sides run on level beyond its first and last step. */
const LEVEL = 0.95;
const TALL = 0.88;
/**
 * The side of a moving stair as one line from end to end: level, up the slope, level again, and a
 * half circle where the handrail turns back into the machine. Along it, the foot, and the top.
 */
function sideOf(a: Axis): V3[] {
	const rise = a.high - a.low;
	const over = (along: number) => a.low + heightOn(a.run, rise, along);
	const middle = [-LEVEL, -0.7, -0.35, 0, 0.35, 0.7].flatMap((v) => [v, a.run - v]);
	const line = middle
		.sort((p, q) => p - q)
		.map((along): V3 => [along, Math.max(over(along) - 0.3, a.low - 0.01), over(along) + TALL]);
	const round = (end: 1 | -1): V3[] =>
		[15, 35, 55, 75, 90].map((degrees) => {
			const t = (degrees * Math.PI) / 180;
			const along = end > 0 ? a.run + LEVEL : -LEVEL;
			const y = end > 0 ? a.high : a.low;
			return [along + end * Math.sin(t) * 0.4, y + 0.02, y + TALL - 0.4 + Math.cos(t) * 0.4];
		});
	return [...round(-1).reverse(), ...line, ...round(1)];
}

/** Steel sides with a black handrail on them, and the plates one steps off onto. */
function moved(a: Axis, wide: number, plates: Sheet, black: BufferGeometry[]): void {
	const line = sideOf(a);
	for (const s of [-1, 1]) {
		const aside = s * (wide / 2 + 0.07);
		band(plates, a, aside, 0.13, line);
		black.push(
			tube(
				a,
				aside,
				line.map(([along, , top]): V2 => [along, top + 0.03]),
				0.04
			)
		);
	}
	const half = wide / 2;
	for (const [from, to, y] of [
		[-LEVEL - 0.3, -0.05, a.low + 0.012],
		[a.run + 0.05, a.run + LEVEL + 0.3, a.high + 0.012]
	] as const) {
		const [p, q, r, t] = [at(a, from, -half), at(a, from, half), at(a, to, half), at(a, to, -half)];
		plates.face(
			[p, q, r, t].map(([x, z]): V3 => [x, y, z]),
			[
				[0, from],
				[wide, from],
				[wide, to],
				[0, to]
			]
		);
	}
}

/** The dark bed under the running steps. */
function slope(sheet: Sheet, a: Axis, wide: number): void {
	const [p, q] = [at(a, 0, -wide / 2), at(a, 0, wide / 2)];
	const [r, t] = [at(a, a.run, wide / 2), at(a, a.run, -wide / 2)];
	const [low, high] = [a.low - 0.26, a.high - 0.26];
	sheet.face(
		[
			[p[0], low, p[1]],
			[q[0], low, q[1]],
			[r[0], high, r[1]],
			[t[0], high, t[1]]
		],
		[
			[0, 0],
			[wide, 0],
			[wide, a.run],
			[0, a.run]
		]
	);
}

/** Dark strips in every tread and pale ones on the first and the last, for whoever sees badly. */
function edges(dark: Sheet, pale: Sheet, a: Axis, wide: number): void {
	const n = Math.max(1, Math.round((a.high - a.low) / RISER));
	const [rise, tread] = [(a.high - a.low) / n, a.run / n];
	const half = wide / 2 - 0.06;
	for (let i = 0; i < n; i++) {
		const end = i < 1 || i === n - 1;
		const y = a.low + (i + 1) * rise + 0.0015;
		const [d0, d1] = end ? [0.008, 0.075] : [0.03, 0.058];
		const [p, q] = [at(a, i * tread + d0, -half), at(a, i * tread + d0, half)];
		const [r, t] = [at(a, i * tread + d1, half), at(a, i * tread + d1, -half)];
		(end ? pale : dark).face(
			[p, q, r, t].map(([x, z]): V3 => [x, y, z]),
			[
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1]
			]
		);
	}
}

export function stairs(kit: RoomKit, wells: Well[], plan: Plan, turn: Turn, y: number): void {
	const [stone, moving, strings, plates, dark, pale] = Array.from({ length: 6 }, () => new Sheet());
	const [steel, black]: BufferGeometry[][] = [[], []];
	let [some, moves] = [false, false];
	for (const w of wells)
		for (const i of w.flights) {
			const f = plan.flights[i]!;
			const a = axisOf(f, turn, y);
			if (f.kind === 'stairs') {
				some = true;
				steps(stone!, a, f.wide, RISER);
				edges(dark!, pale!, a, f.wide);
				for (const s of [-1, 1] as const) {
					handrail(a, s * (f.wide / 2 - 0.06), steel!);
					const free = slit(w, turn, y, a, f.wide, s);
					string(strings!, a, s * (f.wide / 2 - 0.045 + (free + 0.05) / 2), free + 0.05);
				}
				continue;
			}
			moves = true;
			// In the bake the steps stand; on the screen the running ones hide this dark slope.
			if (kit.baking) steps(moving!, a, f.wide, 0.2);
			else slope(moving!, a, f.wide);
			moved(a, f.wide, plates!, black!);
		}
	const add = (g: BufferGeometry, s: Surface, bakes = false) =>
		kit.add(new Mesh(underSky(g, wells, turn, y), ownLight(kit.surface(s))), { bakes });
	if (some) {
		add(stone!.geometry(), { colour: [0.33, 0.322, 0.305], rough: 0.62, ...TREADS }, true);
		add(strings!.geometry(), { colour: [0.27, 0.264, 0.25], rough: 0.6, ...TREADS });
		add(dark!.geometry(), { colour: [0.05, 0.05, 0.05], rough: 0.9 });
		add(pale!.geometry(), { colour: [0.72, 0.72, 0.68], rough: 0.7 });
		add(joined(steel!), { colour: [0.6, 0.6, 0.59], rough: 0.28, metal: 1 });
	}
	if (!moves) return;
	add(moving!.geometry(), { colour: [0.1, 0.1, 0.105], rough: 0.45, metal: 0.6 }, true);
	// Steel sends back about six tenths of the light; nothing sharp is mirrored in here (ownLight).
	add(plates!.geometry(), { colour: [0.6, 0.605, 0.61], rough: 0.36, metal: 0.5, ...BRUSHED });
	add(joined(black!), { colour: [0.015, 0.015, 0.016], rough: 0.5 });
}
