// St. Peter, the Alter Peter: the oldest parish church, whose 91 m tower is the one people climb.
// The gallery is at 56 m, and there are eight clocks, two to a side.
import type { Clay, V2, V3 } from '../kit/clay';
import { railing } from '../kit/classic';
import { type Opening, surround, wall } from '../kit/openings';
import { clock, finial } from '../kit/ornament';
import {
	box,
	cap,
	cornice,
	gable,
	lathe,
	ledge,
	moulding,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { COPPER, DARK, LEAD, OAK, skin } from '../kit/skins';
import type { Model } from './model';
import { ambulatory, choir, NAVE_END, TILES, TRIM, WHITE } from './peter-choir';

const STONE = skin('plaster', 0xc6baa2);
const IRON = skin('plain', 0x1d1f20);
const DIAL = skin('clock', 0x15181d);
/** The tower is twice as wide as it is deep: two older towers once stood where it stands. */
const [WIDE, DEEP] = [12.5, 6.2];
const GALLERY = 56;

function around(c: Clay, ring: V2[], make: (w: number, side: number) => void): void {
	ring.forEach((a, i) => c.along(a, ring[(i + 1) % ring.length]!, 0, (w) => make(w, i)));
}

function tower(c: Clay): void {
	const ring = rectangle(DEEP, WIDE);
	const floors = [-1.5, 14, 24, 34, 42.5, 49.6, GALLERY];
	around(c, ring, (w) => {
		const broad = w > 9;
		for (let k = 0; k + 1 < floors.length; k++) {
			const [y0, y1] = [floors[k]!, floors[k + 1]!];
			const places = broad ? [0.29, 0.71] : [0.5];
			const holes = places.map((x): Opening => {
				if (k === 5) return { x: x * w, y: y0 + 1, w: 1.9, h: 4.3, head: 'round' };
				return { x: x * w, y: y0 + 3, w: 1.1, h: 3.6, head: 'round' };
			});
			const open = k === 4 || (k === 0 && broad) ? [] : holes;
			wall(c, [0, y0, w, y1], open, STONE, { glass: k === 5 ? DARK : LEAD, deep: 0.6 });
			if (k > 0) for (const o of open) surround(c, o, 0.25, 0.1, TRIM);
		}
		if (broad) for (const x of [0.27, 0.73]) clock(c, [x * w, 46, 0.12], 1.75, { face: DIAL });
		else for (const y of [44.3, 47.7]) clock(c, [w / 2, y, 0.14], 1.5, { face: DIAL });
	});
	for (const [x, z] of ring) box(c, [x * 0.94, -1.5, z * 0.97], [1.1, GALLERY + 1.5, 1.1], TRIM);
	for (const y of floors.slice(1, -1))
		moulding(c, rectangle(DEEP + 0.3, WIDE + 0.3), y - 0.3, ledge(0.35, 0.6), TRIM);
	moulding(c, ring, GALLERY - 1.1, cornice(1.15, 1.2), TRIM);
	cap(c, rectangle(DEEP + 2.2, WIDE + 2.2), GALLERY, TRIM);
	around(c, rectangle(DEEP + 2, WIDE + 2), (w) => railing(c, w, GALLERY, 1.35, IRON));
}

/** Over the gallery: a low hood, an open lantern, a bulb and the needle that ends at 91 m. */
function top(c: Clay): void {
	const base = rectangle(DEEP - 0.8, WIDE - 1.6);
	around(c, base, (w) => {
		const n = w > 7 ? 3 : 1;
		const doors = Array.from(
			{ length: n },
			(_, i): Opening => ({
				x: ((i + 0.5) * w) / n,
				y: GALLERY + 0.1,
				w: 1.5,
				h: 3.4,
				head: 'round'
			})
		);
		wall(c, [0, GALLERY, w, 61.4], doors, STONE, { glass: DARK, deep: 0.4 });
	});
	moulding(c, base, 61, cornice(0.55, 0.8), TRIM);
	// The hood sweeps in from the long tower to a lantern with eight sides.
	const steps = c.detail ? 7 : 3;
	const at = (t: number): { y: number; ring: V2[] } => {
		const k = (1 - t) ** 2;
		return { y: 61.8 + 5.2 * t, ring: rectangle(4.4 + (DEEP - 3.6) * k, 4.4 + (WIDE - 4.6) * k) };
	};
	for (let i = 0; i < steps; i++) {
		const [a, b] = [at(i / steps), at((i + 1) / steps)];
		for (let s = 0; s < 4; s++) {
			const e = (s + 1) % 4;
			const p = (r: V2[], j: number, y: number): V3 => [r[j]![0], y, r[j]![1]];
			c.flat([p(a.ring, s, a.y), p(a.ring, e, a.y), p(b.ring, e, b.y), p(b.ring, s, b.y)], COPPER);
		}
	}
	const lantern = polygon(8, 2.35, Math.PI / 8);
	around(c, lantern, (w) => {
		const o: Opening = { x: w / 2, y: 68, w: w * 0.55, h: 4.3, head: 'round' };
		wall(c, [0, 66.6, w, 73.6], [o], STONE, { glass: DARK, deep: 0.4 });
	});
	moulding(c, lantern, 73.2, cornice(0.5, 0.7), TRIM);
	const sides = c.detail ? 16 : 8;
	lathe(
		c,
		[
			[2.8, 73.9],
			[2.75, 74.8],
			[2.2, 75.9],
			[1.4, 76.7],
			[1.05, 77.4],
			[1.2, 77.9]
		],
		COPPER,
		{ sides }
	);
	lathe(
		c,
		[
			[1.2, 77.9],
			[0.95, 78.4],
			[0.2, 87.4]
		],
		COPPER,
		{ sides: 8, faces: true, phase: Math.PI / 8 }
	);
	finial(c, [0, 87.3, 0], 0.5, 2.9);
}

/** The two stumps beside the tower and the round stairs before it. */
function flanks(c: Clay): void {
	for (const s of [1, -1]) {
		const z = s * 9.6;
		const ring = rectangle(7.1, 6.7, 0.2, z);
		prism(c, ring, -1.5, 31, STONE);
		moulding(c, ring, 30.6, cornice(0.4, 0.7), TRIM);
		c.at(0.2, 31.2, z, 0, () => {
			const [x, d] = [3.9, 3.7];
			const [near, far] = s > 0 ? [-d, d] : [d, -d];
			const high: V3[] = [
				[-x, 7.5, near],
				[x, 7.5, near]
			];
			const low: V3[] = [
				[-x, 0, far],
				[x, 0, far]
			];
			c.flat(
				s > 0 ? [low[0]!, low[1]!, high[1]!, high[0]!] : [low[1]!, low[0]!, high[0]!, high[1]!],
				TILES
			);
			const west: V3[] = [[-x, 0, near], low[0]!, high[0]!];
			const east: V3[] = [[x, 0, near], low[1]!, high[1]!];
			c.flat(s > 0 ? west : west.reverse(), STONE);
			c.flat(s > 0 ? east.reverse() : east, STONE);
		});
		const stair = polygon(8, 2.1, Math.PI / 8, -4.9, s * 4.8);
		prism(c, stair, -1.5, 17, WHITE);
		moulding(c, stair, 16.6, cornice(0.3, 0.6), TRIM);
		prism(c, stair, 17.1, 20.5, COPPER, { taper: 0 });
	}
	c.along([-4.9, -3], [-4.9, 3], 0, (w) => {
		const door: Opening = { x: w / 2, y: 0, w: 2.6, h: 5.2, head: 'round' };
		wall(
			c,
			[0, -1.5, w, 11],
			[
				{ ...door, fill: { glass: OAK, deep: 0.6 } },
				{ x: w / 2, y: 6.6, w: 1.8, h: 3, head: 'round' }
			],
			WHITE
		);
	});
	c.flat(
		[
			[-5.1, 11, -3],
			[-5.1, 11, 3],
			[-3.1, 13, 3],
			[-3.1, 13, -3]
		],
		TILES
	);
}

const NAVE = { from: 3.1, to: NAVE_END };

/** One long side: chapels, the aisle's roof over them, and the high windows of the nave. */
function side(c: Clay, s: 1 | -1): void {
	const length = NAVE.to - NAVE.from;
	const line = (z: number): [V2, V2] =>
		s > 0
			? [
					[NAVE.from, z],
					[NAVE.to, z]
				]
			: [
					[NAVE.to, -z],
					[NAVE.from, -z]
				];
	const n = 6;
	const row = (y: number, w: number, h: number): Opening[] =>
		Array.from(
			{ length: n },
			(_, i): Opening => ({ x: ((i + 0.5) * length) / n, y, w, h, head: 'round' })
		);
	const fill = { lights: 2, bars: [0.33, 0.66], deep: 0.45, frame: WHITE };
	c.along(...line(14.9), 0, (w) => {
		const low = row(3, 2.6, 5);
		wall(c, [0, -1.5, w, 9.6], low, WHITE, fill);
		for (const o of low) surround(c, o, 0.25, 0.1, TRIM);
		c.flat(
			[
				[0, 9.6, 0.4],
				[w, 9.6, 0.4],
				[w, 12, -3.6],
				[0, 12, -3.6]
			],
			TILES
		);
		moulding(
			c,
			[
				[0, 0],
				[w, 0]
			],
			9.1,
			cornice(0.35, 0.5),
			TRIM,
			false
		);
	});
	c.along(...line(11.3), 0, (w) => {
		wall(c, [0, 11.5, w, 13.4], [], WHITE);
		c.flat(
			[
				[0, 13.4, 0.4],
				[w, 13.4, 0.4],
				[w, 17, -5],
				[0, 17, -5]
			],
			TILES
		);
	});
	c.along(...line(6.3), 0, (w) => {
		const high = row(18, 2.4, 3.6);
		wall(c, [0, 15, w, 22.6], high, WHITE, fill);
		moulding(
			c,
			[
				[0, 0],
				[w, 0]
			],
			22,
			cornice(0.45, 0.7),
			TRIM,
			false
		);
	});
}

function nave(c: Clay): void {
	side(c, 1);
	side(c, -1);
	const ends: V3[] = [
		[NAVE.to, -1.5, -14.9],
		[NAVE.to, 9.6, -14.9],
		[NAVE.to, 9.6, 14.9],
		[NAVE.to, -1.5, 14.9]
	];
	c.flat(ends, WHITE);
	c.flat(
		[
			[NAVE.from, -1.5, -14.9],
			[NAVE.from, -1.5, 14.9],
			[NAVE.from, 9.6, 14.9],
			[NAVE.from, 9.6, -14.9]
		],
		WHITE
	);
	for (const s of [1, -1])
		for (const [x, flip] of [
			[NAVE.from, 1],
			[NAVE.to, -1]
		] as const) {
			const steps: V3[] = [
				[x, 9.6, 14.9 * s],
				[x, 12, 11.3 * s],
				[x, 13.4, 11.3 * s],
				[x, 17, 6.3 * s],
				[x, 9.6, 6.3 * s]
			];
			c.flat(s * flip > 0 ? steps : steps.reverse(), WHITE);
		}
	gable(c, [NAVE.from - 1, -6.3, NAVE.to + 6, 6.3], 22.6, 8.4, TILES, {
		over: 0.5,
		gables: WHITE,
		hips: [0, 5]
	});
}

export const peter: Model = {
	name: 'Alter Peter',
	at: [36, 104],
	reach: 42,
	make(c, ground) {
		const y = ground(6.6, 94.9);
		c.flood = { ground: y, reach: 60, level: 0.7 };
		c.at(0, y, 0, 0, () => ambulatory(c));
		c.at(6.65, y, 94.95, 0.2415, () => {
			tower(c);
			top(c);
			flanks(c);
			nave(c);
			choir(c);
		});
	}
};
