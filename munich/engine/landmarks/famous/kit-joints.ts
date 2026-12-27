// Smooth walls of cut stone, and clear glass for tall windows.
// The walls: even blocks with hair-thin joints, for houses that are kept clean.
// The painted ashlar shows soot in every second stone; these walls were scrubbed not long ago.
import type { Clay, V2, V3 } from '../kit/clay';
import { lamplit, type Opening, outline } from '../kit/openings';
import { dim, PANES, type Skin, skin } from '../kit/skins';

const FINE = 0.022;
const PROUD = 0.012;

/** The joints on a wall from x0, y0 to x1, y1, round its openings; each course half a stone along. */
export function joints(
	c: Clay,
	[x0, y0, x1, y1]: readonly [number, number, number, number],
	holes: readonly Opening[],
	stone: Skin,
	{ course = 0.62, long = 1.45 } = {}
): void {
	if (!c.detail) return;
	const line = dim(stone, 0.6);
	const bar = (a: number, b: number, p: number, q: number) =>
		c.flat(
			[
				[a, p, PROUD],
				[b, p, PROUD],
				[b, q, PROUD],
				[a, q, PROUD]
			],
			line
		);
	const rows = Math.max(Math.round((y1 - y0) / course), 1);
	const high = (y1 - y0) / rows;
	for (let i = 0; i < rows; i++) {
		const [low, top] = [y0 + i * high, y0 + (i + 1) * high];
		if (i) level(x0, x1, holes, low, (a, b) => bar(a, b, low - FINE / 2, low + FINE / 2));
		for (let x = x0 + long * (i % 2 ? 1 : 0.5); x < x1 - 0.1; x += long)
			if (!holes.some((o) => Math.abs(o.x - x) < o.w / 2 && o.y < top && o.y + o.h > low))
				bar(x - FINE / 2, x + FINE / 2, low, top);
	}
}

/** The pieces of a level line that openings leave. */
function level(
	x0: number,
	x1: number,
	holes: readonly Opening[],
	y: number,
	piece: (a: number, b: number) => void
): void {
	let from = x0;
	const across = holes.filter((o) => o.y < y && o.y + o.h > y).sort((a, b) => a.x - b.x);
	for (const o of across) {
		if (o.x - o.w / 2 > from) piece(from, o.x - o.w / 2);
		from = Math.max(from, o.x + o.w / 2);
	}
	if (x1 > from) piece(from, x1);
}

const CLOTH = skin('plain', 0x74787a);

/** A pale blind let down behind some of the panes, as museums do against the sun: never two alike. */
function blind(c: Clay, o: Opening, ring: readonly V2[], z: number): void {
	const [a, y0, b] = c.place([o.x, o.y, 0]);
	const chance = Math.abs(Math.sin(a * 91.7 + b * 47.3 + y0 * 13.1) * 43758.5) % 1;
	if (chance > 0.45) return;
	const y = o.y + o.h * (0.62 - chance);
	const cloth: V2[] = [[o.x - o.w / 2, y], [o.x + o.w / 2, y], ...ring.slice(2)];
	c.flat(
		cloth.map(([u, v]): V3 => [u, v, z]),
		CLOTH
	);
}

/** A clear pane just before the painted glass of each window `deep` metres in. The picture of a
 * window has bars of its own, and behind moulded bars those look like a prison. */
export function clearPanes(
	c: Clay,
	holes: readonly Opening[],
	deep: number,
	blinds = false,
	far = false
): void {
	if (!c.detail && !far) return;
	// The skyline has them laid onto its walls.
	const z = c.detail ? 0.03 - deep : 0.05;
	for (const o of holes) {
		const ring = outline(o, c.detail);
		// The one piece of the picture without bars, with a hint of curtain at its side.
		const uv = ring.map(
			([x, y]): V2 => [0.305 + ((x - o.x) / o.w) * 0.27, 0.4 + ((y - o.y) / o.h) * 0.25]
		);
		const pane = ring.map(([x, y]): V3 => [x, y, z]);
		c.flat(pane, lamplit(c, PANES, o), { uv });
		if (blinds) blind(c, o, ring, z + (c.detail ? 0.015 : 0.03));
	}
}
