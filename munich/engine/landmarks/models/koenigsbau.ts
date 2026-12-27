// The Königsbau of the Residenz, 1825-1835: Klenze's answer to the Palazzo Pitti. 123 m of rough
// sandstone on Max-Joseph-Platz, twenty-one bays wide, the eleven in the middle a floor higher.
import type { Clay, V2 } from '../kit/clay';
import { entablature, pilaster, row } from '../kit/classic';
import { type Opening, surround, wall } from '../kit/openings';
import { balustrade } from '../kit/ornament';
import { cap, cornice, gable, ledge, moulding, outward } from '../kit/shapes';
import { OAK, PANES, skin } from '../kit/skins';
import type { Model } from './model';

const RUSTIC = skin('rustic', 0xc2ae84);
const STONE = skin('ashlar', 0xcab78f);
const TRIM = skin('plain', 0xcfbe98);
const ROOF = skin('copper', 0x7b8a80);

const FRONT: [V2, V2] = [
	[148.1, -341.5],
	[266.1, -305.5]
];
const RING: V2[] = [
	[167.5, -382.5],
	[161.6, -361.2],
	[272, -326.9],
	[266.1, -305.5],
	[148.1, -341.5],
	[154.8, -386.5]
];
const FLOORS = [10.2, 19.8, 29.2];

function storey(c: Clay, [x0, x1]: readonly [number, number], k: number, n: number): void {
	const [y0, y1] = [k ? FLOORS[k - 1]! : 0, FLOORS[k]!];
	const h = [6, 6.2, 5.4][k]!;
	const holes: Opening[] = row(
		n,
		x1 - x0,
		{ y: y0 + [1.6, 1.3, 1.4][k]!, w: 2.6, h, head: 'round' },
		x0
	);
	const doors = k === 0 && n > 9 ? [5, 10, 15] : [];
	const filled = holes.map((o, i) =>
		doors.includes(i) ? { ...o, y: 0.15, h: 7.4, w: 3, fill: { glass: OAK, deep: 0.8 } } : o
	);
	const skin = k ? STONE : RUSTIC;
	wall(c, [x0, k ? y0 : -1.5, x1, y1], filled, skin, {
		glass: PANES,
		lights: 2,
		bars: [0.62],
		frame: TRIM,
		deep: 0.55
	});
	for (const o of filled) surround(c, o, k ? 0.42 : 0.6, 0.16, k ? TRIM : RUSTIC, k > 0);
	if (k) {
		const w = (x1 - x0) / n;
		for (let i = 0; i <= n; i++) pilaster(c, x0 + i * w, y0 + 0.5, 0.95, y1 - y0 - 1.9, 0.24, TRIM);
		if (c.detail)
			for (const o of holes)
				c.at(o.x - 1.5, 0, 0.34, 0, () => balustrade(c, 3, y0 + 0.4, 0.95, TRIM));
		entablature(c, [x0, x1], y1 - 1.4, 1.4, k === 2 ? 1 : 0.55, TRIM, 0.2);
	} else
		moulding(
			c,
			[
				[x0, 0],
				[x1, 0]
			],
			y1 - 0.8,
			cornice(0.4, 0.8),
			TRIM,
			false
		);
}

function front(c: Clay, w: number): void {
	const bay = w / 21;
	const [a, b] = [bay * 5, bay * 16];
	storey(c, [0, w], 0, 21);
	storey(c, [0, w], 1, 21);
	storey(c, [a, b], 2, 11);
	const block: V2[] = [
		[a, 0],
		[b, 0],
		[b, -20],
		[a, -20]
	];
	for (const [p, q] of [
		[block[1]!, block[2]!],
		[block[2]!, block[3]!],
		[block[3]!, block[0]!]
	] as const)
		c.along(p, q, 0, (l) => {
			const holes = row(Math.max(Math.round(l / 6), 1), l, {
				y: 21.2,
				w: 2.2,
				h: 4.6,
				head: 'round'
			});
			wall(c, [0, FLOORS[1]! - 1, l, FLOORS[2]!], holes, STONE, { glass: PANES, lights: 2 });
			entablature(c, [0, l], FLOORS[2]! - 1.4, 1.4, 1, TRIM, 0);
		});
	gable(c, [a, -20, b, 0], FLOORS[2]! + 0.1, 2.6, ROOF, { hips: [6, 6], over: 0.2 });
	for (const [x, l] of [
		[0, a],
		[b, w - b]
	] as const)
		c.at(x, 0, 0.1, 0, () => balustrade(c, l, FLOORS[1]!, 1.2, TRIM));
}

export const koenigsbau: Model = {
	name: 'Königsbau',
	at: [209, -341],
	reach: 68,
	make(c, ground) {
		const y = ground(212, -318);
		c.flood = { ground: y, reach: 34, level: 0.8 };
		const ring = outward(RING);
		c.at(0, y, 0, 0, () => {
			ring.forEach((p, i) => {
				const q = ring[(i + 1) % ring.length]!;
				if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 110 && Math.max(p[1], q[1]) > -310) return;
				c.along(p, q, 0, (w) => {
					const n = Math.max(Math.round(w / 6), 1);
					const holes = [2, 11.4].flatMap((v) => row(n, w, { y: v, w: 2.2, h: 5, head: 'round' }));
					wall(c, [0, -1.5, w, FLOORS[1]!], holes, STONE, {
						glass: PANES,
						lights: 2,
						bars: [0.62]
					});
					moulding(
						c,
						[
							[0, 0],
							[w, 0]
						],
						FLOORS[0]!,
						ledge(0.3, 0.6),
						TRIM,
						false
					);
					moulding(
						c,
						[
							[0, 0],
							[w, 0]
						],
						FLOORS[1]! - 1.2,
						cornice(0.6, 1.2),
						TRIM,
						false
					);
				});
			});
			cap(c, ring, FLOORS[1]!, ROOF);
		});
		c.along(...FRONT, y, (w) => front(c, w));
	}
};
