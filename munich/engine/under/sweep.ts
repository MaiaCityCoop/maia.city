// Draws strips and boxes along a track into plain lists of corners.
import { type Line, spot } from './line';
import type { P2, Strip } from './section';

export type Mesh = {
	pos: number[];
	nor: number[];
	track: number[];
	ahead: number[];
	colour: number[];
	stuff: number[];
	index: number[];
};

const here = spot();
/** One strip of the section drawn along the track through the given places. */
export function sweep(out: Mesh, line: Line, places: number[], strip: Strip): void {
	const { points, colour, rough, metal = 0, grain = 0 } = strip;
	const soft = points.length > 8;
	const across = soft ? points.length : (points.length - 1) * 2;
	const first = out.pos.length / 3;
	places.forEach((s) => {
		const { x, y, z, dx, dz, lean } = line.read(s, here);
		const flat = Math.hypot(dx, dz);
		const [ax, az] = [dx / flat, dz / flat];
		const put = (p: P2, n: P2) => {
			// Rails, slab and third rail lean with the track; the walls do too, which nobody sees.
			const right = p[0] + p[1] * lean;
			const up = p[1] - p[0] * lean;
			out.pos.push(x - az * right, y + up, z + ax * right);
			out.nor.push(-az * n[0], n[1], ax * n[0]);
			out.track.push(p[0], p[1], s);
			out.ahead.push(ax, az);
			out.colour.push(...colour);
			out.stuff.push(rough, metal, 0, grain);
		};
		for (let i = 0; i + 1 < points.length; i++) {
			const [a, b] = [points[i]!, points[i + 1]!];
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
			// The section runs with its open side to the right, seen in the direction of travel.
			const n: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
			if (!soft) {
				put(a, n);
				put(b, n);
				continue;
			}
			const before = points[i - 1] ?? points.at(-2)!;
			const m: P2 = [b[1] - before[1], -(b[0] - before[0])];
			const k = Math.hypot(...m);
			put(a, i ? [m[0] / k, m[1] / k] : n);
			if (i + 2 === points.length) put(b, n);
		}
	});
	const step = soft ? 1 : 2;
	for (let r = 0; r + 1 < places.length; r++)
		for (let i = 0; i + 1 < across; i += step) {
			const a = first + r * across + i;
			const [b, c, d] = [a + 1, a + across, a + across + 1];
			out.index.push(a, c, b, b, c, d);
		}
}

/** Things that stand at intervals: sleepers, posts, lamps, brackets. */
export function boxAt(
	out: Mesh,
	line: Line,
	s: number,
	[x0, x1, y0, y1, long]: [number, number, number, number, number],
	colour: [number, number, number],
	[rough, metal, glow, grain]: [number, number, number, number]
): void {
	const { x, y, z, dx, dz } = line.read(s, here);
	const flat = Math.hypot(dx, dz);
	const [ax, az] = [dx / flat, dz / flat];
	const corner = (right: number, up: number, on: number, n: [number, number, number]) => {
		out.pos.push(x - az * right + ax * on, y + up, z + ax * right + az * on);
		out.nor.push(-az * n[0] + ax * n[2], n[1], ax * n[0] + az * n[2]);
		out.track.push(right, up, s + on);
		out.ahead.push(ax, az);
		out.colour.push(...colour);
		out.stuff.push(rough, metal, glow, grain);
	};
	const h = long / 2;
	const side = (list: [number, number, number][], n: [number, number, number]) => {
		const a = out.pos.length / 3;
		for (const [r, u, o] of list) corner(r, u, o, n);
		out.index.push(a, a + 1, a + 2, a, a + 2, a + 3);
	};
	side(
		[
			[x0, y1, -h],
			[x1, y1, -h],
			[x1, y1, h],
			[x0, y1, h]
		],
		[0, 1, 0]
	);
	side(
		[
			[x0, y0, -h],
			[x0, y0, h],
			[x1, y0, h],
			[x1, y0, -h]
		],
		[0, -1, 0]
	);
	side(
		[
			[x1, y0, -h],
			[x1, y0, h],
			[x1, y1, h],
			[x1, y1, -h]
		],
		[1, 0, 0]
	);
	side(
		[
			[x0, y0, -h],
			[x0, y1, -h],
			[x0, y1, h],
			[x0, y0, h]
		],
		[-1, 0, 0]
	);
	side(
		[
			[x0, y0, h],
			[x0, y1, h],
			[x1, y1, h],
			[x1, y0, h]
		],
		[0, 0, 1]
	);
	side(
		[
			[x0, y0, -h],
			[x1, y0, -h],
			[x1, y1, -h],
			[x0, y1, -h]
		],
		[0, 0, -1]
	);
}
