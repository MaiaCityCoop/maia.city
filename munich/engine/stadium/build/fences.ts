// Wire and nets: the fences between the stands and the grass, the screens between two blocks, the
// high nets behind the goals, and the nets of the goals that hang from their bars and shake.
import type { Wall } from '../plan/ground';
import { PITCHSIDE } from '../plan/ground';
import { PITCH } from '../plan/frame';
import { walls } from '../plan/walk';
import type { Form, V3 } from './form';

/** Wire between posts of a fence; `poles` is the mould for what is solid. */
function woven(veil: Form, poles: Form, w: Wall, colour: number): void {
	const [dx, dz] = [w.to[0] - w.from[0], w.to[1] - w.from[1]];
	const long = Math.hypot(dx, dz);
	const at = (u: number, y: number): V3 => [w.from[0] + dx * u, y, w.from[1] + dz * u];
	veil.of('mesh', 0x6d7578, 0.5);
	veil.quad(at(0, w.low), at(1, w.low), at(1, w.high), at(0, w.high));
	poles.of('steel', colour, 0.5, 0.8);
	const n = Math.max(Math.round(long / 2.6), 1);
	for (let i = 0; i <= n; i++) poles.rod([at(i / n, w.low), at(i / n, w.high + 0.04)], 0.027, 5);
	poles.rod([at(0, w.high), at(1, w.high)], 0.022, 5);
	poles.rod([at(0, w.low + 0.08), at(1, w.low + 0.08)], 0.018, 4);
}

export function fences(veil: Form, poles: Form): void {
	for (const w of walls())
		if (w.kind === 'fence') woven(veil, poles, w, w.high > 1.5 ? 0x7d878c : 0xb9c0c3);
		else if (w.kind === 'screen') woven(veil, poles, w, 0x6f8ba3);
	const { high, half } = PITCHSIDE.nets;
	for (const x of [-64.4, 61.2]) {
		poles.of('steel', 0x8b9498, 0.5, 0.8);
		for (let z = -half; z <= half + 0.1; z += half / 3)
			poles.rod(
				[
					[x, 0, z],
					[x, high + 0.1, z]
				],
				0.055,
				6
			);
		poles.rod(
			[
				[x, high, -half],
				[x, high, half]
			],
			0.012,
			4
		);
		veil.of('net', 0x9aa3a6, 0.8, 0.4);
		const n = 24;
		// It hangs in shallow bows between its posts.
		const sag = (i: number) => 0.22 * Math.abs(Math.sin(((i / n) * 6 * Math.PI) / 1));
		for (let i = 0; i < n; i++) {
			const [a, b] = [-half + (2 * half * i) / n, -half + (2 * half * (i + 1)) / n];
			veil.quad(
				[x, 0.3, a],
				[x, 0.3, b],
				[x, high - sag(i + 1) * 0.4, b],
				[x, high - sag(i) * 0.4, a],
				[
					[a, 0],
					[b, 0],
					[b, high],
					[a, high]
				]
			);
		}
	}
}

/** White posts and bar, the frame behind, and the net between them. */
export function goals(veil: Form, poles: Form): void {
	const { wide, high, post, deep, flare } = PITCH.goal;
	const r = post / 2;
	for (const side of [-1, 1]) {
		// The post stands on the goal line, its front flush with it.
		const x = side * (PITCH.long / 2 - 0.0) + side * -r + side * 0.0;
		const half = wide / 2 + r;
		poles.of('paint', 0xf0f1ee, 0.35);
		poles.rod(
			[
				[x, 0, -half],
				[x, high + r, -half]
			],
			r,
			12
		);
		poles.rod(
			[
				[x, 0, half],
				[x, high + r, half]
			],
			r,
			12
		);
		poles.rod(
			[
				[x, high + r, -half - r],
				[x, high + r, half + r]
			],
			r,
			12
		);
		poles.of('steel', 0x9ba3a6, 0.5, 0.3);
		const back = x + side * (deep + 0.35);
		for (const z of [-half, half]) {
			poles.rod(
				[
					[x, high, z],
					[x + side * flare, high - 0.12, z]
				],
				0.02,
				5
			);
			poles.rod(
				[
					[back, 0, z],
					[back, high * 0.96, z]
				],
				0.035,
				6
			);
		}
		poles.rod(
			[
				[x, 0.03, -half],
				[x + side * deep, 0.03, -half],
				[x + side * deep, 0.03, half],
				[x, 0.03, half]
			],
			0.022,
			5
		);
		net(veil, poles, x, side, half);
	}
}

/** Metres out of the goal and height of the net at a share of its way from the bar to the ground. */
export function netShape(t: number): readonly [out: number, y: number] {
	const { high, post, deep, flare } = PITCH.goal;
	// Clips hold it behind the bar, at half its height: nothing of it stands over the bar.
	const [from, y] = [post / 2, high + post * 0.3];
	// Then a third back to the rope between the posts behind, sagging, and down and out to the ground.
	if (t < 0.25) {
		const u = t / 0.25;
		return [from + (flare - from) * u, y - 0.16 * u - 0.07 * Math.sin(u * Math.PI)];
	}
	const u = (t - 0.25) / 0.75;
	return [flare + (deep - flare) * u - 0.16 * Math.sin(u * Math.PI), (y - 0.16) * (1 - u)];
}

/** From the bar back and down to the ground; it bows inwards under its own weight. */
function net(veil: Form, solid: Form, x: number, side: number, half: number): void {
	const [rows, columns] = [12, 18];
	const free = (t: number, u: number) =>
		Math.max(Math.sin(t * Math.PI) * Math.min(1, 4 * Math.sin(u * Math.PI)), 0.02);
	const p = (t: number, u: number): V3 => {
		const [o, y] = netShape(t);
		const pull = 0.05 * Math.sin(u * 6 * Math.PI) ** 2 * Math.sin(t * Math.PI);
		return [x + side * (o + pull), Math.max(y, 0.02), -half + 2 * half * u];
	};
	const run = (t: number) => t * 3.2;
	veil.of('net', 0xf1f3f0, 0.7, 1);
	for (let i = 0; i < rows; i++)
		for (let k = 0; k < columns; k++) {
			const [t, s] = [i / rows, (i + 1) / rows];
			const [u, v] = [k / columns, (k + 1) / columns];
			veil.loose(
				p(t, u),
				p(t, v),
				p(s, v),
				p(s, u),
				[
					[2 * half * u, run(t)],
					[2 * half * v, run(t)],
					[2 * half * v, run(s)],
					[2 * half * u, run(s)]
				],
				[free(t, u), free(t, v), free(s, v), free(s, u)]
			);
		}
	veil.extra = 0.02;
	for (const end of [0, 1])
		for (let i = 0; i < rows; i++) {
			const [a, b] = [netShape(i / rows), netShape((i + 1) / rows)];
			const z = end ? half : -half;
			const c = (o: number, y: number): V3 => [x + side * o, Math.max(y, 0.02), z];
			veil.quad(c(0, a[1]), c(a[0], a[1]), c(b[0], b[1]), c(0, b[1]), [
				[0, a[1]],
				[a[0], a[1]],
				[b[0], b[1]],
				[0, b[1]]
			]);
		}
	// The ropes it hangs in: along the bar, along its upper bend and down both its sides.
	solid.of('net', 0xf1f3f0, 0.7, 0.02);
	const along = Array.from({ length: columns + 1 }, (_, k) => k / columns);
	for (const [t, r] of [
		[0, 0.009],
		[0.25, 0.007]
	] as const)
		for (let k = 0; k < columns; k++) {
			const [u, v] = [along[k]!, along[k + 1]!];
			solid.extra = (free(t, u) + free(t, v)) / 2;
			solid.rod([p(t, u), p(t, v)], r, 4);
		}
	solid.extra = 0.02;
	for (const u of [0, 1])
		solid.rod(
			Array.from({ length: rows + 1 }, (_, i) => p(i / rows, u)),
			0.007,
			4
		);
}
