// Floor, walls, windows and ceiling of the room of a tram or a bus.
import { SIZE } from '../../traffic/sim/kinds';
import type { P3 } from '../../under/form';
import { along, type Plan, pierced, quadUv, S, tube } from './stuff';

/** Window sills and tops over the floor, as move/panes.ts hangs its glass between them. */
export const [SILL, TOP] = [0.82, 1.95];
/** How far out the rails under the ceiling hang, and how far below it; guest/body holds them. */
export const RAIL = { out: 0.5, down: 0.32 } as const;
/** Where the bands of light run, from the middle of the ceiling. */
export const LAMP = { from: 0.4, to: 0.54 } as const;

/**
 * The housings over the wheels of a bus: where along it, how long and high, and how far from the
 * middle they begin. The wheels in front need room to turn; there the lining is cut away.
 */
export const AXLES = [
	{ z: SIZE.bus.length / 2 - SIZE.bus.nose, half: 0.52, high: 0.68, inner: 0.95 },
	{ z: SIZE.bus.length / 2 - SIZE.bus.nose - SIZE.bus.base, half: 0.52, high: 0.68, inner: 1.08 }
] as const;

export function shell(p: Plan): void {
	ground(p);
	ceiling(p);
	for (const side of [1, -1] as const) wall(p, side);
	rails(p);
}

/** The spans of a wall between its doors, back to front. */
export function spans(p: Plan, side: 1 | -1): [number, number][] {
	const out: [number, number][] = [];
	let from = p.back;
	const doors = p.cabin.doors
		.filter((d) => d.side === side)
		.map((d) => [d.at[2] - d.wide / 2, d.at[2] + d.wide / 2] as const)
		.sort((a, b) => a[0] - b[0]);
	for (const [a, b] of doors) {
		if (a > from + 0.02) out.push([from, Math.min(a, p.front)]);
		from = Math.max(from, b);
	}
	if (from < p.front - 0.02) out.push([from, p.front]);
	return out;
}

function ground(p: Plan): void {
	const { body: f, back, front, up, cabin, wall: w } = p;
	const lay = (x0: number, x1: number, z0: number, z1: number) =>
		f.of(S.floor).quad([x1, up, z0], [x0, up, z0], [x0, up, z1], [x1, up, z1]);
	// Beside the wheels of a bus it ends at their housings.
	const least = p.bus ? Math.min(...AXLES.map((a) => a.inner)) : w;
	lay(-least, least, back, front);
	for (const [z0, z1, foot] of p.bus ? pieces(p, back, front) : []) {
		const axle = AXLES.find((a) => Math.abs(a.z - (z0 + z1) / 2) < a.half);
		const to = foot && axle ? axle.inner : w;
		if (to <= least) continue;
		lay(least, to, z0, z1);
		lay(-to, -least, z0, z1);
	}
	for (const { at, wide, side } of cabin.doors) {
		// A yellow edge one feels under the sole, and the sill of steel outside it.
		const strip = (x0: number, x1: number, y: number) =>
			f.quad(
				[side * x0, y, at[2] - wide / 2],
				[side * x1, y, at[2] - wide / 2],
				[side * x1, y, at[2] + wide / 2],
				[side * x0, y, at[2] + wide / 2]
			);
		f.of(S.edge);
		strip(w - 0.1, w - 0.01, up + 0.003);
		f.of(S.plate);
		strip(w - 0.01, w + 0.07, up + 0.001);
		// The face of the step, seen from the kerb.
		f.of(S.dark).quad(
			[side * (w + 0.07), up, at[2] - wide / 2],
			[side * (w + 0.07), up, at[2] + wide / 2],
			[side * (w + 0.07), up - 0.12, at[2] + wide / 2],
			[side * (w + 0.07), up - 0.12, at[2] - wide / 2]
		);
	}
}

/** A span of wall cut at the wheels of a bus: [from, to, height over the floor it begins at]. */
function pieces({ bus }: Plan, a: number, b: number): [number, number, number][] {
	const out: [number, number, number][] = [];
	let from = a;
	for (const { z, half, high } of bus ? [...AXLES].reverse() : []) {
		const [c, d] = [Math.max(z - half, a), Math.min(z + half, b)];
		if (d <= c) continue;
		if (c > from) out.push([from, c, 0]);
		out.push([c, d, high - 0.02]);
		from = d;
	}
	if (b > from) out.push([from, b, 0]);
	return out;
}

function wall(p: Plan, side: 1 | -1): void {
	const { up, top, back, front } = p;
	const [sill, head] = [up + SILL, up + TOP];
	for (const [a, b] of spans(p, side)) {
		for (const [from, to, foot] of pieces(p, a, b)) lining(p, side, from, to, foot);
		windows(p, side, a, b, sill, head);
	}
	cove(p, side, back, front, head, top);
}

/** The lining under the windows with its skirting, or what a wheel leaves of it. */
function lining(p: Plan, side: 1 | -1, a: number, b: number, foot: number): void {
	const { body: f, up, wall: w } = p;
	const sill = up + SILL;
	const cuts = Math.ceil((b - a) / 0.7);
	const pull = (line: [number, number][], n = cuts) => along(f, side, line, a, b, n);
	f.of(S.panel);
	const rise: [number, number][] = [
		[w - 0.018, up + 0.13],
		[w - 0.004, up + 0.3],
		[w - 0.004, up + 0.6],
		[w - 0.016, sill - 0.1],
		[w - 0.04, sill - 0.05],
		[w - 0.046, sill - 0.025],
		[w - 0.036, sill - 0.004],
		[w, sill]
	];
	pull(foot ? [[w - 0.008, up + foot], ...rise.filter(([, y]) => y > up + foot)] : rise);
	if (foot) return;
	f.of(S.skirt);
	pull([
		[w - 0.075, up],
		[w - 0.045, up + 0.018],
		[w - 0.028, up + 0.05],
		[w - 0.024, up + 0.13]
	]);
	f.of(S.seam);
	pull(
		[
			[w - 0.023, up + 0.122],
			[w - 0.017, up + 0.132]
		],
		1
	);
}

/** One round-cornered window after the other, every second with a flap one can tip open. */
function windows(p: Plan, side: 1 | -1, a: number, b: number, sill: number, head: number): void {
	const { body: f, wall: w, pane } = p;
	const cuts = [a, ...p.posts.filter((z) => z > a + 0.3 && z < b - 0.3), b];
	const put = (z: number, y: number, out: number): P3 => [side * (w + out), y, z];
	for (let i = 0; i + 1 < cuts.length; i++) {
		const [z0, z1] = [cuts[i]!, cuts[i + 1]!];
		pierced(f, put, [z0, sill, z1, head], [0.05, 0.015, 0.05, 0.03], { deep: pane - w });
		if (i % 2 || z1 - z0 < 0.9) continue;
		// The bar of the flap, its two catches, and the seams of the lining under the window.
		const y = head - 0.36;
		f.of(S.rubber).box(put(z0 + 0.05, y, 0.012), put(z1 - 0.05, y + 0.03, 0.03));
		for (const z of [z0 + 0.22, z1 - 0.22])
			f.of(S.grip).box(put(z - 0.045, y + 0.028, -0.012), put(z + 0.045, y + 0.05, 0.02));
	}
	for (const z of cuts.slice(1, -1)) {
		f.of(S.seam).box(put(z - 0.002, sill - 0.69, 0), put(z + 0.002, sill - 0.09, 0.012));
		// Two caps where the lining is screwed on.
		for (const y of [sill + 0.2, head - 0.2])
			f.of(S.shell).box(put(z - 0.011, y - 0.011, -0.003), put(z + 0.011, y + 0.011, 0.004));
	}
}

/** The curve from the window's top into the ceiling. */
function cove(p: Plan, side: 1 | -1, z0: number, z1: number, head: number, top: number): void {
	const { body: f, wall: w } = p;
	const high = top - head;
	const line = [0, 0.12, 0.32, 0.55, 0.78, 0.93, 1].map((t): [number, number] => {
		// A quarter of an ellipse from upright to level.
		const a = (t * Math.PI) / 2;
		return [w - (w - 0.7) * (1 - Math.cos(a)), head + high * Math.sin(a) - 0.012 * t];
	});
	f.of(S.ceiling);
	along(f, side, line, z0, z1, Math.ceil((z1 - z0) / 0.7));
	// A seam where one lid of the lining meets the next.
	f.of(S.seam);
	for (let z = z0 + 1.2; z < z1 - 0.4; z += 1.55)
		along(
			f,
			side,
			line.map(([x, y]): [number, number] => [x - 0.0015, y - 0.0015]),
			z,
			z + 0.005
		);
}

/** A flat middle with slots for the air, two bands of light, hatches, and what hangs there. */
function ceiling(p: Plan): void {
	const { body: f, top, back, front, bus } = p;
	const flat = (x0: number, x1: number, y: number, z0 = back, z1 = front) =>
		f.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
	f.of(S.ceiling);
	flat(-0.33, 0.33, top - 0.012);
	for (const s of [-1, 1]) {
		const lay = (x0: number, x1: number, y: number, z0 = back, z1 = front) =>
			flat(s * x0, s * x1, y, z0, z1);
		f.of(S.ceiling);
		lay(0.36, LAMP.from, top - 0.012);
		lay(LAMP.to, 0.7, top - 0.012);
		f.of(S.slot);
		lay(0.325, 0.365, top + 0.006);
		for (const x of [0.33, 0.36])
			f.quad(
				[s * x, top - 0.012, back],
				[s * x, top - 0.012, front],
				[s * x, top + 0.007, front],
				[s * x, top + 0.007, back]
			);
		// The band of light: a milky cover that bulges a little, cut where one tube ends.
		for (let z = back + 0.04; z < front - 0.1; z += 1.55) {
			const end = Math.min(z + 1.51, front - 0.04);
			f.of(S.lamp);
			f.grid(
				[z, end].map((q) =>
					[0, 0.2, 0.5, 0.8, 1].map(
						(t): P3 => [
							s * (LAMP.from + (LAMP.to - LAMP.from) * t),
							top - 0.012 - 0.014 * Math.sin(t * Math.PI),
							q
						]
					)
				),
				true
			);
			f.of(S.steel).box(
				[s * LAMP.from, top - 0.03, end - 0.004],
				[s * LAMP.to, top - 0.005, Math.min(end + 0.044, front)]
			);
		}
	}
	f.of(S.seam);
	for (let z = back + 1.2; z < front - 0.4; z += 1.55)
		flat(-0.33, 0.33, top - 0.0135, z, z + 0.005);
	hatch(p, (back + front) / 2 + (bus ? 1.4 : 0.55));
	// Rows of fine holes let the air in, and a round grille the voice.
	f.of(S.slot);
	for (const at of [back + 0.75, front - 0.9])
		for (let i = 0; i < 9; i++)
			flat(-0.2, 0.2, top - 0.0135, at + i * 0.026, at + i * 0.026 + 0.011);
	for (const at of [back + 2.3, front - 2.1]) dome(p, 0.14, at);
}

/** A lid one can push open in need: its frame of rubber and its red handle. */
function hatch({ body: f, top }: Plan, z: number): void {
	const [a, b] = [0.29, 0.36];
	f.of(S.rubber).box([-a, top - 0.018, z - b], [a, top - 0.01, z + b]);
	f.of(S.ceiling).box(
		[-a + 0.018, top - 0.024, z - b + 0.018],
		[a - 0.018, top - 0.014, z + b - 0.018]
	);
	f.of(S.red).box([-0.07, top - 0.036, z - b + 0.05], [0.07, top - 0.024, z - b + 0.085]);
}

/** The dark half-ball of a camera. */
function dome({ body: f, top }: Plan, x: number, z: number): void {
	const rows = [0, 0.4, 0.75, 1].map((t) =>
		Array.from({ length: 13 }, (_, i): P3 => {
			const [a, r] = [(i / 12) * Math.PI * 2, 0.045 * Math.cos((t * Math.PI) / 2)];
			return [
				x + Math.cos(a) * r,
				top - 0.012 - 0.04 * Math.sin((t * Math.PI) / 2),
				z + Math.sin(a) * r
			];
		})
	);
	f.of(S.dark).grid(rows, true);
}

/** Yellow rails on both sides of the aisle, their hangers, and loops for whoever stands. */
function rails(p: Plan): void {
	const { body: f, top, back, front, cabin } = p;
	const y = top - RAIL.down;
	const [z0, z1] = [back + 0.35, front - 0.35];
	for (const s of [-1, 1]) {
		const x = s * RAIL.out;
		f.of(S.pole);
		const bend = [0, 0.3, 0.6, 0.85, 1].map((t) => (t * Math.PI) / 2);
		const down = bend.map(
			(a): P3 => [x, y + 0.09 - 0.09 * Math.sin(a), z0 - 0.09 * Math.cos(a) + 0.09]
		);
		const rise = bend.map(
			(a): P3 => [x, y + 0.09 - 0.09 * Math.cos(a), z1 - 0.09 + 0.09 * Math.sin(a)]
		);
		tube(f, [[x, top - 0.01, z0], ...down, ...rise, [x, top - 0.01, z1]]);
		for (let z = z0 + 1.5; z < z1 - 0.7; z += 1.5) {
			tube(
				f,
				[
					[x, y, z],
					[x, top - 0.01, z]
				],
				0.011,
				8
			);
			f.of(S.grip).box([x - 0.021, y - 0.021, z - 0.03], [x + 0.021, y + 0.021, z + 0.03]);
			f.of(S.pole);
		}
		for (const { at } of cabin.doors)
			for (const off of [-1.1, -0.62, -0.2, 0.24, 0.66, 1.12]) {
				const z = at[2] + off;
				if (z > z0 + 0.15 && z < z1 - 0.15) loop(p, x, y, z);
			}
	}
}

/** A strap with a grip, which hangs from the rail. */
function loop({ body: f }: Plan, x: number, y: number, z: number): void {
	f.of(S.grip).box([x - 0.02, y - 0.13, z - 0.014], [x - 0.017, y + 0.018, z + 0.014]);
	f.box([x + 0.017, y - 0.13, z - 0.014], [x + 0.02, y + 0.018, z + 0.014]);
	f.box([x - 0.02, y + 0.016, z - 0.014], [x + 0.02, y + 0.02, z + 0.014]);
	f.box([x - 0.021, y - 0.145, z - 0.017], [x + 0.021, y - 0.118, z + 0.017]);
	const ring = [
		[0, -0.14],
		[0.05, -0.19],
		[0.062, -0.232],
		[0.05, -0.243],
		[-0.05, -0.243],
		[-0.062, -0.232],
		[-0.05, -0.19],
		[0, -0.14]
	].map(([a, b]): P3 => [x, y + b!, z + a!]);
	tube(f, ring, 0.0085, 7);
}

/** A sheet of paper or a screen that lies flat on something: two corners and the way up. */
export function sheet(
	f: Plan['body'],
	a: P3,
	b: P3,
	rise: P3,
	stuff: typeof S.screen | typeof S.paper,
	part: readonly [number, number, number, number]
): void {
	const up = (p: P3): P3 => [p[0] + rise[0], p[1] + rise[1], p[2] + rise[2]];
	const [u0, v0, u1, v1] = part;
	f.of(stuff).quad(
		a,
		b,
		up(b),
		up(a),
		quadUv.map(([u, v]): [number, number] => [u0 + (u1 - u0) * u, v0 + (v1 - v0) * v])
	);
}
