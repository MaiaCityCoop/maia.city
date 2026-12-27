// The Ruffinihaus as the skyline shows it: every window still white-framed with its two wings, the
// painted strips as flat fields of their colour, the fresco in five pieces. Everything here is laid
// on the wall, because a hole would cost more than all of that.
import type { Clay, V2, V3 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { dim, type Skin, skin } from '../kit/skins';
import { patchwork } from './kit-fronts';
import { pane } from './kit-panes';
import { TONES, WHITE } from './ruffini-stucco';

const WARES = skin('plain', 0x8d8272);

const field = (
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	s: Skin,
	z: number
): void =>
	patchwork(
		c,
		[
			[x0, y0],
			[x1, y0],
			[x1, y1],
			[x0, y1]
		],
		s,
		z
	);

/** A window: its white frame with the gable over it, and the glass of its two wings. */
export function casement(c: Clay, o: Opening, frame: Skin, crown: number): void {
	const [half, side] = [o.w / 2, 0.15];
	field(c, [o.x - half - side, o.y - 0.14, o.x + half + side, o.y + o.h + crown], frame, 0.09);
	const wing = half - 0.13;
	for (const s of [-1, 1]) {
		const x = o.x + s * (half - 0.06 - wing / 2);
		const [a, b] = [o.y + 0.08, o.y + o.h - 0.08];
		const ring: V2[] = [
			[x - wing / 2, a],
			[x + wing / 2, a],
			[x + wing / 2, b],
			[x - wing / 2, b]
		];
		pane(c, o, ring, 0.17);
	}
}

/** The painted strips of the cream house: a field under each window, a stem of leaves between. */
export function painted(
	c: Clay,
	xs: readonly number[],
	holes: readonly (Opening & { k: number })[],
	w: number
): void {
	holes.forEach((o, i) => {
		if (o.k) field(c, [o.x - 0.8, o.y - 1, o.x + 0.8, o.y - 0.2], TONES[(i + o.k) % 4]!, 0.09);
	});
	for (let k = 1; k < xs.length; k++) {
		const x = (k * w) / xs.length;
		field(c, [x - 0.17, 5.9, x + 0.17, 16.6], dim(TONES[k % 3]!, 1.12), 0.09);
	}
}

/** The gate tower in its frame. */
export function fresco(c: Clay, x: number, y: number, w: number, h: number): void {
	const at = (u0: number, v0: number, u1: number, v1: number, s: Skin, z: number) =>
		field(c, [x + u0 * w, y + v0 * h, x + u1 * w, y + v1 * h], s, z);
	const [air, land, warm, tile] = [0xb3bab6, 0xa79c84, 0xd5c6a4, 0x9c7b6b].map((hex) =>
		skin('plaster', hex)
	) as [Skin, Skin, Skin, Skin];
	field(c, [x - w / 2 - 0.14, y - 0.14, x + w / 2 + 0.14, y + h + 0.14], WHITE, 0.07);
	at(-0.5, 0.3, 0.5, 1, air, 0.13);
	at(-0.5, 0, 0.5, 0.3, land, 0.13);
	at(-0.16, 0.1, 0.16, 0.7, warm, 0.19);
	const roof: V3[] = [
		[x - 0.19 * w, y + 0.7 * h, 0.19],
		[x + 0.19 * w, y + 0.7 * h, 0.19],
		[x, y + 0.9 * h, 0.19]
	];
	c.flat(roof, tile);
}

/** A shop: the dark round arch, and below in it what stands in the window. */
export function shop(c: Clay, o: Opening, door: boolean): void {
	const r = o.w / 2;
	const arc = Array.from({ length: 7 }, (_, i): V2 => {
		const a = (i / 6) * Math.PI;
		return [o.x + Math.cos(a) * r, o.y + o.h - r + Math.sin(a) * r];
	});
	pane(c, o, [[o.x - r, o.y], [o.x + r, o.y], ...arc], 0.1);
	if (!door) field(c, [o.x - r + 0.1, o.y + 0.3, o.x + r - 0.1, o.y + o.h - r - 0.1], WARES, 0.17);
}
