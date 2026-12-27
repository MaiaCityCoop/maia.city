// The four masts: slender tubes of pale concrete that grow thinner towards the sky, rungs up one
// side, a railed platform under the top, and there the wall of lamps that looks down at the grass.
import { MAST, type Mast, MASTS } from '../plan/things';
import type { Form, V3 } from './form';

const PAINT = 0x9ea6aa;

/** Radius of the tube on the ground and at its top, half of what the plan says. */
export const TUBE = { foot: MAST.foot / 2, top: MAST.top / 2 } as const;
const round = (y: number) => TUBE.foot + ((TUBE.top - TUBE.foot) * y) / MAST.high;

/** `bare` leaves out what one only sees from below: far away a mast is its tube and its head. */
export function mast(f: Form, m: Mast, bare: boolean): void {
	const top = MAST.high - 1;
	const [sides, parts] = bare ? [7, 1] : [18, 6];
	const on = (k: number, y: number): [V3, V3] => {
		const t = (k / sides) * Math.PI * 2;
		const r = round(y);
		return [
			[m.x + Math.cos(t) * r, y, m.z + Math.sin(t) * r],
			[Math.cos(t), 0, Math.sin(t)]
		];
	};
	for (let i = 0; i < parts; i++) {
		const [y0, y1] = [(top * i) / parts, (top * (i + 1)) / parts];
		// Cast in pieces that never came out in quite the same grey.
		f.of('plaster', i % 2 ? 0xc6c5bf : 0xcfcec8, 0.85);
		for (let k = 0; k < sides; k++) {
			const [a, b, c, d] = [on(k + 1, y0), on(k, y0), on(k, y1), on(k + 1, y1)];
			f.quad(a[0], b[0], c[0], d[0], undefined, [a[1], b[1], c[1], d[1]]);
		}
	}
	head(f, m, bare);
	if (bare) return;
	f.of('zinc', 0x8a9093, 0.6);
	for (let i = 1; i < parts; i++) {
		const y = (top * i) / parts;
		f.rod(
			Array.from({ length: 13 }, (_, k): V3 => {
				const t = (k / 12) * Math.PI * 2;
				return [m.x + Math.cos(t) * round(y), y, m.z + Math.sin(t) * round(y)];
			}),
			0.05,
			5
		);
	}
	const last = MAST.platforms[MAST.platforms.length - 1]!;
	platform(f, m, last, round(last) + 0.75);
	ladder(f, m, round);
	f.of('wall', 0x9b978d, 0.92);
	f.box([m.x - 1.5, -0.3, m.z - 1.5], [m.x + 1.5, 0.22, m.z + 1.5], 'b');
}

function platform(f: Form, m: Mast, y: number, h: number): void {
	f.of('zinc', 0x848a8d, 0.6);
	f.box([m.x - h, y, m.z - h], [m.x + h, y + 0.05, m.z + h]);
	f.of('steel', PAINT, 0.55, 0.8);
	const p = (i: number, k: number): V3 => [
		m.x + (i === 0 || i === 3 ? -h : h),
		y + k,
		m.z + (i < 2 ? -h : h)
	];
	for (let i = 0; i < 4; i++) {
		f.rod([p(i, 0), p(i, 1.1)], 0.025, 4);
		for (const k of [0.55, 1.1]) f.rod([p(i, k), p((i + 1) % 4, k)], 0.02, 4);
	}
}

function ladder(f: Form, m: Mast, half: (y: number) => number): void {
	f.of('steel', PAINT, 0.55, 0.8);
	const z = (y: number) => m.z + half(y) + 0.08;
	const x = m.x;
	const top = MAST.high - MAST.head.high;
	for (const s of [-0.22, 0.22])
		f.rod(
			[
				[x + s, 0.3, z(0.3)],
				[x + s, top, z(top)]
			],
			0.02,
			4
		);
	for (let y = 0.6; y < top; y += 0.6)
		f.rod(
			[
				[x - 0.22, y, z(y)],
				[x + 0.22, y, z(y)]
			],
			0.012,
			3
		);
	for (let y = 3; y < top; y += 1.8) {
		const c = z(y);
		f.rod(
			[
				[x - 0.3, y, c],
				[x - 0.26, y, c + 0.5],
				[x, y, c + 0.68],
				[x + 0.26, y, c + 0.5],
				[x + 0.3, y, c]
			],
			0.012,
			3
		);
	}
}

/** Where the lamps hang: middle, the way they look and the frame's own two axes. */
export function headOf({ x, z, aim }: Mast): { at: V3; look: V3; side: V3; up: V3 } {
	const { head, high } = MAST;
	const flat = Math.hypot(aim[0] - x, aim[1] - z);
	const [dx, dz] = [(aim[0] - x) / flat, (aim[1] - z) / flat];
	const [c, s] = [Math.cos(head.tilt * 0.6), Math.sin(head.tilt * 0.6)];
	return {
		at: [x + dx * 0.9, high - head.high / 2 + 0.6, z + dz * 0.9],
		look: [dx * c, -s, dz * c],
		side: [dz, 0, -dx],
		up: [dx * s, c, dz * s]
	};
}

function head(f: Form, m: Mast, bare: boolean): void {
	const { wide, high, rows, columns, lamps, size } = MAST.head;
	const { at, look, side, up } = headOf(m);
	const p = (a: number, b: number, c: number): V3 => [
		at[0] + side[0] * a + up[0] * b + look[0] * c,
		at[1] + side[1] * a + up[1] * b + look[1] * c,
		at[2] + side[2] * a + up[2] * b + look[2] * c
	];
	f.of('steel', 0x8a9296, 0.55, 0.8);
	for (let i = 0; i <= rows; i++) {
		const b = -high / 2 + (high * i) / rows;
		f.bar(p(-wide / 2, b, -0.1), p(wide / 2, b, -0.1), up, 0.09, 0.06, false);
	}
	for (const a of [-wide / 2, -wide / 6, wide / 6, wide / 2])
		f.bar(p(a, -high / 2, -0.14), p(a, high / 2, -0.14), side, 0.1, 0.08, false);
	for (const a of [-0.45, 0.45]) f.bar(p(a, -1.4, -0.2), p(a, -0.8, -1.3), up, 0.1, 0.1, false);
	let n = 0;
	const r = size / 2;
	for (let i = 0; i < rows; i++)
		for (let k = 0; k < columns; k++) {
			if (n++ >= lamps) break;
			const a = (k + 0.5 - columns / 2) * (wide / columns);
			const b = high / 2 - (i + 0.5) * (high / rows);
			const sides = bare ? 4 : 8;
			const ring = (c: number, q: number) =>
				Array.from({ length: sides }, (_, j) => {
					const t = ((j + 0.5) / sides) * Math.PI * 2;
					return p(a + Math.cos(t) * q, b + Math.sin(t) * q, c);
				});
			const [front, back] = [ring(0.2, r), ring(-0.12, r * 0.45)];
			f.of('paint', 0x5d6366, 0.45);
			for (let j = 0; j < sides; j++) {
				const e = (j + 1) % sides;
				f.quad(back[j]!, back[e]!, front[e]!, front[j]!);
			}
			f.of('lamp', 0xf4f7ff, 0.2, 1);
			for (let j = 1; j + 2 < sides; j += 2)
				f.quad(front[0]!, front[j]!, front[j + 1]!, front[j + 2]!);
		}
}

export const masts = (f: Form, bare: boolean): void => {
	for (const m of MASTS) mast(f, m, bare);
};
