// What hangs behind the windows of a grand house: nets, blinds let down by hand to all heights, a
// pair of curtains; and slim casements of pale wood, cheap enough for a palace full of them.
import type { Clay, V2 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { dim, type Skin, skin } from '../kit/skins';
import { chance, glowing, lampOf, pane } from './kit-panes';

const NETS = [0x928d83, 0x827e76, 0xa09a8e].map((hex) => skin('plain', hex));
const BLINDS = [0xcdc6b8, 0xbdb5a4].map((hex) => skin('plain', hex));
const ROOM = skin('plain', 0x17191b);

type Quad = readonly [x0: number, y0: number, x1: number, y1: number];
const lay = (c: Clay, [x0, y0, x1, y1]: Quad, z: number, tone: Skin, shade?: number[]) =>
	c.flat(
		[
			[x0, y0, z],
			[x1, y0, z],
			[x1, y1, z],
			[x0, y1, z]
		],
		tone,
		{ shade }
	);

/** Cloth close behind the glass at `z` in `share` of the windows, never two alike. */
export function cloth(c: Clay, o: Opening, z: number, share = 0.8): void {
	const k = chance(c, o.x, o.y, 3) / share;
	if (k > 1) return;
	const [a, b, y0, y1] = [o.x - o.w / 2, o.x + o.w / 2, o.y, o.y + o.h];
	const by = chance(c, o.x, o.y, 4);
	const pale = BLINDS[by > 0.4 ? 0 : 1]!;
	glowing(c, lampOf(c, o) * 0.8, () => {
		if (k < 0.45) lay(c, [a, y0, b, y1], z, NETS[Math.floor(k * 6.6)]!, [1, 1, 0.72, 0.72]);
		else if (k < 0.82) lay(c, [a, y0 + o.h * (0.2 + 0.6 * by), b, y1], z, pale, [1, 1, 0.72, 0.72]);
		else
			for (const [p, q] of [
				[a, a + o.w * (0.14 + 0.14 * by)],
				[b - o.w * (0.26 - 0.1 * by), b]
			] as const)
				lay(c, [p, y0, q, y1], z, pale, [0.95, 0.8, 0.7, 0.7]);
	});
}

/** A casement of two wings under a crossbar, with cloth behind some and here and there one wing
 * open. All its wood lies in one plane, a hand's breadth before the glass. */
export function casement(c: Clay, o: Opening, ring: readonly V2[], z: number, wood: Skin): void {
	pane(c, o, ring, z);
	const [a, b, y0, y1] = [o.x - o.w / 2, o.x + o.w / 2, o.y, o.y + o.h];
	const cross = y0 + o.h * (o.head === 'round' ? 0.62 : 0.7);
	const dice = chance(c, o.x, o.y, 8);
	if (dice > 0.05) cloth(c, o, z + 0.012, 0.56);
	else {
		// The open wing stands in the room, seen from its edge.
		const [p, q] = dice > 0.025 ? [a, o.x] : [o.x, b];
		lay(c, [p, y0, q, cross], z + 0.02, ROOM);
		lay(
			c,
			p === a ? [p + 0.05, y0, p + 0.17, cross] : [q - 0.17, y0, q - 0.05, cross],
			z + 0.03,
			wood
		);
	}
	const d = z + 0.06;
	const [side, thin] = [0.06, 0.03];
	const strips: Quad[] = [
		[a, y0, a + side, y1],
		[b - side, y0, b, y1],
		[o.x - side / 1.6, y0, o.x + side / 1.6, y1],
		[a, cross, b, cross + side * 1.3]
	];
	if (o.h > 2.5) strips.push([a, (y0 + cross) / 2, b, (y0 + cross) / 2 + thin]);
	for (const s of strips) lay(c, s, d, wood);
}

/** Rain and soot under a sill or a cornice: the wall's own stone, darkest at its top and clean again
 * below, in three steps too small to see as such. */
export function stain(c: Clay, [x0, x1]: V2, [y0, y1]: V2, stone: Skin, dark = 0.7, n = 3): void {
	if (!c.detail) return;
	const cuts = n > 1 ? [0, 0.4, 0.72, 1] : [0, 1];
	for (let i = 0; i < n; i++) {
		const y = (t: number) => y0 + (y1 - y0) * t;
		const tone = dim(stone, 1 - ((1 - dark) * (i + 1)) / n);
		lay(c, [x0, y(cuts[i]!), x1, y(cuts[i + 1]!)], 0.015, tone);
	}
}
