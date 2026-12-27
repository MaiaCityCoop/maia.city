// What really stands in the street where a lens is focused: lamps, traffic lights and trunks, in the
// very order in which people/plan furnishes the city, and the names of the streets around.
import type { Walls } from '../../../city/outlines';
import type { Baked, Kit } from '../../parts';
import { Floor } from '../../people/floor';
import { placeSignals } from '../../people/plan/kerbside';
import { placeLamps } from '../../people/plan/lamps';
import { readSignals } from '../../people/signals';
import { readSpots, readStreets } from '../../people/streets';

export type Standing = { kind: string; x: number; z: number };

export function standing(baked: Baked, height: Kit['height'], walls: Walls) {
	const floor = new Floor(baked.ground.arrays, walls);
	const streets = readStreets(baked);
	const spots = readSpots(baked);
	const room: Record<string, number> = { fountain: 4, tree: 0.6, artwork: 1.5 };
	for (const s of spots) if (room[s.kind]) floor.take(s.x, s.z, room[s.kind]!);
	const poles = placeSignals(readSignals(streets, spots), floor);
	const lamps = placeLamps(spots, streets, floor, { baked, height, walls } as Kit).things;
	const trees = spots.filter((s) => s.kind === 'tree');
	const things: Standing[] = [...poles, ...lamps, ...trees];
	/** Names of streets whose line runs within some metres of a place. */
	const named = (x: number, z: number, within: number) => {
		const near = streets.filter(({ name, line }) =>
			line.some(([ax, az], i) => {
				if (!name || !i) return false;
				const [bx, bz] = line[i - 1]!;
				const long = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
				const t = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long, 0), 1);
				return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)) < within;
			})
		);
		return [...new Set(near.map((s) => s.name))];
	};
	return { things, named };
}
