// The place of whoever drives: seat, desk with its lamps, the wheel of a bus, and what stands
// beside it up to the windscreen.
import type { P3 } from '../../under/form';
import { type Plan, quadUv, S, tube } from './stuff';

/** Where somebody drives: metres to the left, the floor under them, and ahead of the middle. */
const placeOf = ({ cabin, up }: Plan, way: number): P3 => {
	const [x, y, z] = cabin.driver ?? [0, up + 0.15, cabin.length / 2 - 1.3];
	return [x, y, cabin.driver ? z : way * z];
};

/** The driver's place: floor, seat, desk with its lamps, and the frame of the windscreen. */
export function desk(p: Plan, end: number, nose: number, way: number): void {
	const { body: f, up, top, wall } = p;
	const z = (ahead: number) => end + way * ahead;
	const deep = Math.abs(nose - end);
	const w = wall + 0.01;
	const [x, foot, hip] = placeOf(p, way);
	const edge = Math.abs(hip - end) + 0.37;
	// In a bus the way in is beside it, on the right.
	const right = p.bus ? 0.12 : -w;
	const slant = p.bus ? 0.12 : -w * 0.86;
	f.of(S.dark).quad(
		[w, foot, end],
		[right, foot, end],
		[slant, foot, z(deep - 0.25)],
		[w * 0.86, foot, z(deep - 0.25)]
	);
	const riser = end + way * 0.012;
	f.quad([w, up, riser], [right, up, riser], [right, foot, riser], [w, foot, riser]);
	f.of(S.ceiling).quad(
		[w * 0.9, top - 0.02, end],
		[-w * 0.9, top - 0.02, end],
		[-w * 0.6, top - 0.14, z(deep - 0.75)],
		[w * 0.6, top - 0.14, z(deep - 0.75)]
	);
	for (const s of [1, -1]) if (s > 0 || !p.bus) flank(p, s, end, z(deep - 1.1), way);
	// The desk sweeps round whoever drives, and falls away to the windscreen.
	const from = p.bus ? 0.14 : -w * 0.97;
	const half = (w * 0.97 - from) / 2;
	const high = p.bus ? 0.56 : 0.64;
	const row = (ahead: number, y: number, bend: number) =>
		[-1, -0.75, -0.4, 0, 0.4, 0.75, 1].map(
			(t): P3 => [from + half + t * half, foot + y, z(ahead - bend * t * t)]
		);
	f.of(S.desk).grid(
		[
			row(edge, 0.05, 0.05),
			row(edge, high - 0.05, 0.2),
			row(edge + 0.05, high, 0.24),
			row(edge + 0.3, high + 0.1, 0.27),
			row(edge + 0.36, high + 0.09, 0.27),
			row(Math.max(deep - 0.06, edge + 0.4), high - 0.06, 0.4)
		],
		true
	);
	const lies = (u: number, ahead: number, lift: number): P3 => [
		x + u,
		foot + high + 0.004 + (ahead - 0.05) * 0.4 + lift,
		z(edge + ahead)
	];
	const [a, b] = way > 0 ? [0.13, -0.13] : [-0.13, 0.13];
	const [u0, v0, u1, v1] = [0, 0.38, 1, 1];
	f.of(S.screen).quad(
		lies(a, 0.07, 0.01),
		lies(b, 0.07, 0.01),
		lies(b, 0.2, 0.05),
		lies(a, 0.2, 0.05),
		quadUv.map(([u, v]): [number, number] => [u0 + (u1 - u0) * u, v0 + (v1 - v0) * v])
	);
	for (const [i, stuff] of [S.green, S.red, S.pole, S.grip, S.grip].entries()) {
		const c = lies(0.2 + i * 0.04, 0.08, 0);
		f.of(stuff).box(
			[c[0] - 0.011, c[1] - 0.01, c[2] - 0.011],
			[c[0] + 0.011, c[1] + 0.016, c[2] + 0.011]
		);
	}
	if (p.bus) helmWheel(p, [x, foot + 0.74, z(edge - 0.02)]);
	chair(p, [x, foot, hip - way * 0.21], way);
}

/** The lining beside the driver, under the side window and over it, and the post before it. */
function flank(
	{ body: f, up, top, wall }: Plan,
	s: number,
	end: number,
	far: number,
	way: number
): void {
	const w = wall + 0.01;
	f.of(S.desk);
	f.quad([s * w, up, end], [s * w, up, far], [s * w, up + 0.72, far], [s * w, up + 0.72, end]);
	f.quad(
		[s * w, up + 0.72, end],
		[s * w, up + 0.72, far],
		[s * w * 0.94, up + 0.72, far],
		[s * w * 0.94, up + 0.72, end]
	);
	f.quad(
		[s * w, up + 1.95, end],
		[s * w, up + 1.95, far],
		[s * w * 0.9, top, far],
		[s * w * 0.9, top, end]
	);
	f.of(S.dark).bar(
		[
			[s * w, up + 0.5, far],
			[s * w * 0.99, up + 1.35, far - way * 0.04],
			[s * w * 0.93, up + 2.05, far - way * 0.18]
		],
		0.05,
		8
	);
}

/** The big flat wheel of a bus on its column. */
function helmWheel({ body: f }: Plan, [x, y, z]: P3): void {
	const rim = Array.from({ length: 25 }, (_, i): P3 => {
		const a = (i / 24) * Math.PI * 2;
		return [x + Math.cos(a) * 0.22, y + Math.sin(a) * 0.075, z + Math.sin(a) * 0.2];
	});
	tube(f.of(S.dark), rim, 0.014, 8);
	f.bar([rim[0]!, [x, y - 0.03, z], rim[12]!], 0.012, 6);
	f.bar(
		[
			[x, y - 0.03, z],
			[x, y - 0.4, z + 0.2]
		],
		0.035,
		8
	);
}

/** The driver's seat with its high back. */
function chair({ body: f }: Plan, [x, foot, z]: P3, way: number): void {
	const at = (across: number, h: number, ahead: number): P3 => [
		x + across,
		foot + h,
		z + way * ahead
	];
	f.of(S.dark);
	const rows = (
		[
			[0.4, 0.5, 0.23],
			[0.45, 0.47, 0.24],
			[0.44, 0.05, 0.24],
			[0.56, 0, 0.235],
			[0.9, -0.045, 0.225],
			[1.0, -0.055, 0.21],
			[1.06, -0.06, 0.17],
			[1.09, -0.065, 0.13],
			[1.14, -0.06, 0.14],
			[1.27, -0.075, 0.14],
			[1.32, -0.09, 0.125],
			[1.335, -0.115, 0.1],
			[1.27, -0.15, 0.13],
			[1.08, -0.14, 0.14],
			[1.0, -0.15, 0.2],
			[0.38, -0.08, 0.23]
		] as const
	).map(([h, ahead, half]) =>
		[-1, -0.8, 0, 0.8, 1].map((t) => at(half * t, h, ahead + (Math.abs(t) === 1 ? 0.05 : 0)))
	);
	f.grid(rows, true);
	f.box(at(-0.16, 0, 0.05), at(0.16, 0.4, 0.35));
}
