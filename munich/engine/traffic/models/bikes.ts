// A city bicycle and a cargo bike with somebody riding them. The legs are bones: each part hangs
// straight down here, and the shader bends it to the pedal.
import { SIZE } from '../sim/kinds';
import { rider } from './rider';
import { type Motion, type P3, Shape } from './shape';

export type Bike = {
	/** Along the bike: both axles, the pedals, the handlebar. */
	front: number;
	rear: number;
	pedals: number;
	bar: number;
	wheel: [number, number];
	cargo: boolean;
};
const at = (kind: 'bike' | 'cargo') => {
	const { length, nose, base } = SIZE[kind];
	return { front: length / 2 - nose, rear: length / 2 - nose - base };
};
const BIKES: Record<'bike' | 'cargo', Bike> = {
	bike: { ...at('bike'), pedals: -0.07, bar: 0.36, wheel: [0.35, 0.35], cargo: false },
	cargo: { ...at('cargo'), pedals: -0.46, bar: -0.02, wheel: [0.26, 0.33], cargo: true }
};
/** Height of the pedals' axle. */
export const BB = 0.29;

/** `ridden` false leaves it standing without anybody on it. */
export function bike(kind: 'bike' | 'cargo', fine: 0 | 1 | 2, ridden = true): Shape {
	const b = BIKES[kind];
	const shape = new Shape();
	const sides = [6, 4, 3][fine]!;
	const pivot = fine === 0;
	hoop(shape, [0, b.wheel[0], b.front], b.wheel[0], fine, b.cargo ? 'wheel' : 'front');
	hoop(shape, [0, b.wheel[1], b.rear], b.wheel[1], fine, 'wheel');
	const tube = (a: P3, c: P3, r = 0.016) => shape.bar(a, c, r, r, sides);
	const bb: P3 = [0, BB, b.pedals];
	const seat: P3 = [0, 0.9, b.pedals - 0.2];
	const head: P3 = [0, 0.82, b.bar - 0.02];
	shape.of('box');
	tube(bb, seat, 0.017);
	if (fine === 2 && !b.cargo) {
		tube(bb, head, 0.024);
		tube([0, b.wheel[1], b.rear], [0, 0.72, b.pedals - 0.14], 0.02);
		tube(head, [0, b.wheel[0], b.front], 0.018);
	} else if (b.cargo) {
		tube(bb, [0, 0.24, b.front - 0.25], 0.028);
		tube([0, 0.24, b.front - 0.25], [0, 0.55, b.front - 0.12], 0.024);
		tube([0, 0.55, b.front - 0.12], [0, 0.26, b.front], 0.02);
		tube([0, 0.3, b.pedals + 0.12], head, 0.022);
		crate(shape, b);
	} else {
		tube(bb, head, 0.021);
		tube([0, 0.72, b.pedals - 0.14], head, 0.018);
		tube(head, [0, b.wheel[0], b.front], 0.014);
	}
	if (fine < 2)
		for (const s of [-1, 1]) {
			tube([s * 0.05, 0.36, b.rear], [s * 0.02, 0.72, b.pedals - 0.14], 0.009);
			tube([s * 0.05, 0.36, b.rear], [s * 0.03, BB, b.pedals], 0.01);
		}
	if (fine === 2 && !b.cargo) {
		if (ridden) rider(shape, b, fine);
		return shape;
	}
	const grip: P3 = [0, 1.02, b.bar - 0.06];
	shape.of('plastic');
	tube(head, grip, 0.014);
	for (const s of [-1, 1]) shape.bar(grip, [s * 0.29, 1.04, b.bar - 0.15], 0.012, 0.014, sides);
	shape.of('leather').egg([0, 0.93, b.pedals - 0.22], [0.08, 0.035, 0.13], fine ? 5 : 8, 3, 1.3);
	if (fine === 0) fittings(shape, b, ridden);
	shape.of('headlight').box([-0.025, 0.86, b.bar + 0.03], [0.025, 0.91, b.bar + 0.06]);
	shape.of('taillight').box([-0.03, 0.6, b.rear - 0.12], [0.03, 0.64, b.rear - 0.1]);
	if (ridden) rider(shape, b, fine);
	if (pivot) crank(shape, bb);
	return shape;
}

/** A thin tyre with a few spokes. */
function hoop(shape: Shape, c: P3, r: number, fine: 0 | 1 | 2, motion: Motion): void {
	const n = [32, 12, 7][fine]!;
	const p = (i: number, x: number, k: number): P3 => {
		const t = ((i % n) / n) * Math.PI * 2;
		return [c[0] + x, c[1] + Math.sin(t) * k, c[2] + Math.cos(t) * k];
	};
	const w = 0.019;
	shape.of('tyre', motion, c);
	for (let i = 0; i < n; i++) {
		const loop: [number, number][] = [
			[-w, r - 0.03],
			[0, r],
			[w, r - 0.03],
			[-w, r - 0.03]
		];
		for (let k = 0; k < (fine === 2 ? 2 : 3); k++) {
			const [[x0, r0], [x1, r1]] = [loop[k]!, loop[k + 1]!];
			shape.quad(p(i, x0, r0), p(i, x1, r1), p(i + 1, x1, r1), p(i + 1, x0, r0));
		}
	}
	if (fine === 2) return;
	shape.of('rim', motion, c);
	const spokes = fine ? 4 : 18;
	for (let i = 0; i < spokes; i++) {
		const t = (i / spokes) * Math.PI * 2;
		const end = (x: number): P3 => [
			c[0] + x,
			c[1] + Math.sin(t) * (r - 0.03),
			c[2] + Math.cos(t) * (r - 0.03)
		];
		// Real spokes are two millimetres thick; near ones are drawn as thin, few far ones thicker.
		const [hub, thick] = [i % 2 ? -0.028 : 0.028, fine ? 0.003 : 0.0014];
		shape.bar([c[0] + hub, c[1], c[2]], end(0), thick, thick, 3);
	}
	if (fine) return;
	// The bright rim between tyre and spokes, and the hub.
	for (const s of [-1, 1])
		for (let i = 0; i < n; i++) {
			const [a, d] = s > 0 ? [i, i + 1] : [i + 1, i];
			shape.quad(
				p(a, s * 0.013, r - 0.027),
				p(a, s * 0.01, r - 0.05),
				p(d, s * 0.01, r - 0.05),
				p(d, s * 0.013, r - 0.027)
			);
		}
	shape.bar([c[0] - 0.045, c[1], c[2]], [c[0] + 0.045, c[1], c[2]], 0.018, 0.018, 8, true);
}

function fittings(shape: Shape, b: Bike, bags: boolean): void {
	// Mudguards and a carrier with a basket, as on most bicycles in the city.
	const guard = (z: number, r: number, from: number, to: number) => {
		const n = 7;
		const rows = Array.from({ length: n + 1 }, (_, i): P3[] => {
			const t = from + ((to - from) * i) / n;
			const [y, dz] = [r + Math.sin(t) * (r + 0.025), Math.cos(t) * (r + 0.025)];
			return [
				[0.028, y, z + dz],
				[-0.028, y, z + dz]
			];
		});
		shape.grid(rows).grid(rows.map((row) => row.slice().reverse()));
	};
	shape.of('plastic');
	guard(b.rear, b.wheel[1], 1.1, 3.3);
	if (!b.cargo) guard(b.front, b.wheel[0], 0.9, 2.6);
	shape.box([-0.06, 0.74, b.rear - 0.18], [0.06, 0.755, b.rear + 0.22]);
	// Bags hang beside the carrier; nobody leaves them on a bicycle at the kerb.
	if (!bags) return;
	for (const s of [-1, 1])
		shape.of('leather').egg([s * 0.115, 0.6, b.rear - 0.03], [0.05, 0.165, 0.15], 10, 6, 2.2);
}

/** The wooden box of a cargo bike, open at the top. */
function crate(shape: Shape, b: Bike): void {
	const [z0, z1] = [b.bar + 0.16, b.front - 0.18];
	const [low, high, h0, h1] = [0.24, 0.31, 0.3, 0.72];
	shape.of('box');
	const p = (x: number, y: number, z: number): P3 => [x, y, z];
	const ring = (w: number, y: number, dz: number): P3[] => [
		p(-w, y, z0 - dz),
		p(-w, y, z1 + dz),
		p(w, y, z1 + dz),
		p(w, y, z0 - dz)
	];
	const [a, c] = [ring(low, h0, 0), ring(high, h1, 0.06)];
	const d = ring(high - 0.03, h1, 0.03);
	const e = ring(low - 0.03, h0 + 0.1, -0.02);
	for (let i = 0; i < 4; i++) {
		const j = (i + 1) % 4;
		shape.quad(a[j]!, a[i]!, c[i]!, c[j]!);
		shape.quad(c[j]!, c[i]!, d[i]!, d[j]!);
		shape.quad(d[j]!, d[i]!, e[i]!, e[j]!);
	}
	shape.quad(e[0]!, e[1]!, e[2]!, e[3]!);
	// Without room for a child there is shopping in it.
	shape.of('leather').egg([0, 0.6, (z0 + z1) / 2 - 0.05], [0.17, 0.16, 0.2], 6, 4, 1.5);
}

function crank(shape: Shape, bb: P3): void {
	shape.of('steel', 'crank', bb);
	for (const s of [-1, 1]) {
		const y = bb[1] + s * 0.165;
		shape.bar([s * 0.05, bb[1], bb[2]], [s * 0.07, y, bb[2]], 0.011, 0.009, 5);
		shape.box(
			[s * 0.12 - 0.045, y - 0.012, bb[2] - 0.04],
			[s * 0.12 + 0.045, y + 0.012, bb[2] + 0.04]
		);
	}
	shape.bar([0.035, bb[1], bb[2]], [0.042, bb[1], bb[2]], 0.09, 0.09, 12, true);
}
