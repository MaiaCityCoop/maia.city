// The architecture that is only painted on the west front of the Residenz: grey pilasters with
// blocks, niches with shells between the windows, frames and gables over them. Every shade is laid
// on as a painter does it, with the light falling from the upper left.
import type { Clay, V2 } from '../kit/clay';
import { dim, skin, type Skin } from '../kit/skins';
import { framed, patchwork, wash } from './kit-fronts';

export const PLASTER = skin('plaster', 0xdbd4c3);
export const GREY = skin('plaster', 0xa9a699);
const DARK = skin('plaster', 0x7d7b72);
const LIGHT = skin('plaster', 0xe6e2d6);

/** A painted gable over a window: a triangle or a flat arch in a frame. */
function crown(c: Clay, x: number, y: number, w: number, round: boolean): void {
	const h = w * 0.26;
	const n = round ? 6 : 2;
	const edge = Array.from({ length: n + 1 }, (_, i): V2 => {
		const t = i / n;
		return [
			x + w * (0.5 - t),
			y + (round ? Math.sin(t * Math.PI) * h : h * (1 - Math.abs(1 - 2 * t)))
		];
	});
	patchwork(c, [[x - w / 2, y - 0.16], [x + w / 2, y - 0.16], ...edge], GREY);
	const inner = edge.map(([u, v]): V2 => [x + (u - x) * 0.76, y + (v - y) * 0.68]);
	patchwork(c, inner, DARK, 0.045);
}

type Box = readonly [number, number, number, number];
const around = (x: number, y: number, w: number, h: number): Box => [
	x - w / 2,
	y,
	x + w / 2,
	y + h
];

/** What is painted around the windows of one axis: four, two over a portal, one over the shrine. */
export function bay(c: Clay, x: number, rows: number): void {
	if (!c.detail) return;
	if (rows > 2) {
		framed(c, around(x, 1.9, 1.6, 2.7), 0.26, GREY);
		framed(c, around(x, 6.1, 1.5, 1.25), 0.2, GREY);
		wash(c, [x - 1.15, 1.2, x + 1.15, 1.45], DARK);
	}
	framed(c, around(x, 14.3, 1.5, 1.3), 0.2, GREY);
	if (rows < 2) return;
	framed(c, around(x, 9.5, 1.6, 3.1), 0.26, GREY);
	crown(c, x, 13.05, 2.5, Math.round(x / 4.35) % 2 === 0);
}

/** A strip of light, body and shade: a pier that is not there. */
function strip(c: Clay, x: number, w: number, y0: number, y1: number, s: Skin): void {
	const [a, b] = [x - w / 2, x + w / 2];
	wash(c, [a, y0, a + w * 0.16, y1], dim(s, 1.16));
	wash(c, [a + w * 0.16, y0, b - w * 0.2, y1], s);
	wash(c, [b - w * 0.2, y0, b, y1], dim(s, 0.68));
}

/** The painted pier between two axes: rough blocks below, a niche above. */
export function pier(c: Clay, x: number, hidden = false): void {
	if (!c.detail) {
		wash(c, [x - 0.6, 0, x + 0.6, 17], GREY, { off: 0.05 });
		return;
	}
	// The marble of a portal stands before the lower half.
	for (let k = 0; k < 8 && !hidden; k++)
		strip(c, x, k % 2 ? 1 : 1.24, 0.95 + k * 0.92, 1.8 + k * 0.92, GREY);
	if (!hidden) strip(c, x, 1.4, -1.5, 0.85, DARK);
	strip(c, x, 1, 9.2, 15.7, GREY);
	strip(c, x, 1.3, 15.7, 16.1, LIGHT);
	strip(c, x, 1.3, 8.65, 9.2, LIGHT);
	const [y, h, w] = [10.3, 3.6, 0.62];
	const arch = Array.from({ length: 7 }, (_, i): V2 => {
		const a = (i / 6) * Math.PI;
		return [x + (Math.cos(a) * w) / 2, y + h - w / 2 + (Math.sin(a) * w) / 2];
	});
	patchwork(c, [[x - w / 2, y], [x + w / 2, y], ...arch], DARK, 0.045);
}

/** The painted frieze under the eaves, console by console, and the shaded foot of the wall. */
export function frieze(c: Clay, w: number, gate: V2): void {
	wash(c, [0, -1.5, gate[0], 0.7], DARK, { off: 0.03 });
	wash(c, [gate[1], -1.5, w, 0.7], DARK, { off: 0.03 });
	if (!c.detail) return;
	wash(c, [0, 16.1, w, 16.9], GREY, { off: 0.045 });
	const n = Math.round(w / 1.09);
	for (let i = 0; i < n; i++) {
		const x = ((i + 0.5) * w) / n;
		wash(c, [x - 0.16, 16.2, x + 0.1, 16.9], LIGHT, { off: 0.055 });
		wash(c, [x + 0.1, 16.2, x + 0.22, 16.9], DARK, { off: 0.055 });
	}
}
