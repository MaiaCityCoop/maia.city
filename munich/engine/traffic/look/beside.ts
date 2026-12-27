// How far away and how high the houses stand on both sides of a vehicle, for what its lacquer
// mirrors. Asked of the city's own outlines, so a car on a square does not mirror a narrow lane.
import type { Walls } from '../../../city/outlines';

type Place = { x: number; y: number; z: number; fx: number; fz: number };
/** Metres to the house on the left and on the right, and their heights over the road. */
export type Sides = [number, number, number, number];
/** The houses of the city that is open. The wires are hung on them, so wires.ts says which they are. */
export const town = { walls: null as Pick<Walls, 'roof'> | null };
/**
 * A tram or a bus whose doors stand open while its room is drawn (move/room): the number of the tram
 * or of the bus, or -1, a bit for each of its bodies, and how far the doors are open.
 */
export const ajar = { tram: -1, bus: -1, bodies: 0, open: 0 };
/** The first look, how the steps grow, and how far a house still counts. */
const [FIRST, GROW, FAR] = [2.6, 1.28, 46];
/** Where no house stands: trees and hedges far off. */
const [OPEN, HEDGE] = [48, 6];

export function sidesOf(walls: Pick<Walls, 'roof'>, p: Place, out: Sides): Sides {
	for (const k of [0, 1] as const) {
		const s = k ? -1 : 1;
		const roof = (d: number) => walls.roof(p.x + p.fz * s * d, p.z - p.fx * s * d);
		let [d, before, high] = [FIRST, 0, null as number | null];
		for (; d < FAR; before = d, d *= GROW) if ((high = roof(d)) !== null) break;
		if (high === null) {
			[out[k], out[k + 2]] = [OPEN, HEDGE];
			continue;
		}
		// The wall lies between the last two looks.
		for (let i = 0; i < 4; i++) {
			const mid = (before + d) / 2;
			if (roof(mid) === null) before = mid;
			else d = mid;
		}
		[out[k], out[k + 2]] = [d, Math.max(high - p.y, 4)];
	}
	return out;
}

/**
 * Trams and buses close to the eye have their real room and the people in it behind their panes
 * (move/inside.ts): the share of the side panes of a body that are clear, by `glassOf`.
 */
export const clear = new Map<number, number>();
export const glassOf = (bus: boolean, number: number, body: number): number =>
	(bus ? 1_000_000 : 0) + number * 8 + body;

/** What a vehicle's card says of its open doors: metres ahead of the middle, or a bus with three. */
export const AJAR = { bus: 50, tram: 100 } as const;
