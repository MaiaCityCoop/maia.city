// Where one can stand and walk below the street: floors above each other, the stairs between them
// and the ways up to the light. It is the `Indoors` of engine/move/space.ts for all stations.
import { within } from '../../city/outlines';
import type { Pt } from '../../city/geo';
import type { Indoors } from '../move/space';
import type { Ways } from './data';
import type { Area, Flight, Plan } from './plan';
import { solidsOf } from './rims';

/** From the eye to a hand's breadth over the floor, and how far a body stays from a wall. */
const CLEAR = 2.35;
const SKIN = 0.28;
/** On a stair the cheeks are lower than shoulders, so one may go closer to them. */
const CHEEK = 0.1;
/** Metres a second of a moving stair, measured along the slope: the usual 0.5. */
const MOVES = 0.5;

type Box = [number, number, number, number];
const boxOf = (rings: readonly (readonly Pt[])[], more = 0.6): Box => {
	const [xs, zs] = [rings.flat().map((p) => p[0]), rings.flat().map((p) => p[1])];
	return [
		Math.min(...xs) - more,
		Math.min(...zs) - more,
		Math.max(...xs) + more,
		Math.max(...zs) + more
	];
};
const inBox = ([a, b, c, d]: Box, x: number, z: number) => x > a && x < c && z > b && z < d;
const inArea = ({ ring, holes }: Area, x: number, z: number) => {
	if (!within(ring, x, z)) return false;
	for (const hole of holes) if (within(hole, x, z)) return false;
	return true;
};

type Level = { y: number; box: Box; cells: { high: number; area: Area; floor: Area[] }[] };
type Stair = {
	flight: Flight;
	box: Box;
	/** Unit way up on the plan and the run. */
	ux: number;
	uz: number;
	run: number;
	/** Floors at both ends by number, -1 the street. */
	from: number;
	to: number;
};

export class Floors implements Indoors {
	private readonly levels: Level[];
	private readonly stairs: Stair[] = [];
	private readonly boxes: Box[] = [];
	private readonly rims;

	constructor(private readonly ways: Ways) {
		// In a house the map draws, its owner decides how the stairs look.
		const open = ways.plans.flatMap((p) => p.entrances.filter((e) => !e.indoors));
		this.rims = solidsOf(open);
		this.levels = ways.floors.map(
			({ y, cells }): Level => ({
				y,
				box: boxOf(cells.map((c) => c.area.ring)),
				cells: cells.map(({ high, area, floor }) => ({ high, area, floor }))
			})
		);
		for (const plan of ways.plans) this.climb(plan);
		this.boxes = ways.plans.map((p) =>
			boxOf(
				[
					...ways.floors
						.filter((f) => f.folder === p.folder)
						.flatMap((f) => f.cells.map((c) => c.area.ring)),
					...p.flights.map((f): Pt[] => [
						[f.low[0], f.low[2]],
						[f.high[0], f.high[2]]
					])
				],
				4
			)
		);
	}

	/** The walls round the stairs on the street, and the posts with the letters. */
	solids = () => this.rims;

	private climb(plan: Plan): void {
		const number = (name: string) => this.ways.floors.findIndex((f) => f.name === name);
		for (const well of plan.wells)
			for (const i of well.flights) {
				const flight = plan.flights[i]!;
				const [dx, dz] = [flight.high[0] - flight.low[0], flight.high[2] - flight.low[2]];
				const run = Math.hypot(dx, dz);
				this.stairs.push({
					...{ flight, run, ux: dx / run, uz: dz / run },
					box: boxOf(
						[
							[
								[flight.low[0], flight.low[2]],
								[flight.high[0], flight.high[2]]
							]
						],
						4
					),
					...{ from: number(well.from), to: number(well.to) }
				});
			}
	}

	/** Floors a floor's stairs lead to. */
	nextTo(name: string): number[] {
		const own = this.ways.floors.findIndex((f) => f.name === name);
		const all = this.stairs.flatMap(({ from, to }) =>
			from === own ? [to] : to === own ? [from] : []
		);
		return [...new Set(all)].filter((i) => i >= 0);
	}

	/** Whether stairs between two floors lie near enough to look through. */
	near(a: number, b: number, x: number, z: number, r: number): boolean {
		for (const s of this.stairs) {
			if (!((s.from === a && s.to === b) || (s.from === b && s.to === a))) continue;
			const [lx, , lz] = s.flight.low;
			const t = Math.min(Math.max((x - lx) * s.ux + (z - lz) * s.uz, 0), s.run);
			if (Math.hypot(x - lx - s.ux * t, z - lz - s.uz * t) < r) return true;
		}
		return false;
	}

	/** The platform a train in the tunnel comes to within `reach`, but not at the station it `left`; or -1. */
	coming(x: number, y: number, z: number, reach: number, left?: string | null): number {
		let [best, far] = [-1, reach];
		this.levels.forEach((level, i) => {
			const { name, folder = name, halls } = this.ways.floors[i]!;
			if (!halls.length || folder === left || Math.abs(y - level.y) > 8) return;
			const [a, b, c, d] = level.box;
			const off = Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d));
			if (off < far) [best, far] = [i, off];
		});
		return best;
	}

	/** Height of a stair's steps under a point, or null beside it. */
	private step(s: Stair, x: number, z: number, more = 0): number | null {
		if (!inBox(s.box, x, z)) return null;
		const [dx, dz] = [x - s.flight.low[0], z - s.flight.low[2]];
		const along = dx * s.ux + dz * s.uz;
		const aside = Math.abs(dx * s.uz - dz * s.ux);
		if (along < -0.2 || along > s.run + 0.2 || aside > s.flight.wide / 2 + more) return null;
		const t = Math.min(Math.max(along / s.run, 0), 1);
		return s.flight.low[1] + (s.flight.high[1] - s.flight.low[1]) * t;
	}

	/** The number of the floor an eye is on; on a stair the nearer of its two; -1 in the open. */
	at(x: number, y: number, z: number): number {
		for (const s of this.stairs) {
			const h = this.step(s, x, z, 0.4);
			if (h === null || y < h - 0.3 || y > h + CLEAR + 0.4) continue;
			const half = (s.flight.low[1] + s.flight.high[1]) / 2;
			if (s.to < 0) return y < s.flight.high[1] + 0.9 ? s.from : -1;
			return h < half ? s.from : s.to;
		}
		for (let i = 0; i < this.levels.length; i++) {
			const level = this.levels[i]!;
			if (y < level.y - 1.6 || !inBox(level.box, x, z)) continue;
			for (const { high, area } of level.cells)
				if (y < level.y + high + 0.1 && inArea(area, x, z)) return i;
		}
		return -1;
	}

	/** Whether the sky is seen from here: on or near the stairs to the street. */
	daylight(x: number, y: number, z: number): boolean {
		for (const s of this.stairs) {
			if (s.to >= 0 || y < s.flight.low[1] - 0.5) continue;
			const [lx, , lz] = s.flight.low;
			const along = (x - lx) * s.ux + (z - lz) * s.uz;
			const aside = Math.abs((x - lx) * s.uz - (z - lz) * s.ux);
			if (along > -14 && along < s.run + 3 && aside < s.flight.wide / 2 + 5) return true;
		}
		return false;
	}

	/** Which stair to the street is nearest, for daylight, warm air and the echo that begins. */
	floor(x: number, y: number, z: number): number | null {
		if (!this.about(x, z)) return null;
		let best: number | null = null;
		for (const s of this.stairs) {
			const h = this.step(s, x, z);
			if (h !== null && h <= y && (best === null || h > best)) best = h;
		}
		for (const level of this.levels) {
			if (level.y > y || (best !== null && level.y <= best) || !inBox(level.box, x, z)) continue;
			for (const cell of level.cells) if (cell.floor.some((a) => inArea(a, x, z))) best = level.y;
		}
		return best;
	}

	private about(x: number, z: number): boolean {
		for (const box of this.boxes) if (inBox(box, x, z)) return true;
		for (const level of this.levels) if (inBox(level.box, x, z)) return true;
		return false;
	}

	/** Whether a body may stand here; nobody steps down onto the tracks. */
	free(x: number, y: number, z: number): boolean | null {
		if (!this.about(x, z)) return null;
		for (const s of this.stairs) {
			const h = this.step(s, x, z);
			if (h !== null && Math.abs(y - h) < 0.5) return this.step(s, x, z, -CHEEK) !== null;
		}
		for (const level of this.levels) {
			if (y < level.y - 0.5 || !inBox(level.box, x, z)) continue;
			for (const { high, area } of level.cells) {
				if (y > level.y + high - 0.3 || !inArea(area, x, z)) continue;
				return (
					this.holds(level, x, y, z) &&
					this.holds(level, x + SKIN, y, z) &&
					this.holds(level, x - SKIN, y, z) &&
					this.holds(level, x, y, z + SKIN) &&
					this.holds(level, x, y, z - SKIN)
				);
			}
		}
		return null;
	}

	/** Whether a level carries a foot here: on its floor, or on a stair that begins or ends at it. */
	private holds(level: Level, x: number, y: number, z: number): boolean {
		for (const cell of level.cells) for (const a of cell.floor) if (inArea(a, x, z)) return true;
		for (const s of this.stairs) {
			const h = this.step(s, x, z);
			if (h !== null && Math.abs(y - h) < 0.6) return true;
		}
		return false;
	}

	ceiling(x: number, y: number, z: number): number | null {
		for (const s of this.stairs) {
			const h = this.step(s, x, z);
			if (h !== null && y > h - 0.3 && y < h + CLEAR)
				return s.to < 0 && h + CLEAR > s.flight.high[1] ? null : h + CLEAR;
		}
		for (const level of this.levels) {
			if (y < level.y - 0.5 || !inBox(level.box, x, z)) continue;
			for (const { high, area } of level.cells)
				if (y < level.y + high && inArea(area, x, z)) return level.y + high;
		}
		return null;
	}

	carry(x: number, y: number, z: number, out: { x: number; z: number }): void {
		for (const s of this.stairs) {
			if (s.flight.kind === 'stairs') continue;
			const h = this.step(s, x, z);
			if (h === null || Math.abs(y - h) > 0.5) continue;
			const flat = MOVES * (s.run / Math.hypot(s.run, s.flight.high[1] - s.flight.low[1]));
			const way = s.flight.kind === 'up' ? flat : -flat;
			out.x = s.ux * way;
			out.z = s.uz * way;
			return;
		}
	}
}
