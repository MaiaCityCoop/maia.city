// The Karlstor at the west end of Neuhauser Strasse, as it was rebuilt in 1861.
import type { Clay, V2 } from '../kit/clay';
import { merlons, onMap, paving, type Way } from '../kit/fort';
import { arches } from '../kit/gothic';
import { type Opening, sheet, surround, wall } from '../kit/openings';
import { pinnacle } from '../kit/ornament';
import { box, cap, ledge, moulding, polygon, prism, rectangle } from '../kit/shapes';
import { skin } from '../kit/skins';
import type { Model } from './model';

const STONE = skin('ashlar', 0xaea38d);
const GREY = skin('plaster', 0xc4baa6);

const KARL: [V2, V2] = [
	[-648.2, -191],
	[-657.4, -169.2]
];
const KARL_GATES: Opening[] = [
	{ x: 3.86, y: 0, w: 3.1, h: 5.4, head: 'point' },
	{ x: 11.83, y: 0, w: 5.6, h: 8.8, head: 'point' },
	{ x: 19.8, y: 0, w: 3.1, h: 5.4, head: 'point' }
];
export const karlWays: Way[] = KARL_GATES.map((o) => ({
	from: onMap(KARL, o.x, 0.6),
	to: onMap(KARL, o.x, -6.2),
	wide: o.w
}));

/** One long side of the Karlstor: the middle 13 m high, a square tower of 17 m on each side. */
function karlFront(c: Clay, w: number, deep: number): void {
	const parts = [
		[0, 7.6, 14.6],
		[7.6, 16.1, 12],
		[16.1, w, 14.6]
	] as const;
	parts.forEach(([x0, x1, top], i) => {
		const gate = KARL_GATES[i]!;
		const mid = (x0 + x1) / 2;
		c.at(0, 0, i === 1 ? -0.4 : 0, 0, () => {
			const rows: Opening[] =
				i === 1
					? []
					: [mid - 1.2, mid + 1.2].map((x) => ({
							x,
							y: 8.4,
							w: 1.1,
							h: 2.8,
							head: 'point' as const
						}));
			wall(
				c,
				[x0, -1.5, x1, top],
				[{ ...gate, fill: { through: true, deep: deep / 2 - (i === 1 ? 0.4 : 0) } }, ...rows],
				GREY,
				{ deep: 0.4 }
			);
			surround(c, gate, 0.4, 0.18, STONE, false);
			for (const o of rows) surround(c, o, 0.2, 0.1, STONE);
			if (c.detail) arches(c, [x0 + 0.5, x1 - 0.5], top - 1.5, 1.1, 0.25, 0.85, STONE);
			moulding(
				c,
				[
					[x0, 0],
					[x1, 0]
				],
				6.6,
				i === 1 ? ledge(0.01, 0.02) : ledge(0.22, 0.4),
				STONE,
				false
			);
			merlons(
				c,
				[
					[x0, 0.25],
					[x1, 0.25]
				],
				top,
				GREY,
				true
			);
			if (i === 1)
				c.at(0, 0, 0.05, 0, () =>
					sheet(
						c,
						polygon(4, 0.9, 0, mid, -10.4)
							.map(([x, z]): V2 => [x, -z])
							.reverse(),
						[],
						STONE
					)
				);
		});
	});
	for (const x of [0.4, 7.2, 16.5, w - 0.4]) {
		prism(c, polygon(8, 0.62, Math.PI / 8, x, 0.1), -1.5, 15.4, GREY);
		pinnacle(c, [x, 15.2, 0.1], 0.85, 3.4, STONE);
	}
}

export const karlstor: Model = {
	name: 'Karlstor',
	at: [-650, -179.5],
	reach: 13,
	make(c, ground) {
		const y = ground(-650, -179.5);
		const deep = 5.6;
		c.flood = { ground: y, reach: 22, level: 0.8 };
		c.along(...KARL, y, (w) => {
			karlFront(c, w, deep);
			c.at(w, 0, -deep, Math.PI, () => karlFront(c, w, deep));
			for (const [x0, x1] of [
				[0, 7.6],
				[16.1, w]
			] as const) {
				const ring = rectangle(x1 - x0, deep, (x0 + x1) / 2, -deep / 2);
				for (const i of [1, 3])
					c.along(ring[i]!, ring[(i + 1) % 4]!, 0, (d) => {
						const inner = (i === 1) === (x0 === 0);
						wall(c, [0, inner ? 11.5 : -1.5, d, 14.6], [], GREY);
						merlons(
							c,
							[
								[0, 0.25],
								[d, 0.25]
							],
							14.6,
							GREY,
							true
						);
					});
				cap(c, ring, 14.7, STONE);
			}
			box(c, [11.85, 12, -deep / 2], [8.5, 0.1, deep - 0.8], STONE);
		});
		for (const o of karlWays) paving(c, ground, o.from, o.to, o.wide);
	}
};
