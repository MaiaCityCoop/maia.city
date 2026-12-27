// The east end of St. Peter: the choir with its two stair turrets and the low walk round it.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Opening, wall } from '../kit/openings';
import { cornice, lathe, moulding, outward, polygon, prism } from '../kit/shapes';
import { COPPER, skin } from '../kit/skins';

export const WHITE = skin('plaster', 0xddd6c6);
export const TRIM = skin('ashlar', 0xb5a88f);
export const TILES = skin('tiles', 0x965f4a);
/** Metres from the tower's middle to where the nave ends. */
export const NAVE_END = 53.4;

/** The choir with its three round chapels, by the outline on the map. */
export function choir(c: Clay): void {
	const ring: V2[] = [
		[53.4, 9.8],
		[55, 12.9],
		[60.4, 12.8],
		[64.8, 9.7],
		[67.6, 0],
		[64.8, -9.7],
		[60.4, -12.8],
		[55, -12.9],
		[53.4, -9.8]
	];
	const low = ring.map(([x, z]): V2 => [x, z]);
	for (let i = 0; i + 1 < low.length; i++)
		c.along(low[i]!, low[i + 1]!, 0, (w) => {
			const n = Math.max(Math.round(w / 6), 1);
			const holes = [3, 12.4].flatMap((y) =>
				Array.from(
					{ length: n },
					(_, k): Opening => ({
						x: ((k + 0.5) * w) / n,
						y,
						w: Math.min(2.3, w * 0.42),
						h: 6,
						head: 'round'
					})
				)
			);
			wall(c, [0, -1.5, w, 20.4], w > 4 ? holes : [], WHITE, {
				lights: 2,
				bars: [0.33, 0.66],
				deep: 0.4,
				frame: WHITE
			});
		});
	moulding(c, low, 19.8, cornice(0.45, 0.7), TRIM, false);
	const peak: V3 = [NAVE_END + 2.5, 29.4, 0];
	for (let i = 0; i + 1 < low.length; i++) {
		const p = (j: number): V3 => [low[j]![0] * 1.004, 20.3, low[j]![1] * 1.03];
		c.flat([p(i), p(i + 1), peak], TILES);
	}
	for (const s of [1, -1]) {
		const stair = polygon(8, 2.1, Math.PI / 8, 65.4, s * 7.6);
		prism(c, stair, -1.5, 24.5, WHITE);
		moulding(c, stair, 24, cornice(0.3, 0.6), TRIM);
		const bulb: V2[] = [
			[2.4, 24.6],
			[2.3, 25.4],
			[1.4, 26.8],
			[0.6, 27.6],
			[0.7, 28.4],
			[0, 30]
		];
		c.at(65.4, 0, s * 7.6, 0, () => lathe(c, bulb, COPPER, { sides: 10 }));
		// The choir is wider than the nave; its shoulder shows over the aisles.
		const shoulder: V3[] = [
			[NAVE_END, 9.6, 6 * s],
			[NAVE_END, 9.6, 9.8 * s],
			[NAVE_END, 20.4, 9.8 * s],
			[NAVE_END, 20.4, 6 * s]
		];
		c.flat(s > 0 ? shoulder : shoulder.reverse(), WHITE);
	}
}

/** The low walk round the choir, by its corners on the map. */
const WALK: V2[] = [
	[72.1, 97.6],
	[77.4, 102.1],
	[80.7, 106.7],
	[78.2, 117.6],
	[71.4, 121.9],
	[65.9, 122.9],
	[70, 109]
];

export function ambulatory(c: Clay): void {
	const ring = outward(WALK);
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % ring.length]!, 0, (w) => {
			const n = Math.max(Math.round(w / 5), 1);
			const holes = Array.from(
				{ length: n },
				(_, k): Opening => ({ x: ((k + 0.5) * w) / n, y: 2.6, w: 1.7, h: 3.6, head: 'round' })
			);
			wall(c, [0, -1.5, w, 7.4], holes, WHITE, { lights: 2, bars: [0.5], deep: 0.4, frame: WHITE });
		})
	);
	moulding(c, ring, 7, cornice(0.35, 0.5), TRIM);
	const peak: V3 = [70, 10, 109];
	ring.forEach(([x, z], i) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		c.flat([[x, 7.4, z], [u, 7.4, v], peak], TILES);
	});
}
