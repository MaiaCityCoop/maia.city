// The inside of a tram section or a bus, made from the same table that says where its doors and
// seats are, so what one sees is what one can sit on: walls with their windows left open to the
// city, a ceiling with a line of light, poles, seats in the blue of the house.
import { type P3, Shape } from '../../traffic/models/shape';
import { glowing } from '../paint';
import type { Cabin } from '../ride';

/** Window sills and tops over the floor. */
export const [SILL, TOP] = [0.82, 1.95];

export function saloonShape(cabin: Cabin): Shape {
	const s = new Shape();
	const { half, back, front, up, ceiling } = cabin.floor;
	const wide = cabin.width / 2 - 0.05;
	const [z0, z1] = [back, front];
	// Floor and ceiling.
	s.of('steel').quad([half, up, z0], [half, up, z1], [-half, up, z1], [-half, up, z0]);
	s.of('white')
		.quad([-0.62, ceiling, z0], [-0.62, ceiling, z1], [0.62, ceiling, z1], [0.62, ceiling, z0])
		.quad(
			[wide, ceiling - 0.22, z0],
			[0.62, ceiling, z0],
			[0.62, ceiling, z1],
			[wide, ceiling - 0.22, z1]
		)
		.quad(
			[-0.62, ceiling, z0],
			[-wide, ceiling - 0.22, z0],
			[-wide, ceiling - 0.22, z1],
			[-0.62, ceiling, z1]
		);
	for (const x of [-0.45, 0.45])
		glowing(
			s,
			'light',
			[x - 0.05, ceiling - 0.006, z0 + 0.1],
			[x + 0.05, ceiling - 0.006, z0 + 0.1],
			[x + 0.05, ceiling - 0.006, z1 - 0.1],
			[x - 0.05, ceiling - 0.006, z1 - 0.1]
		);
	for (const side of [1, -1] as const) wall(s, cabin, side, wide, [z0, z1]);
	for (const { at, sit, face } of cabin.seats) if (sit) seat(s, at as P3, face > 0 ? 1 : -1);
	poles(s, cabin);
	ends(s, cabin, wide);
	return s;
}

/** A face towards the middle of the car. */
function inner(s: Shape, side: 1 | -1, x: number, z: [number, number], y: [number, number]): void {
	const p = (yy: number, zz: number): P3 => [side * x, yy, zz];
	const list = [p(y[0], z[0]), p(y[1], z[0]), p(y[1], z[1]), p(y[0], z[1])] as const;
	if (side > 0) s.quad(...list);
	else s.quad(list[3], list[2], list[1], list[0]);
}

function wall(s: Shape, cabin: Cabin, side: 1 | -1, wide: number, [z0, z1]: [number, number]) {
	const { up, ceiling } = cabin.floor;
	const [low, sill, top] = [up, up + SILL, up + TOP];
	const doors = cabin.doors
		.filter((d) => d.side === side)
		.map((d) => [d.at[2] - d.wide / 2, d.at[2] + d.wide / 2] as const)
		.sort((a, b) => a[0] - b[0]);
	let from = z0;
	const spans: [number, number][] = [];
	for (const [a, b] of doors) {
		if (a > from) spans.push([from, Math.min(a, z1)]);
		from = Math.max(from, b);
	}
	if (from < z1) spans.push([from, z1]);
	s.of('white');
	inner(s, side, wide, [z0, z1], [top, ceiling - 0.2]);
	for (const [a, b] of spans) {
		s.of('white');
		inner(s, side, wide, [a, b], [low, sill]);
		// The ledge under the glass, where an elbow rests.
		s.of('grey').bar([side * wide, sill, a], [side * wide, sill, b], 0.022, 0.022, 6);
		const n = Math.max(1, Math.round((b - a) / 1.5));
		for (let i = 0; i <= n; i++) {
			const z = a + ((b - a) * i) / n;
			const w = 0.045;
			s.of('plastic').box(
				[side * wide - 0.02, sill, Math.max(z - w, z0)],
				[side * wide + 0.02, top, Math.min(z + w, z1)]
			);
		}
	}
	for (const [a, b] of doors) {
		const m = (a + b) / 2;
		s.of('plastic').bar([side * wide, top, a], [side * wide, top, b], 0.03, 0.03, 6);
		for (const z of [a, m - 0.018, m + 0.018, b])
			s.bar([side * wide, low, z], [side * wide, top, z], 0.018, 0.018, 6);
		s.of('sign').bar(
			[side * (wide - 0.08), low + 0.75, a - 0.04],
			[side * (wide - 0.08), low + 1.5, a - 0.04],
			0.016,
			0.016,
			8,
			true
		);
	}
}

/** Two shells side by side, facing ahead, on one foot. */
function seat(s: Shape, at: P3, side: 1 | -1): void {
	const [x, y, z] = at;
	for (const dx of [0, -side * 0.45]) {
		const c = x + dx;
		if (side * c < 0.12) continue;
		s.of('blue').egg([c, y + 0.44, z + 0.02], [0.205, 0.045, 0.21], 12, 6, 2.2);
		const back = [0.46, 0.7, 0.95, 1.1].map((h, i): P3[] => {
			const lean = -0.19 - i * 0.035;
			const w = [0.2, 0.205, 0.2, 0.15][i]!;
			return [
				[c + w, y + h, z + lean + 0.03],
				[c, y + h, z + lean],
				[c - w, y + h, z + lean + 0.03]
			];
		});
		s.of('blue').grid(back.map((r) => r.slice().reverse()));
		s.of('grey').grid(back.map((r) => r.map(([a, b, d]): P3 => [a, b, d - 0.03])));
	}
	s.of('grey').bar([x - side * 0.22, y, z], [x - side * 0.22, y + 0.41, z], 0.04, 0.05, 8);
	const rail: P3 = [x - side * 0.68, y + 1.08, z - 0.27];
	s.of('sign').bar(rail, [x + side * 0.12, y + 1.13, z - 0.29], 0.013, 0.013, 7, true);
}

function poles(s: Shape, cabin: Cabin): void {
	const { up, ceiling, half } = cabin.floor;
	for (const door of cabin.doors)
		for (const d of [-1, 1]) {
			const x = door.side * (half - 0.72);
			const z = door.at[2] + d * (door.wide / 2 + 0.05);
			s.of('sign').bar([x, up, z], [x, ceiling, z], 0.017, 0.017, 9);
		}
	for (const x of [-0.5, 0.5])
		s.of('sign').bar(
			[x, ceiling - 0.32, cabin.floor.back + 0.3],
			[x, ceiling - 0.32, cabin.floor.front - 0.3],
			0.015,
			0.015,
			8,
			true
		);
}

/** The folding wall to the next section, or the cab's wall with its window. */
function ends(s: Shape, cabin: Cabin, wide: number): void {
	const { up, ceiling, back, front } = cabin.floor;
	const top = ceiling;
	const end = (z: number, way: 1 | -1, open: boolean) => {
		const gap = open ? 0.72 : 0;
		const quad = (x0: number, x1: number, y0: number, y1: number) => {
			const p = (x: number, y: number): P3 => [x, y, z];
			const list = [p(x0, y0), p(x0, y1), p(x1, y1), p(x1, y0)] as const;
			if (way > 0) s.quad(list[3], list[2], list[1], list[0]);
			else s.quad(...list);
		};
		s.of(open ? 'bellows' : 'white');
		if (open) {
			quad(-wide, -gap, up, top);
			quad(gap, wide, up, top);
			quad(-gap, gap, up + 2.02, top);
			return;
		}
		quad(-wide, wide, up, up + 1);
		quad(-wide, wide, up + 1.95, top);
		s.of('glass');
		quad(-wide, wide, up + 1, up + 1.95);
	};
	end(front, -1, cabin.open.front);
	end(back, 1, cabin.open.back);
}
