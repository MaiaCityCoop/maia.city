// What a walker stands on and bumps into where one goes in between columns: the round steps and
// the floor of the temple, and the open ground floor of the tower. The map knows both only as
// solid bodies, which would keep everybody out.
import type { HeightAt } from '../../city/height';
import type { Indoors } from '../move/space';
import { HILL } from '../riverside/hill';
import { STONE } from '../riverside/houses/altar';
import { COLUMNS, STEPS } from '../riverside/houses/monopteros';
import { SIDES, TIERS } from '../riverside/houses/turm';
import { TOWER } from './site';

/** Half a walker's width. */
const BODY = 0.3;

type Open = {
	x: number;
	z: number;
	/** Radius of the whole, and metres over the ground at a distance from its middle. */
	r: number;
	level: (far: number) => number;
	/** Metres over the ground up to which one stands between the posts. */
	high: number;
	posts: { n: number; ring: number; turn: number; r: number };
	/** A stair or a wall in the very middle. */
	core: number;
};

const first = TIERS[0]!;
const OPEN: readonly Open[] = [
	{
		...{ x: HILL.at[0], z: HILL.at[1], core: STONE.r, high: 10 },
		r: STEPS.edge + STEPS.n * STEPS.tread,
		level: (far) =>
			STEPS.floor - STEPS.rise * Math.max(Math.ceil((far - STEPS.edge) / STEPS.tread), 0),
		posts: { ...COLUMNS }
	},
	{
		...{ x: TOWER.x, z: TOWER.z, core: 1.15, high: first.eaves - 0.4 },
		r: 8.1,
		level: () => first.floor,
		posts: { n: SIDES, ring: first.posts, turn: 0, r: 0.2 }
	}
];

/** `height` is the land with the hill on it. */
export function openFloors(height: HeightAt): Indoors {
	const land = OPEN.map((o) => height(o.x, o.z));
	const at = (x: number, z: number) =>
		OPEN.findIndex((o) => Math.abs(o.x - x) < o.r && Math.hypot(o.x - x, o.z - z) < o.r);
	return {
		floor(x, y, z) {
			const i = at(x, z);
			if (i < 0) return null;
			const o = OPEN[i]!;
			const floor = land[i]! + o.level(Math.hypot(o.x - x, o.z - z));
			return floor <= y ? floor : null;
		},
		free(x, y, z) {
			const i = at(x, z);
			if (i < 0) return null;
			const { posts, core, high, ...o } = OPEN[i]!;
			// Higher up the map's own bodies answer: dome and roofs.
			if (y < land[i]! - 1 || y > land[i]! + high) return null;
			const far = Math.hypot(x - o.x, z - o.z);
			if (far < core + BODY && core) return false;
			if (Math.abs(far - posts.ring) > posts.r + BODY) return true;
			const each = (Math.PI * 2) / posts.n;
			const turn = Math.atan2(z - o.z, x - o.x) - posts.turn;
			const off = (turn - Math.round(turn / each) * each) * far;
			return Math.hypot(off, far - posts.ring) > posts.r + BODY;
		},
		// Open on all sides: from here one may rise into the air as from any lawn.
		ceiling: () => null
	};
}
