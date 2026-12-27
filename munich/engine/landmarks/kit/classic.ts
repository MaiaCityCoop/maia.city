// The parts of baroque and classical fronts: pilasters, pediments, scrolls, urns, iron railings.
import type { Clay, V2, V3 } from './clay';
import { type Opening, shaped } from './openings';
import { box, cornice, lathe, lidded, moulding } from './shapes';
import type { Skin } from './skins';

/** A flat pier on a wall with its base and capital, standing `proud` of it. */
export function pilaster(
	c: Clay,
	x: number,
	y: number,
	w: number,
	h: number,
	proud: number,
	skin: Skin
): void {
	box(c, [x, y, proud / 2], [w, h, proud], skin, 'n down');
	if (!c.detail) return;
	const e = proud + 0.12;
	box(c, [x, y, e / 2], [w * 1.2, w * 0.45, e], skin, 'n down');
	box(c, [x, y + h - w * 0.75, e / 2], [w * 1.16, w * 0.16, e], skin, 'n');
	box(c, [x, y + h - w * 0.42, e / 2 + 0.04], [w * 1.28, w * 0.42, e + 0.08], skin, 'n');
}

/** Architrave, frieze and cornice along a wall of the frame, from x0 to x1. */
export function entablature(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	out: number,
	skin: Skin,
	proud = 0
): void {
	const run: V2[] = [
		[x0, -0.05],
		[x0, proud],
		[x1, proud],
		[x1, -0.05]
	];
	moulding(
		c,
		run,
		y,
		[
			[0.06, 0],
			[0.06, h * 0.28],
			[0.14, h * 0.3],
			[0.02, h * 0.34],
			[0.02, h * 0.58]
		],
		skin,
		false
	);
	const back = Math.min(proud, (x1 - x0) / 2);
	moulding(c, run, y + h * 0.58, lidded(cornice(out, h * 0.42), back), skin, false);
	if (!c.detail) return;
	const n = Math.round((x1 - x0) / (h * 0.42));
	for (let i = 0; i < n; i++) {
		const x = x0 + ((i + 0.5) * (x1 - x0)) / n;
		box(c, [x, y + h * 0.62, proud + out * 0.3], [h * 0.14, h * 0.13, out * 0.7], skin, 'up n');
	}
}

/** A triangular gable with its raking cornices, its foot at y; the ridge runs back `deep` metres. */
export function pediment(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	rise: number,
	skin: Skin,
	{ out = 0.6, field = skin, deep = 0, roof = skin } = {}
): void {
	const mid = (x0 + x1) / 2;
	shaped(
		c,
		[
			[x0, y],
			[x1, y],
			[mid, y + rise]
		],
		[],
		field
	);
	const t = Math.min(rise * 0.2, 0.9);
	const slope = Math.hypot(mid - x0, rise);
	for (const s of [-1, 1]) {
		const x = s < 0 ? x0 : x1;
		const turn = Math.atan2(rise, mid - x0);
		const [ux, uy] = [-s * Math.cos(turn), Math.sin(turn)];
		const [px, py] = [s * Math.sin(turn), Math.cos(turn)];
		const at = (a: number, b: number, z: number): V3 => [
			x + ux * a + px * b,
			y + uy * a + py * b,
			z
		];
		const face = (...p: V3[]) => c.flat(s < 0 ? p : p.reverse(), skin);
		const [a, b] = [-out, slope + t * Math.tan(turn) * 0.5];
		face(at(a, -t * 0.3, out), at(b, -t * 0.3, out), at(b, t, out), at(a, t, out));
		face(at(a, -t * 0.3, 0), at(b, -t * 0.3, 0), at(b, -t * 0.3, out), at(a, -t * 0.3, out));
		face(at(a, t, out), at(b, t, out), at(b, t, -0.1), at(a, t, -0.1));
		if (deep) {
			const top: V3[] = [at(a, t, 0), at(b, t, 0), at(b, t, -deep), at(a, t, -deep)];
			c.flat(s < 0 ? top : top.reverse(), roof);
		}
	}
	// Whoever stands behind the gable sees its back wall, up to the roof.
	if (deep) {
		const [foot, tip] = [y + t * Math.cos(Math.atan2(rise, mid - x0)), y + rise + t];
		c.flat(
			[
				[x1, foot, -deep],
				[x0, foot, -deep],
				[mid, tip, -deep]
			],
			field
		);
	}
	box(c, [mid, y - t * 0.7, out / 2], [x1 - x0 + 2 * out, t * 0.7, out], skin, 'n');
}

/** A drum lying on its side, its axis along z: the eye of a scroll, a wheel, a barrel. */
export function wheel(c: Clay, [x, y, z]: V3, r: number, deep: number, skin: Skin, sides = 16) {
	const n = c.detail ? sides : 8;
	const at = (i: number, q: number, d: number): V3 => {
		const a = (i / n) * Math.PI * 2;
		return [x + Math.cos(a) * r * q, y + Math.sin(a) * r * q, z + d];
	};
	const ring = Array.from({ length: n }, (_, i) => i);
	c.flat(
		ring.map((i) => at(i, 1, deep / 2)),
		skin
	);
	c.flat(
		ring.map((i) => at(n - i, 1, -deep / 2)),
		skin
	);
	for (const i of ring)
		c.flat(
			[at(i + 1, 1, deep / 2), at(i, 1, deep / 2), at(i, 1, -deep / 2), at(i + 1, 1, -deep / 2)],
			skin
		);
	if (!c.detail) return;
	for (const s of [1, -1])
		for (const i of ring) {
			const d = (s * deep) / 2;
			const e = d + s * 0.12;
			const p = [at(i, 0.62, d), at(i + 1, 0.62, d), at(i + 1, 0.42, e), at(i, 0.42, e)];
			c.flat(s > 0 ? p.reverse() : p, skin, { shade: [0.7, 0.7, 1, 1] });
		}
}

/**
 * A scroll that leans against something taller: a big curl at its foot, a slope swept up to `h`,
 * and a small curl on top. It fills x 0..w, highest at x 0, and is `deep` metres thick.
 */
export function volute(c: Clay, w: number, h: number, deep: number, skin: Skin): void {
	const r = Math.min(w, h) * 0.3;
	const n = c.detail ? 9 : 4;
	const curve = Array.from({ length: n + 1 }, (_, i): V2 => {
		const t = i / n;
		return [w * (1 - t) ** 1.9 * 0.86 + w * 0.04, r * 1.2 + (h - r * 1.2) * t ** 1.05];
	});
	const edge: V2[] = [[0, 0], [w - r, 0], ...curve, [0, h]];
	for (const s of [1, -1]) {
		const face = edge.map(([x, y]): V2 => [x, y]);
		c.at(0, 0, (s * deep) / 2, s > 0 ? 0 : Math.PI, () =>
			shaped(c, s > 0 ? face : face.map(([x, y]): V2 => [-x, y]).reverse(), [], skin)
		);
	}
	for (let i = 0; i < n; i++) {
		const [a, b] = [curve[i]!, curve[i + 1]!];
		const d = deep / 2 + 0.08;
		c.flat(
			[
				[a[0], a[1], d],
				[a[0], a[1], -d],
				[b[0], b[1], -d],
				[b[0], b[1], d]
			],
			skin
		);
	}
	wheel(c, [w - r, r, 0], r, deep * 1.25, skin);
	wheel(c, [w * 0.1, h - r * 0.35, 0], r * 0.5, deep * 1.15, skin, 12);
}

export function urn(c: Clay, [x, y, z]: V3, h: number, skin: Skin): void {
	const p: V2[] = [
		[0.2, 0],
		[0.2, 0.1],
		[0.08, 0.16],
		[0.26, 0.42],
		[0.28, 0.6],
		[0.16, 0.72],
		[0.2, 0.76],
		[0.06, 0.9],
		[0, 1]
	];
	c.at(x, y, z, 0, () =>
		lathe(
			c,
			p.map(([r, t]): V2 => [r * h, t * h]),
			skin,
			{ sides: c.detail ? 10 : 4 }
		)
	);
}

/** An iron railing along x: two rails and thin uprights. */
export function railing(c: Clay, length: number, y: number, h: number, skin: Skin): void {
	for (const t of [0.12, 1])
		box(c, [length / 2, y + h * t - 0.03, 0], [length, 0.06, 0.05], skin, 'none');
	if (!c.detail) return;
	const n = Math.round(length / 0.28);
	for (let i = 0; i <= n; i++) box(c, [(i * length) / n, y, 0], [0.03, h, 0.03], skin, 'up down');
}

/** `n` equal openings spread over a wall of `length` metres, starting at `from`. */
export function row(n: number, length: number, o: Omit<Opening, 'x'>, from = 0): Opening[] {
	return Array.from({ length: n }, (_, i) => ({ ...o, x: from + ((i + 0.5) * length) / n }));
}
