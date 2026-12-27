// Thin things in a gateway: rods between two points, rings of them, and a bicycle made of both.
import { face, type Spot } from '../../facades/frame';
import type { Skin, Soup } from '../../facades/soup';
import type { Axes } from './frame';

export type V3 = readonly [t: number, s: number, y: number];

/** A rod with three sides from p to q. */
export function rod(soup: Soup, axes: Axes, p: V3, q: V3, r: number, made: Skin): void {
	const [a, b] = [axes.at(...p), axes.at(...q)];
	const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
	const long = Math.hypot(...d) || 1;
	const k = d.map((v) => v / long) as [number, number, number];
	const side: Spot = Math.abs(k[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0];
	const cross = (u: Spot, v: Spot): Spot => [
		u[1] * v[2] - u[2] * v[1],
		u[2] * v[0] - u[0] * v[2],
		u[0] * v[1] - u[1] * v[0]
	];
	const unit = (v: Spot): Spot => {
		const l = Math.hypot(...v) || 1;
		return [v[0] / l, v[1] / l, v[2] / l];
	};
	const u = unit(cross(k, side));
	const v = cross(k, u);
	const on = (from: Spot, i: number): Spot => {
		const w = (i * Math.PI * 2) / 3;
		const [c, s] = [Math.cos(w) * r, Math.sin(w) * r];
		return [
			from[0] + u[0] * c + v[0] * s,
			from[1] + u[1] * c + v[1] * s,
			from[2] + u[2] * c + v[2] * s
		];
	};
	for (let i = 0; i < 3; i++) {
		const w = ((i + 0.5) * Math.PI * 2) / 3;
		const n: Spot = [
			u[0] * Math.cos(w) + v[0] * Math.sin(w),
			u[1] * Math.cos(w) + v[1] * Math.sin(w),
			u[2] * Math.cos(w) + v[2] * Math.sin(w)
		];
		face(soup, [on(a, i), on(a, i + 1), on(b, i + 1), on(b, i)], n, made, [
			[0, 0],
			[r, 0],
			[r, long],
			[0, long]
		]);
	}
}

export type Bike = { frame: Skin; dark: Skin; bright: Skin };
/** A bicycle that leans: `at` is where its rear wheel stands, `way` 1 or -1 the way it faces,
 * `lean` how far its saddle is from upright, towards the wall, and `stand` how high the floor lies
 * under its rear and its front wheel. */
export function bicycle(
	soup: Soup,
	axes: Axes,
	at: readonly [number, number],
	way: number,
	lean: number,
	{ frame, dark, bright }: Bike,
	[rear, front]: readonly [number, number]
): void {
	const spot = (x: number, y: number, z = 0): V3 => [
		at[0] + way * x,
		at[1] + (lean * y) / 0.95 + z,
		y + rear + ((front - rear) * x) / 1.04 + 0.012
	];
	const line = (made: Skin, r: number, ...p: V3[]) => {
		for (let i = 1; i < p.length; i++) rod(soup, axes, p[i - 1]!, p[i]!, r, made);
	};
	const WHEEL = 0.34;
	for (const hub of [0, 1.04]) {
		const rim = Array.from({ length: 15 }, (_, i) => {
			const a = (i / 14) * Math.PI * 2;
			return spot(hub + Math.cos(a) * WHEEL, WHEEL + Math.sin(a) * WHEEL);
		});
		line(dark, 0.021, ...rim);
		for (let i = 0; i < 7; i++) line(bright, 0.002, rim[i * 2]!, rim[(i * 2 + 7) % 14]!);
		// The guard over the wheel.
		const guard = Array.from({ length: 6 }, (_, i) => {
			const a = 0.3 + (i / 5) * 2.3;
			return spot(hub + Math.cos(a) * 0.385, WHEEL + Math.sin(a) * 0.385);
		});
		line(dark, 0.014, ...guard);
	}
	const [crank, seat, head, fork] = [
		spot(0.44, 0.29),
		spot(0.3, 0.8),
		spot(0.86, 0.86),
		spot(0.9, 0.7)
	];
	line(frame, 0.017, crank, seat, head);
	line(frame, 0.019, crank, fork);
	line(frame, 0.012, spot(0, WHEEL), crank);
	line(frame, 0.01, spot(0, WHEEL), spot(0.32, 0.72));
	line(frame, 0.013, head, fork, spot(1.04, WHEEL));
	line(bright, 0.013, seat, spot(0.27, 0.93));
	line(dark, 0.035, spot(0.14, 0.95), spot(0.38, 0.95));
	line(bright, 0.012, head, spot(0.84, 1.03));
	line(
		bright,
		0.011,
		spot(0.72, 1.06, -0.27),
		spot(0.86, 1.04, -0.1),
		spot(0.86, 1.04, 0.1),
		spot(0.72, 1.06, 0.27)
	);
	line(dark, 0.017, spot(0.72, 1.06, 0.27), spot(0.62, 1.055, 0.28));
	line(dark, 0.017, spot(0.72, 1.06, -0.27), spot(0.62, 1.055, -0.28));
	// Carrier, lamp, pedals.
	line(bright, 0.008, spot(0.26, 0.74), spot(-0.2, 0.72), spot(0, WHEEL));
	line(bright, 0.03, spot(0.92, 0.84), spot(0.98, 0.84));
	line(dark, 0.02, spot(0.36, 0.2, 0.05), spot(0.36, 0.2, 0.15));
	line(dark, 0.02, spot(0.52, 0.38, -0.05), spot(0.52, 0.38, -0.15));
}
