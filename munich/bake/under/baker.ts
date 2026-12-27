// The rooms' light baker with one more idea. A station's stairs climb out of its floor through the
// earth, far above the grid of light that fills the floor itself. Under such a shaft the grid's
// points are lifted onto the steps: they stand for the shaft and not for the earth below it.
import type { Care } from '../rooms/bake';
import { Cells } from '../rooms/cells';
import { soupOf } from '../rooms/mesh';
import { type Grid, gridOf, Points } from '../rooms/points';
import { lightsOf, SETS } from '../rooms/scene';
import { Sunspots } from '../rooms/sunspots';
import { Tree } from '../rooms/tree';
import type { Soup } from '../rooms/mesh';
import type { V3 } from '../../engine/rooms/contract';
import { Hall } from '../../engine/rooms/hall';
import {
	type Baked,
	BRIGHT,
	encode,
	type LightFile,
	type LightMeta,
	PER_POINT,
	unroll
} from '../../engine/rooms/store';
import type { Floor, Well } from '../../engine/under/plan';
import type { Room } from '../../engine/rooms/contract';
import type { Opening } from '../../engine/under/stations/opening';
import { type Turn, wellFrame } from '../../engine/under/stations/shape';
import { skylight } from './sky';

/** Height of the lifted points over the steps. */
const OVER = 1.3;

/** Metres over the floor a point is lifted to, or null where no shaft climbs. */
export function lifts(floor: Floor, wells: readonly Well[], turn: Turn) {
	const frames = wells.map((w) => {
		const { at, up, run, slope, low } = wellFrame(w, turn, floor.y);
		return { foot: at(0, 0), up, run, slope, low, half: w.wide / 2 + 0.3, from: w.closes };
	});
	return (x: number, z: number): number | null => {
		for (const { foot, up, run, slope, low, half, from } of frames) {
			const [dx, dz] = [x - foot[0], z - foot[1]];
			const along = dx * up[0] + dz * up[1];
			if (along < from || along > run + 0.8) continue;
			if (Math.abs(dx * up[1] - dz * up[0]) > half) continue;
			return low + slope * Math.min(along, run) + OVER;
		}
		return null;
	};
}

class Shafted extends Points {
	constructor(
		grid: Grid,
		tree: Tree,
		soup: Soup,
		rays: number,
		private readonly lift: (x: number, z: number) => number | null
	) {
		super(grid, tree, soup, rays);
	}

	override place(i: number): V3 {
		const [x, y, z] = super.place(i);
		return [x, this.lift(x, z) ?? y, z];
	}
}

/**
 * A point keeps one mean and one side the light leans to. Right under a lamp that says: nothing
 * comes from below, and the ceiling beside the lamp turned black. Over a pale floor about a quarter
 * of the mean always comes back up, which this length leaves.
 */
const LONGEST = 0.6;
function shorten(lean: Float32Array): void {
	for (let i = 0; i < lean.length; i += 3) {
		const long = Math.hypot(lean[i]!, lean[i + 1]!, lean[i + 2]!);
		if (long > LONGEST) for (let c = 0; c < 3; c++) lean[i + c]! *= LONGEST / long;
	}
}

export type Report = {
	meta: LightMeta;
	sets: Baked[];
	light: Uint8Array;
	triangles: number;
	patches: number;
};

/** What stands under the street: the station's own floor, its stairs, its holes to the sky. */
export type Site = { floor: Floor; wells: Well[]; turn: Turn; openings: Opening[] };

/** The same steps as bakeRoom, with lifted points. */
export function bakeFloor(room: Room, site: Site, care: Care): Report {
	const start = performance.now();
	// A station's height is told from the city's zero, not from the street over it.
	const hall = new Hall(room, () => 0, undefined, true);
	hall.build();
	const soup = soupOf(hall);
	const tree = new Tree(soup.corners);
	const grid = gridOf(room);
	const lights = lightsOf(room, hall.stand);
	const cells = new Cells(tree, soup, Math.min(Math.max(grid.cell * 0.8, 0.5), 1.2));
	const points = new Shafted(
		grid,
		tree,
		soup,
		care.points,
		lifts(site.floor, site.wells, site.turn)
	);
	points.look(hall.stand, cells);
	cells.shine(lights, care.patches, care.windows, care.bounces);
	const spots = new Sunspots(lights, soup, tree, care.spots);
	const sets = points.gather(cells, lights, spots, care.windows);
	// The sun is not followed down the stairs, so its bounces are not kept either: eleven suns would
	// make the file of a floor with many ways in eight times as large.
	sets.forEach(({ mean, lean }, s) => {
		if (SETS[s]!.startsWith('sun')) for (const list of [mean, lean]) list.fill(0);
	});
	skylight(grid, (i) => points.place(i), sets[0]!, site.openings, tree);
	for (const { lean } of sets) shorten(lean);
	const tops = sets.map(({ mean }) => mean.reduce((most, v) => Math.max(most, v), 1e-9));
	hall.dispose();
	return {
		meta: {
			room: room.name,
			...grid,
			sets: SETS.map((name, s) => ({ name, top: tops[s]!, key: 0 })),
			took: Math.round((performance.now() - start) / 100) / 10,
			rays: tree.rays
		},
		...{ sets, light: encode(sets, tops) },
		...{ triangles: soup.corners.length / 9, patches: cells.count }
	};
}

/** Gives a baked file the sky over its stairs and leaves everything else as it is: seconds. */
export function addSky(room: Room, site: Site, { meta, arrays }: LightFile): Uint8Array {
	const hall = new Hall(room, () => 0, undefined, true);
	hall.build();
	const soup = soupOf(hall);
	const points = new Shafted(
		meta,
		new Tree(soup.corners),
		soup,
		1,
		lifts(site.floor, site.wells, site.turn)
	);
	const { count } = points;
	const bytes = unroll((arrays.light as Uint8Array).slice(), count);
	const sets = meta.sets.map(({ top }, s): Baked => {
		const at = s * count * PER_POINT;
		const plane = (of: (v: number) => number, first: number) =>
			Float32Array.from({ length: count * 3 }, (_, i) =>
				of(bytes[at + (first + (i % 3)) * count + Math.floor(i / 3)]!)
			);
		return { mean: plane((v) => BRIGHT[v]! * top, 0), lean: plane((v) => (v - 128) / 127, 3) };
	});
	skylight(meta, (i) => points.place(i), sets[0]!, site.openings, new Tree(soup.corners));
	shorten(sets[0]!.lean);
	meta.sets[0]!.top = sets[0]!.mean.reduce((most, v) => Math.max(most, v), 1e-9);
	hall.dispose();
	return encode(
		sets,
		meta.sets.map(({ top }) => top)
	);
}
