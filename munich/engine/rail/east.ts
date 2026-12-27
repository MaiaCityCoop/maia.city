// The S-Bahn between the eastern mouth of the tunnel and the rim of the map: every train of the
// timetable at Ostbahnhof and St.-Martin-Straße, those that end or begin there too. Drawn with the
// trains of the tracks in the west; yard.ts tells which way each of them takes.
import { Group } from 'three';
import type { Track } from '../hacker/field/tracks';
import { Trains } from '../hacker/trains/fleet';
import { type Service, UNIT } from '../hacker/trains/timetable';
import { readLines, type Way } from '../lines';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { inRush } from '../under/trains';
import { until } from './legs';
import { settled, type Visit, visitsAt } from './visits';
import { eastern, holdsOf, legsOf, type Route, routeOf, sideOf, STAY } from './yard';

export { eastern };
export const OSTBAHNHOF = [2200, 1090] as const;
/** How the timetable calls it; the U-Bahn's stop has another name. */
const STATION = 'München Ost';
/** Metres from one of the two stations within which its trains are drawn. */
const SEEN = 1100;
/** Seconds within which a train that ended leaves again as another of its line. */
const AGAIN = 600;

const after = (v: Visit, o: Visit) => v.second > o.second && v.second - o.second < AGAIN;

/** Seconds a train stands here that came as one and goes back as another; the file has two. */
function waits(all: readonly Visit[], v: Visit): number {
	if (v.comes || sideOf(v.goes, v.here) !== 'tunnel') return STAY;
	const came = all.find(
		(o) => !o.goes && o.line === v.line && sideOf(o.comes, o.here) === 'east' && after(v, o)
	);
	return came ? v.second - came.second : STAY;
}

/** Every train of the day in the yard, and the places of its stops; `tracks` are those of `eastern`. */
export function eastbound(tracks: readonly Track[], ways: readonly Way[]): Service[] {
	const all = visitsAt(ways, STATION);
	if (!tracks.length) return [];
	return Array.from({ length: 24 }, (_, hour) => {
		const units = inRush(hour) ? 3 : 2;
		const own = all.flatMap((visit): { visit: Visit; route: Route }[] => {
			if (Math.floor(visit.second / 3600) !== hour) return [];
			const route = routeOf(visit, waits(all, visit));
			return route ? [{ visit, route }] : [];
		});
		const seconds = settled(
			own.map(({ visit, route }) => ({ second: visit.second, holds: holdsOf(route, visit) }))
		);
		return own.map(({ visit: { line, to }, route }, i): Service => {
			const { legs, main } = legsOf(tracks, route, (units * UNIT) / 2);
			const { track, to: at, stay, door } = legs[main]!;
			const run = { every: 3600, livery: 0, way: 1, fast: route.fast, units } as const;
			const from = (seconds[i]! % 3600) - until(legs, route.fast, main);
			return { ...run, track, door, stop: { at, stay }, legs, hour, line, to, from };
		});
	}).flat();
}

class East implements Part {
	readonly layer = 'traffic' as const;
	readonly object = new Group();
	private readonly trains?: Trains;
	/** Ostbahnhof, and the station to its south. */
	private readonly near: (readonly [number, number])[] = [OSTBAHNHOF];

	constructor({ baked, height }: Kit) {
		this.object.name = 'S-Bahn at Ostbahnhof';
		if (!baked.lines) return;
		const tracks = eastern(baked.streets, height);
		const lines = readLines(baked.lines);
		const plan = eastbound(tracks, lines);
		if (plan.length) this.trains = new Trains(tracks, plan);
		const south = visitsAt(lines, STATION).find((v) => sideOf(v.goes, v.here) === 'south')?.goes;
		if (south) this.near.push([south.x, south.z]);
	}

	*grow() {
		const { trains } = this;
		if (!trains) return;
		trains.grow('s-head');
		yield;
		trains.grow('s-middle');
		this.object.add(trains.object);
	}

	update(frame: Frame): void {
		const { trains } = this;
		if (!trains) return;
		const { x, z } = frame.camera.position;
		trains.object.visible = this.near.some((p) => Math.hypot(x - p[0], z - p[1]) < SEEN);
		if (trains.object.visible) trains.update(frame);
	}

	dispose(): void {
		this.trains?.dispose();
	}
}

export function* buildEast(kit: Kit): Generator<unknown, Part> {
	const part = new East(kit);
	yield* part.grow();
	return part;
}
