// Keep the entry clear: before a gateway nobody parks, and no café puts its tables there.
import type { Arrays } from '../../city/pack';
import { onWay, type WayIn, waysIn } from './plan';

/** Squares by which the gateways are looked up, and metres left free on both sides of the mouth. */
const [CELL, SIDE] = [16, 0.9] as const;

/** Whether a place lies before a gateway on a street, at most `deep` metres from its mouth. */
export type Entry = (x: number, z: number) => boolean;

/** Without houses there are no gateways, and every place is free. */
export function entriesOf(arrays: Arrays | undefined, deep: number, side: number = SIDE): Entry {
	const cells = new Map<number, WayIn[]>();
	for (const way of arrays ? waysIn(arrays) : []) {
		if (way.depth !== 1) continue;
		const reach = deep + way.wide;
		const [x, z] = way.from;
		for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++)
			for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
				const cell = cells.get(i * 65536 + j);
				if (cell) cell.push(way);
				else cells.set(i * 65536 + j, [way]);
			}
	}
	return (x, z) =>
		!!cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL))?.some((way) => {
			const [t, s] = onWay(way, x, z);
			return t > -deep && t < 0.5 && Math.abs(s) < way.wide / 2 + side;
		});
}
