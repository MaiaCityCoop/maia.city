// The Braunauer Eisenbahnbrücke, which has carried two tracks over the Isar since 1871, and its small
// sister over the canal beside it. Girders of riveted iron as high as a room stand at both edges,
// two chords with crosses between them; piers and banks are of brick-brown stone. The height of the
// girders is by eye.
import type { Clay, V3 } from '../../landmarks/kit/clay';
import { box } from '../../landmarks/kit/shapes';
import { dim, type Skin, skin } from '../../landmarks/kit/skins';
import { soaked } from '../../riverside/bridges/rail';
import { bothSides, cutwater } from '../../riverside/bridges/span';
import { type Bridge, bodyOf, type Pier, type Site } from '../../riverside/bridges/types';
import type { Section } from '../../riverside/tops';

const IRON = skin('plain', 0x4f5a55);
const RUST = skin('plain', 0x5d4a3c);
const STONE = skin('ashlar', 0x8d8270);
const CUT = skin('plain', 0x978c79);
const STEEL = skin('plain', 0x8a8580);
const SLEEPER = skin('plain', 0x6f675c);

/** Metres from the middle to each track's middle, and from there to a rail. */
const [TRACK, RAIL] = [2.62, 0.755];
const BED: Section = {
	left: -5,
	strips: [
		{ to: -4.7, kind: 'gutter' },
		{ to: 4.7, kind: 'path' },
		{ to: 5, kind: 'gutter' }
	]
};

/** A flat bar from a to b in the plane of the girder, seen from both sides; one that `lies` on the
 * ground has nothing below. */
function bar(c: Clay, a: V3, b: V3, w: number, deep: number, s: Skin, lies = false): void {
	const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
	const [nx, ny] = [(-(b[1] - a[1]) / l) * (w / 2), ((b[0] - a[0]) / l) * (w / 2)];
	for (const side of [1, -1]) {
		const z = a[2] + (side * deep) / 2;
		const four: V3[] = [
			[a[0] - nx, a[1] - ny, z],
			[b[0] - nx, b[1] - ny, z],
			[b[0] + nx, b[1] + ny, z],
			[a[0] + nx, a[1] + ny, z]
		];
		c.flat(side > 0 ? four : four.reverse(), s);
	}
	if (!c.detail) return;
	for (const side of lies ? [1] : [1, -1]) {
		const [ox, oy] = [nx * side, ny * side];
		const four: V3[] = [
			[a[0] + ox, a[1] + oy, a[2] + deep / 2],
			[b[0] + ox, b[1] + oy, b[2] + deep / 2],
			[b[0] + ox, b[1] + oy, b[2] - deep / 2],
			[a[0] + ox, a[1] + oy, a[2] - deep / 2]
		];
		c.flat(side > 0 ? four : four.reverse(), s);
	}
}

/** One girder from bank to pier: chords, posts and crossed bars, all riveted together. */
function girder(c: Clay, site: Site, [from, to]: readonly [number, number], high: number): void {
	const n = Math.max(Math.round((to - from) / 2.9), 2);
	bothSides(c, site, (along, side) => {
		const at = (i: number) => from + ((to - from) * i) / n;
		const y = (s: number) => site.laid.level(s, (side * site.wide) / 2) - 0.35;
		const z = -0.12;
		for (let i = 0; i <= n; i++) {
			const [s, x] = [at(i), along(at(i))];
			box(c, [x, y(s), z], [0.2, high, 0.26], IRON, 'down up');
			if (i === n) break;
			const [t, u] = [at(i + 1), along(at(i + 1))];
			bar(c, [x, y(s) + 0.16, z], [u, y(t) + 0.16, z], 0.36, 0.42, RUST);
			bar(c, [x, y(s) + high, z], [u, y(t) + high, z], 0.3, 0.46, IRON);
			bar(c, [x, y(s) + 0.3, z + 0.06], [u, y(t) + high - 0.1, z + 0.06], 0.15, 0.03, IRON);
			bar(c, [x, y(s) + high - 0.1, z - 0.06], [u, y(t) + 0.3, z - 0.06], 0.15, 0.03, IRON);
			if (!c.detail) continue;
			// Plates where the bars meet, with the rust that runs from every rivet.
			for (const v of [0.34, high - 0.16])
				box(c, [x, y(s) + v - 0.2, z], [0.5, 0.4, 0.32], v < 1 ? RUST : IRON, 'none');
		}
	});
}

/** The floor of iron under the tracks, and what one sees of it from the gravel. */
function floor(c: Clay, site: Site, [from, to]: readonly [number, number]): void {
	const n = Math.max(Math.round((to - from) / 1.45), 2);
	const mid = (from + to) / 2;
	const low = Math.min(site.laid.level(from, 0), site.laid.level(to, 0), site.laid.level(mid, 0));
	box(c, [mid, low - 0.42, 0], [to - from, 0.18, site.wide - 0.4], dim(IRON, 0.55), 'up e w');
	if (!c.detail) return;
	for (let i = 0; i <= n; i++) {
		const s = from + ((to - from) * i) / n;
		box(c, [s, low - 0.78, 0], [0.22, 0.36, site.wide - 0.3], dim(IRON, 0.5), 'up');
	}
}

/** Two tracks on their sleepers, bedded in the ballast. */
function tracks(c: Clay, site: Site): void {
	const y = (s: number, z: number) => site.laid.level(s, z);
	const n = Math.max(Math.round(site.long / (c.detail ? 5 : 20)), 1);
	for (const track of [-TRACK, TRACK]) {
		for (const z of [track - RAIL, track + RAIL])
			for (let i = 0; i < n; i++) {
				const [a, b] = [(site.long * i) / n, (site.long * (i + 1)) / n];
				bar(c, [a, y(a, z) + 0.1, z], [b, y(b, z) + 0.1, z], 0.15, 0.07, STEEL, true);
			}
		if (!c.detail) continue;
		for (let s = 0.4; s < site.long; s += 0.65)
			box(c, [s, y(s, track) - 0.05, track], [0.25, 0.09, 2.6], SLEEPER, 'down');
	}
}

function carried(c: Clay, site: Site, piers: readonly Pier[], high: number): void {
	const spans = [0.9, ...piers.flatMap((p) => [p.from, p.to]), site.long - 0.9];
	// What is of stone: the blocks at the banks and under them the river's bed.
	for (const [s, w] of [
		[0.45, 0.9],
		[site.long - 0.45, 0.9]
	] as const) {
		const top = site.laid.level(s, 0) - 0.3;
		box(c, [s, site.water - 4, 0], [w, top - site.water + 4, site.wide + 1.6], STONE, 'down');
	}
	tracks(c, site);
	for (let i = 0; i < spans.length; i += 2) {
		const reach = [spans[i]!, spans[i + 1]!] as const;
		girder(c, site, [reach[0] - 0.4, reach[1] + 0.4], high);
		floor(c, site, reach);
	}
}

const PIER: Pier = { from: 33.6, to: 36.2 };
export const braunau: Bridge = {
	name: 'Braunauer Eisenbahnbrücke',
	over: 2.3,
	section: BED,
	lamps: { at: [], off: 5, kind: 'mast' },
	piers: [PIER],
	build(c, site) {
		carried(c, site, [PIER], 3.3);
		const mid = (PIER.from + PIER.to) / 2;
		const top = site.laid.level(mid, 0) - 0.85;
		const body = bodyOf(site, { arches: [], stone: STONE });
		box(
			c,
			[mid, body.foot, 0],
			[PIER.to - PIER.from, top - body.foot, site.wide],
			STONE,
			'down n s'
		);
		cutwater(c, body, [PIER.from, PIER.to], { top: top - 0.2, reach: 1.7 }, soaked(STONE));
		box(c, [mid, top, 0], [PIER.to - PIER.from + 0.3, 0.3, site.wide + 1.2], CUT, 'none');
	}
};

export const braunauCanal: Bridge = {
	name: 'Braunauer Brücke am Stadtbach',
	over: 2,
	section: BED,
	lamps: { at: [], off: 5, kind: 'mast' },
	piers: [],
	build: (c, site) => carried(c, site, [], 2.2)
};
