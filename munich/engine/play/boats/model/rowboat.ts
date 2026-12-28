// A rowing boat for hire, plank by plank: six overlapping planks a side, bent ribs, three benches,
// a backrest, floorboards, iron rowlocks and a black stem with its ring. `fine` is for a boat one
// stands beside or sits in; the plain one is for the rest of the lake.
import { made } from '../../../render/queue';
import { BOW, keelAt, sheerAt, skinAt, STERN } from './lines';
import { BENCH, benches, bottom, painter, ring, rowlocks, STERN_SEAT, widthAt } from './fitout';
import { add, cross, mix3, Shape, smooth, sub, unit, type V3 } from './shape';

export { BENCH, LOCK, lockX, STERN_SEAT } from './fitout';

/** Where one plank ends and the next begins, along the girth. The top one is the widest. */
const SEAMS = [0, 0.17, 0.33, 0.49, 0.64, 0.79, 1] as const;
const THICK = 0.018;
/** So many planks from the keel up wear bottom paint; the photographs show its edge on a seam. */
const PAINTED = 4;

const outward = (u: number, t: number): V3 => {
	const e = 0.004;
	const [a, b] = [skinAt(Math.max(u - e, 0), t), skinAt(Math.min(u + e, 1), t)];
	const [c, d] = [skinAt(u, Math.max(t - e, 0)), skinAt(u, Math.min(t + e, 1))];
	const n = unit(cross(sub(d, c), sub(b, a)));
	return n[0] < 0 || (Math.abs(n[0]) < 1e-3 && n[1] > 0) ? [-n[0], -n[1], -n[2]] : n;
};

/** Stations close together where the bow bends. */
const stations = (n: number): number[] =>
	Array.from({ length: n + 1 }, (_, i) => 1 - (1 - i / n) ** 1.25);

/** A place on plank `k`: `w` from its lower edge (0) to its upper one (1), `out` metres outside. */
function onPlank(u: number, k: number, w: number, out: number): V3 {
	const [low, high] = [SEAMS[k]!, SEAMS[k + 1]!];
	const t = low + (high - low) * w;
	// Between two seams a plank is nearly flat; only a little of the round is left in it.
	const flat = mix3(skinAt(u, low), skinAt(u, high), w);
	const p = mix3(flat, skinAt(u, t), 0.45);
	// Its lower edge lies over the plank below; at the stem all of them run out flush.
	const over = out + (k ? THICK * (1 - w) * smooth(1, 0.94, u) : 0);
	return u > 0.995 ? [0.012, p[1], p[2]] : add(p, outward(u, t), over);
}

function* planking(s: Shape, us: readonly number[], fine: boolean): Generator<void, void> {
	const open = () => 1;
	for (let k = 0; k < SEAMS.length - 1; k++) {
		const steps = fine ? [0, 0.35, 0.7, 1] : [0, 1];
		s.light = open;
		s.of(k < PAINTED ? 'under' : 'planks').skin(
			steps.map((w) => us.map((u) => onPlank(u, k, w, 0)))
		);
		// Under the lap hardly any light arrives.
		s.light = () => 0.4;
		if (k && fine)
			s.of(k <= PAINTED ? 'under' : 'planks').skin([
				us.map((u) => onPlank(u, k - 1, 1, 0)),
				us.map((u) => onPlank(u, k, 0, 0))
			]);
		yield;
	}
	s.light = shade;
}

/** The same planks from inside, darker towards the keel. */
function* lining(s: Shape, us: readonly number[], fine: boolean): Generator<void, void> {
	const row = (k: number, w: number) => us.map((u) => onPlank(u, k, w, -THICK * 1.4));
	for (let k = 0; k < SEAMS.length - 1; k++) {
		s.of('inside').skin(
			(fine ? [0, 0.5, 1] : [0, 1]).map((w) => row(k, w)),
			true
		);
		// The step where the next plank laps over it, or one looks out between them.
		// Dust and dirt lie on it.
		s.light = (p) => shade(p) * 0.4;
		if (k) s.of('dark').skin([row(k - 1, 1), row(k, 0)], true);
		s.light = shade;
		yield;
	}
}

function transom(s: Shape, fine: boolean): void {
	const ts = fine ? [0, 0.1, 0.2, 0.33, 0.49, 0.64, 0.79, 1] : [0, 0.33, 0.64, 1];
	for (const [z, back] of [
		[0, true],
		[0.03, false]
	] as const) {
		const rows = ts.map((t) => {
			const [x, y, at] = skinAt(0, t);
			return [-1, -0.5, 0, 0.5, 1].map((k): V3 => [k * x, y, at + z]);
		});
		s.of(back ? 'planks' : 'inside').skin(rows, !back);
	}
	const top = skinAt(0, 1);
	// Its upper edge is cut in a low arch.
	const arch = (z: number, y = 0): V3[] =>
		[-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => [
			top[0] * k,
			top[1] + y + 0.05 * (1 - k * k),
			top[2] + z
		]);
	s.of('rail').skin([arch(-0.012), arch(0.042)]);
	s.of('planks').skin([arch(-0.012, -0.1), arch(-0.012)], false);
	s.of('inside').skin([arch(0.042, -0.1), arch(0.042)], true);
}

/** Steam-bent ribs from gunwale to gunwale over the keel. */
function* ribs(s: Shape): Generator<void, void> {
	for (let z = STERN + 0.3; z < BOW - 0.3; z += 0.31) {
		const u = (z - STERN) / (BOW - STERN);
		const [near, far] = [0.02, 0.034];
		const line = (d: number, dz: number): V3[] =>
			[0.06, 0.15, 0.3, 0.45, 0.6, 0.75, 0.95].map((t) =>
				add(add(skinAt(u, t), outward(u, t), -d), [0, 0, dz])
			);
		const rows = [line(near, -0.012), line(far, -0.012), line(far, 0.012), line(near, 0.012)];
		s.of('inside').skin(rows);
		yield;
	}
}

/** The rubbing strake outside, the inner strip and the cap that joins them. */
function gunwale(s: Shape, us: readonly number[], fine: boolean): void {
	const at = (u: number, out: number, up: number): V3 => {
		const p = skinAt(u, 1);
		const n = outward(u, 0.97);
		const flat = unit([Math.abs(n[0]) + 0.02, 0, n[2]]);
		return [Math.max(p[0] + flat[0] * out, 0.012), p[1] + up, p[2] + flat[2] * out];
	};
	const profile = fine
		? [
				[0.003, -0.029],
				[0.02, -0.027],
				[0.027, -0.017],
				[0.028, -0.004],
				[0.021, 0.008],
				[-0.022, 0.012],
				[-0.032, 0.004],
				[-0.033, -0.03],
				[-0.016, -0.036]
			]
		: [
				[0.004, -0.03],
				[0.028, -0.016],
				[0.024, 0.01],
				[-0.036, 0.012],
				[-0.03, -0.034]
			];
	s.of('rail').skin(profile.map(([out, up]) => us.map((u) => at(u, out!, up!))));
}

function stem(s: Shape, fine: boolean): void {
	const path = [0, 0.15, 0.35, 0.6, 0.85, 1, 1.16].map((t): V3 => {
		const p = skinAt(1, Math.min(t, 1));
		const more = Math.max(t - 1, 0);
		return [0, p[1] + more * 0.72, p[2] + more * 0.1 - 0.01];
	});
	const wide = 0.041;
	const row = (x: number, z: number): V3[] => path.map((p) => [x, p[1], p[2] + z]);
	const post = [row(wide, -0.05), row(wide, 0.03), row(0.02, 0.05), row(-0.02, 0.05)];
	post.push(row(-wide, 0.03), row(-wide, -0.05), row(wide, -0.05));
	s.of('stem').skin(post, true);
	const top = path.at(-1)!;
	s.of('stem').board(
		[0, top[1] + 0.004, top[2] - 0.004],
		[0, 0, 0.046],
		[0.035, 0, 0],
		[0, 0.006, 0]
	);
	// The keel comes up behind it as a thin batten.
	const keel = Array.from({ length: fine ? 16 : 6 }, (_, i) => (i / (fine ? 15 : 5)) * 0.99);
	const batten = (x: number, y: number) => keel.map((u): V3 => [x, keelAt(u) + y, skinAt(u, 0)[2]]);
	s.of('planks').skin([
		batten(-0.016, 0.01),
		batten(-0.016, -0.035),
		batten(0.016, -0.035),
		batten(0.016, 0.01)
	]);
	if (!fine) return;
	s.of('iron').tube(
		[
			[0, top[1], top[2]],
			[0, top[1] + 0.05, top[2]]
		],
		0.007,
		6
	);
	ring(s, [0, top[1] + 0.072, top[2]], 0.024, 0.0055, [1, 0, 0]);
	ring(s, add(skinAt(0, 0.88), [-skinAt(0, 0.88)[0], 0, -0.03]), 0.026, 0.005, [1, 0, 0]);
	// Breasthook: a knee of solid wood that ties both gunwales to the stem.
	const [a, b] = [skinAt(0.93, 1), skinAt(0.985, 1)];
	const y = 0.004;
	s.of('rail').quad(
		[a[0] - 0.02, a[1] + y, a[2]],
		[b[0], b[1] + y, b[2]],
		[-b[0], b[1] + y, b[2]],
		[-a[0] + 0.02, a[1] + y, a[2]],
		[
			[0, 0.4],
			[0.24, 0.2],
			[0.24, 0],
			[0, -0.2]
		]
	);
}

/** The least light at a place inside: the hull and the benches keep the sky out. */
function shade([x, y, z]: V3): number {
	const u = (z - STERN) / (BOW - STERN);
	if (u <= 0.01 || u >= 0.99) return 1;
	const rim = sheerAt(u);
	const inside = Math.abs(x) < widthAt(z, Math.max(y, keelAt(u) + 0.02)) + 0.012 && y < rim - 0.02;
	if (!inside) return 1;
	const deep = (rim - y) / (rim - keelAt(u));
	let open = 1 - 0.55 * smooth(0, 1, deep);
	const under = (from: number, to: number, top: number) =>
		y < top - 0.03 ? smooth(0.16, -0.12, Math.max(from - z, z - to)) : 0;
	const [a, b] = [BENCH.rower, BENCH.bow];
	open *= 1 - 0.5 * under(a[0] - a[2], a[0] + a[2], a[1]);
	open *= 1 - 0.5 * under(b[0] - b[2], b[0] + b[2], b[1]);
	return open * (1 - 0.72 * under(STERN_SEAT.from, STERN_SEAT.to, STERN_SEAT.top));
}

export const rowboat = (fine: boolean): Shape => made(rowing(fine));
/** The same, its planks and its ribs one after the other. */
export function* rowing(fine: boolean): Generator<void, Shape> {
	const s = new Shape();
	s.light = shade;
	const us = stations(fine ? 26 : 9);
	const from = s.faces.length;
	yield* planking(s, us, fine);
	yield* lining(s, us, fine);
	if (fine) yield* ribs(s);
	gunwale(s, us, fine);
	if (fine) rowlocks(s);
	yield;
	s.mirror(from);
	yield;
	transom(s, fine);
	yield;
	stem(s, fine);
	yield;
	benches(s, fine);
	yield;
	bottom(s, fine);
	yield;
	if (fine) painter(s);
	return s;
}

/** The boat's outline where the water meets it. */
export function waterline(): V3[] {
	const n = 14;
	const left = Array.from({ length: n + 1 }, (_, i): V3 => {
		const z = STERN + 0.03 + (i / n) * (BOW - STERN - 0.25);
		return [Math.max(widthAt(z, 0.03), 0), 0.03, z];
	});
	return [
		...left,
		...left
			.slice()
			.reverse()
			.map((p): V3 => [-p[0], p[1], p[2]])
	];
}

/** The opening of the boat, a little below the gunwale: where no water may be drawn. */
export function lid(): V3[] {
	const us = stations(20);
	const left = us.map((u): V3 => {
		// Narrower than the hull at its own height, or its rim would stand out through the planks.
		const high = 0.24 + 0.1 * u * u;
		let t = 0.3;
		while (t < 0.93 && skinAt(u, t)[1] < high) t += 0.01;
		const p = skinAt(u, t);
		return [Math.max(p[0] - 0.03, 0), high, p[2] - (u > 0.9 ? 0.05 : 0)];
	});
	left[0] = [left[0]![0], left[0]![1], left[0]![2] + 0.03];
	return [
		...left,
		...left
			.slice()
			.reverse()
			.map((p): V3 => [-p[0], p[1], p[2]])
	];
}
