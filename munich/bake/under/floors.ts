// The floors of a station as spaces with walls around them: halls are the mapped platforms and the
// beds of their tracks, passages are the mapped ways with a real width, for which no outline exists.
import type { Pt } from '../../city/geo';
import { Line } from '../../engine/under/line';
import { type Folder, PLACES } from '../../engine/under/places';
import type { Area, Cell, Flight, Floor, Hall } from '../../engine/under/plan';
import { area, combine, type Paths, solids, toPath, toRing, widen } from '../clip';
import { LEVELS } from './levels';
import { floorWays } from './stairs';
import type { Track } from './tracks';
import { wellsOf, wellRing } from './wells';

/** Half the width a train needs beside a wall. */
export const BESIDE = 1.95;
const WAY = { wide: 5.2, high: 2.75 };
const HIGH = { u: 3.6, s: 4 } as const;
/** Least metres from a ceiling to the floor over it, and to the rails of a hall over it. */
const SLAB = { way: 0.7, hall: 2 };

export const pieces = (paths: Paths): Area[] =>
	solids(paths)
		.filter(([ring]) => Math.abs(area(ring!)) > 0.4)
		.map(([ring, ...holes]) => ({
			ring: toRing(ring!),
			holes: holes.filter((h) => Math.abs(area(h)) > 0.4).map(toRing)
		}));
const paths = (areas: readonly Area[]): Paths =>
	areas.flatMap(({ ring, holes }) => [toPath(ring), ...holes.map(toPath)]);

function pitsOf(hall: Hall, tracks: Track[]): Paths {
	const beds = hall.rails.flatMap(({ track, from, to }) => {
		const line = new Line(tracks.find((t) => t.name === track)!.data);
		const at = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lean: 0 };
		const middle: Pt[] = [];
		const n = Math.round((to - from) / 2);
		for (let i = 0; i <= n; i++) {
			const { x, z } = line.read(from + ((to - from) * i) / n, at);
			middle.push([x, z]);
		}
		return widen(middle, BESIDE * 2, 0.02, false);
	});
	const stood = hall.platforms.map((p) => toPath(p.ring));
	return combine('minus', combine('union', beds), combine('union', stood));
}

function hallCells(halls: Hall[], tracks: Track[], high: number, wells: Paths[]): Cell[] {
	const pits = halls.flatMap((h) => pitsOf(h, tracks));
	const stood = combine(
		'union',
		halls.flatMap((h) => h.platforms.map((p) => toPath(p.ring)))
	);
	// A hair of overlap, or the pit and its platform stay two spaces.
	const all = combine('union', [...pits, ...stood, ...pits.flatMap((p) => widen(toRing(p), 0.02))]);
	return pieces(all).map((space) => cell('hall', high, space, pits, wells));
}

function cell(kind: Cell['kind'], high: number, space: Area, pits: Paths, wells: Paths[]): Cell {
	const own = paths([space]);
	const [above, below] = wells as [Paths, Paths];
	const bed = combine('and', own, pits);
	return {
		kind,
		high,
		area: space,
		floor: pieces(combine('minus', own, [...bed, ...below])),
		ceiling: pieces(combine('minus', own, above)),
		pits: pieces(bed)
	};
}

/** The heights of one station's floors, highest first, with the map's levels that share them. */
function storeys(folder: Folder, y: (level: number) => number) {
	const out: { y: number; levels: number[] }[] = [];
	for (const level of Object.keys(LEVELS[folder].depth).map(Number)) {
		if (level === 0) continue;
		const same = out.find((s) => Math.abs(s.y - y(level)) < 0.3);
		if (same) same.levels.push(level);
		else out.push({ y: y(level), levels: [level] });
	}
	return out.sort((a, b) => b.y - a.y);
}

export const levelOf = (key: string) => PLACES.find((p) => p.key === key)!.level;

export function floorsOf(
	folder: Folder,
	halls: Hall[],
	flights: Flight[],
	y: (level: number) => number,
	tracks: Track[]
): Floor[] {
	const list = storeys(folder, y);
	return list.flatMap(({ y: own, levels }, i): Floor[] => {
		const here = halls.filter((h) => levels.includes(levelOf(h.place)));
		const above = list[i - 1];
		const roof = above ? above.y - own : 9;
		const trains = !!above && halls.some((h) => above.levels.includes(levelOf(h.place)));
		const most = roof - (trains ? SLAB.hall : SLAB.way);
		const wells = wellsOf(flights, () => '');
		const upward = wells.filter((w) => levels.includes(flights[w.flights[0]!]!.from));
		const arriving = wells.filter((w) => levels.includes(flights[w.flights[0]!]!.to));
		const high = Math.min(here[0] ? HIGH[here[0].system] : WAY.high, most);
		const cuts = (tall: number): Paths[] => [
			upward.map((w) => toPath(wellRing(w, 'ceiling', tall))),
			arriving.map((w) => toPath(wellRing(w, 'floor')))
		];
		const cells = here.length ? hallCells(here, tracks, high, cuts(high)) : [];
		const ways = levels.flatMap((l) => floorWays(LEVELS[folder], l));
		const wide = ways.flatMap((line) => widen(line, WAY.wide, 0.3));
		// Room to turn at both ends of a flight.
		for (const w of [...upward.map((u) => u.low), ...arriving.map((a) => a.high)])
			wide.push(
				...widen(
					[
						[w[0] - 0.05, w[2]],
						[w[0] + 0.05, w[2]]
					],
					6.4,
					0.3
				)
			);
		for (const w of arriving) wide.push(toPath(wellRing(w, 'floor')));
		const taken = cells.flatMap((c) => paths([c.area]));
		const rest = combine('minus', combine('union', wide), taken);
		const tall = Math.min(WAY.high, most);
		for (const space of pieces(rest))
			if (Math.abs(area(toPath(space.ring))) > 6)
				cells.push(cell('way', tall, space, [], cuts(tall)));
		if (!cells.length) return [];
		return [
			{
				name: `${folder}${levels[0]}`,
				folder,
				title: halls[0]!.title,
				y: own,
				halls: here.map((h) => h.place),
				cells,
				paths: ways
			}
		];
	});
}

/** A station outside the ring: its platforms and tracks, seen from a train that calls there. */
export const plainFloor = (hall: Hall, tracks: Track[]): Floor => ({
	name: hall.place,
	title: hall.title,
	y: hall.y,
	halls: [hall.place],
	cells: hallCells([hall], tracks, HIGH[hall.system], [[], []]),
	paths: []
});
