// Works out once, offline, how light spreads in a room: rays from every point of a grid, patches
// that pass light on to each other, and a small file with the result.
import { gzipSync } from 'node:zlib';
import { pack } from '../../city/pack';
import type { HeightAt } from '../../city/height';
import type { Room } from '../../engine/rooms/contract';
import { Hall } from '../../engine/rooms/hall';
import { encode, type LightMeta } from '../../engine/rooms/store';
import { Cells } from './cells';
import { soupOf } from './mesh';
import { gridOf, Points } from './points';
import { lightsOf, SETS } from './scene';
import { Sunspots } from './sunspots';
import { Tree } from './tree';

export type Care = {
	/** Rays from every point of the grid, and from every patch of a wall. */
	points: number;
	patches: number;
	/** Rays towards the windows, per whole half-dome they fill. */
	windows: number;
	bounces: number;
	/** Rays from every point of the grid to the spots of sun on floor and walls, per sun. */
	spots: number;
};
export const FULL: Care = { points: 256, patches: 128, windows: 70, bounces: 12, spots: 14 };
/** Rough, for a first look: a few seconds. */
export const QUICK: Care = { points: 40, patches: 24, windows: 16, bounces: 8, spots: 5 };

export type Report = { meta: LightMeta; bytes: Uint8Array; triangles: number; patches: number };

export function bakeRoom(room: Room, height: HeightAt, care: Care = FULL): Report {
	const start = process.cpuUsage();
	const hall = new Hall(room, height, undefined, true);
	hall.build();
	const soup = soupOf(hall);
	const tree = new Tree(soup.corners);
	const grid = gridOf(room);
	const lights = lightsOf(room, hall.stand);
	const cells = new Cells(tree, soup, Math.min(Math.max(grid.cell * 0.8, 0.5), 1.2));
	const points = new Points(grid, tree, soup, care.points);
	points.look(hall.stand, cells);
	cells.shine(lights, care.patches, care.windows, care.bounces);
	const spots = new Sunspots(lights, soup, tree, care.spots);
	const sets = points.gather(cells, lights, spots, care.windows);
	const tops = sets.map(({ mean }) => mean.reduce((most, v) => Math.max(most, v), 1e-9));
	const meta: LightMeta = {
		room: room.name,
		...grid,
		sets: SETS.map((name, s) => ({ name, top: tops[s]!, key: points.key(sets[s]!, hall.stand) })),
		took: Math.round(process.cpuUsage(start).user / 1e5) / 10,
		rays: tree.rays
	};
	const bytes = gzipSync(pack({ light: encode(sets, tops) }, meta), { level: 9 });
	hall.dispose();
	return { meta, bytes, triangles: soup.corners.length / 9, patches: cells.count };
}
