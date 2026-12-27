// What carries the canvas: columns under the edge of the nave, ribs that follow the roof, braces
// and purlins; posts under the balconies. Of timber as in the old halls, or of steel lattice.
import { Color } from 'three';
import { ceilingAt, hullAt } from '../hull';
import { FLOOR, GALLERY, type Hall } from '../plan';
import { Loam, type V2, type V3 } from './clay';
import { at, type Stock } from './stock';

/** Points along the underside of the canvas from the ridge to a wall; `down` metres under it. */
export function slope(h: Hall, down: number, from = 0, to = h.half): V2[] {
	const { tent, nave } = h;
	const w = tent.wide / 2;
	const all = [0, nave * 0.45, nave - 0.02, nave + 0.02, w * 0.76, h.half];
	const inner = all.filter((x) => x > from + 0.05 && x < to - 0.05);
	return [from, ...inner, to].map((x): V2 => [x, hullAt(tent, x) - down]);
}
/** Whether the frame shows, or a hung ceiling hides it. */
export const bare = ({ look }: Hall): boolean =>
	look.ceiling === 'strips' || look.ceiling === 'rauten';

/** One rib with its two columns and their braces, standing at z = 0. */
function rib(h: Hall, fine: boolean): Loam {
	const c = new Loam();
	const { look, nave, tent } = h;
	const steel = look.frame === 'steel';
	const hue = steel ? 0xb9bfc0 : look.wood;
	const thick = steel ? 0.12 : 0.17;
	const top = ceilingAt(tent, look, nave * 1.001);
	const stuff = steel ? 'paint' : 'timber';
	for (const s of [-1, 1]) {
		const x = s * nave;
		c.of(hue, stuff).beam([x, 0, 0], [x, top, 0], thick * 2, thick * 2);
		// Over the aisles' roof it stands inside the upright strip of canvas.
		const high = hullAt(tent, nave - 0.03) - 0.1;
		c.beam([x - s * thick, top - 0.3, 0], [x - s * thick, high, 0], thick * 1.8, thick * 1.8);
		// A foot of painted boards, as high as a table, and a head under the rib.
		c.of(look.paint).box([x, 0.52, 0], [thick * 2 + 0.08, 1.04, thick * 2 + 0.08]);
		c.box([x, 1.08, 0], [thick * 2 + 0.14, 0.08, thick * 2 + 0.14]);
		c.of(hue, stuff).box([x, top - 0.12, 0], [thick * 2 + 0.16, 0.2, thick * 2 + 0.16]);
		if (!bare(h)) continue;
		for (const [from, to] of [
			[0, nave - 0.12],
			[nave, h.half]
		] as const) {
			const line = slope(h, steel ? 0.12 : 0.24, from, to);
			line[0] = from ? [from, line[1]![1]] : line[0]!;
			for (let i = 1; i < line.length; i++) {
				const [p, q] = [line[i - 1]!, line[i]!];
				if (Math.abs(p[0] - q[0]) < 0.1) continue;
				c.of(hue, stuff).beam(
					[s * p[0], p[1], 0],
					[s * q[0], q[1], 0],
					thick * 1.5,
					steel ? 0.12 : 0.36
				);
				if (steel && fine) lattice(c.of(hue), [s * p[0], p[1]], [s * q[0], q[1]]);
			}
		}
		// Braces from the column into the nave and out over the aisle.
		const y = hullAt(tent, nave - 0.03);
		const brace = (a: V3, b: V3) => c.of(hue, stuff).beam(a, b, thick * 1.1, thick * 1.3);
		brace([x, y - 2.3, 0], [s * (nave - 2.6), hullAt(tent, nave - 2.6) - 0.35, 0]);
		brace([x, top - 1.9, 0], [s * (nave + 1.9), hullAt(tent, nave + 1.9) - 0.3, 0]);
		if (fine) c.of(0x2a2826, 'steel').box([x, y - 2.3, 0], [thick * 2 + 0.03, 0.34, 0.14]);
	}
	return c;
}
/** Second chord and diagonals of a steel rib. */
function lattice(c: Loam, a: V2, b: V2): void {
	const n = Math.max(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6), 1);
	const point = (t: number, down: number): V3 => [
		a[0] + (b[0] - a[0]) * t,
		a[1] + (b[1] - a[1]) * t - down,
		0
	];
	c.beam(point(0, 0.42), point(1, 0.42), 0.1, 0.08);
	for (let i = 0; i < n; i++)
		c.beam(point(i / n, i % 2 ? 0.42 : 0), point((i + 1) / n, i % 2 ? 0 : 0.42), 0.04, 0.04);
}

/** Purlins of one bay, and braces like a Saint Andrew's cross between two columns. */
function between(h: Hall, long: number): Loam {
	const c = new Loam();
	const { tent, look, nave } = h;
	const steel = look.frame === 'steel';
	c.of(steel ? 0xb9bfc0 : look.wood, steel ? 'paint' : 'timber');
	const beam = (x: number, y: number, w: number, high: number) =>
		c.beam([x, y, 0], [x, y, -long], w, high);
	for (const s of [-1, 1]) {
		beam(s * nave, ceilingAt(tent, look, nave * 1.001) - 0.02, 0.2, 0.26);
		if (!bare(h)) continue;
		for (let x = 1.1; x < nave - 0.5; x += 2.2) beam(s * x, hullAt(tent, x) - 0.09, 0.1, 0.15);
		for (let x = nave + 1.6; x < h.half - 0.5; x += 2.1)
			beam(s * x, hullAt(tent, x) - 0.08, 0.09, 0.13);
		beam(s * (nave - 0.12), hullAt(tent, nave - 0.03) - 0.12, 0.18, 0.24);
	}
	if (bare(h)) beam(0, hullAt(tent, 0) - 0.12, 0.16, 0.26);
	return c;
}

/** The upright strip where the nave's roof steps up over the aisles': boards with small windows. */
export function clerestory(h: Hall, long: number): Loam {
	const c = new Loam();
	const { tent, look, nave } = h;
	const [y0, y1] = [ceilingAt(tent, look, nave * 1.002) - 0.3, hullAt(tent, nave - 0.03) + 0.16];
	for (const s of [-1, 1]) {
		const x = s * (nave - 0.05);
		const [a, b] = s > 0 ? [-long, 0] : [0, -long];
		c.of(look.wood, 'boards').pane(
			[x, y0, a],
			[x, y0, b],
			[x, y1, b],
			[x, y1, a],
			[a, y0],
			[b - a, y1 - y0]
		);
		if (look.drop > 0) continue;
		for (const t of [0.28, 0.72]) {
			c.of(0xffffff, 'pane').box([x, (y0 + y1) / 2 + 0.12, -long * t], [0.06, 0.62, 1.5]);
			c.of(look.paint).box([x - s * 0.05, (y0 + y1) / 2 - 0.23, -long * t], [0.12, 0.07, 1.66]);
		}
	}
	return c;
}

/** Posts under the front edge of the balconies, with a carved head. */
function post(h: Hall): Loam {
	const c = new Loam();
	const y = GALLERY.y - GALLERY.thick;
	c.of(h.look.wood, 'timber').box([0, y / 2, 0], [0.2, y, 0.2]);
	c.of(h.look.paint)
		.box([0, FLOOR + 0.5, 0], [0.25, 1, 0.25])
		.box([0, y - 0.32, 0], [0.27, 0.07, 0.27]);
	c.of(h.look.wood, 'timber');
	for (const s of [-1, 1]) c.beam([0, y - 0.75, 0], [0, y - 0.06, s * 0.68], 0.11, 0.12);
	return c;
}

export function* frame(h: Hall, stock: Stock): Generator<void> {
	const { ribs, room, balconies, edge } = h;
	const long = -ribs[1]!;
	const [near, far] = [rib(h, true), rib(h, false)];
	const ribKind = stock.kind({ shape: near, until: 45 }, { shape: far, until: 1e6 });
	const bay = stock.kind({ shape: between(h, long), until: 1e6 });
	const strip = stock.kind({ shape: clerestory(h, long), until: 1e6 });
	const stay = stock.kind({ shape: post(h), until: 1e6 });
	yield;
	const low = balconies[0]!;
	const own = (i: number) => {
		// Old timber is dark against the bright cloth.
		const v = (h.look.frame === 'steel' ? 0.9 : 0.5) + 0.16 * ((i * 0.618) % 1);
		return new Color(v, v, v * 0.98);
	};
	ribs.forEach((z, i) => {
		if (z < room.z1 - 0.2 && z > room.z0 + 0.3) stock.put(ribKind, at(0, 0, z), own(i));
		if (i < ribs.length - 1) {
			stock.put(bay, at(0, 0, z), own(i));
			stock.put(strip, at(0, 0, z), own(i + 3));
		}
		if (z < low.z1 && z > low.z0)
			for (const s of [-1, 1]) stock.put(stay, at(s * (edge + 0.12), 0, z), own(i + s));
	});
}
