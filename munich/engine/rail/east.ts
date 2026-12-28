// The S-Bahn between the eastern mouth of the tunnel and the rim of the map: every train of the
// timetable at Ostbahnhof and St.-Martin-Straße, those that end or begin there too. Drawn with the
// trains of the tracks in the west; yard.ts tells which way each of them takes.
import { Group } from 'three';
import type { Track } from '../hacker/field/tracks';
import { Lamps } from '../hacker/life/lamps';
import { Trains } from '../hacker/trains/fleet';
import { type Service, UNIT } from '../hacker/trains/timetable';
import { readLines, type Way } from '../lines';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { settle } from '../render/once';
import { made } from '../render/queue';
import { inRush } from '../under/trains';
import { Bed } from './bed';
import { stationLamps } from './lamps';
import { until } from './legs';
import { settled, type Visit, visitsAt } from './visits';
import { eastern, holdsOf, layEast, legsOf, type Route, routeOf, sideOf, STAY } from './yard';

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

/** Every train of the day in the yard, and the places of its stops, hour by hour. */
function* called(tracks: readonly Track[], ways: readonly Way[]): Generator<void, Service[]> {
	const all = visitsAt(ways, STATION);
	if (!tracks.length) return [];
	const day: Service[] = [];
	for (let hour = 0; hour < 24; hour++) {
		yield;
		const units = inRush(hour) ? 3 : 2;
		const own = all.flatMap((visit): { visit: Visit; route: Route }[] => {
			if (Math.floor(visit.second / 3600) !== hour) return [];
			const route = routeOf(visit, waits(all, visit));
			return route ? [{ visit, route }] : [];
		});
		const seconds = settled(
			own.map(({ visit, route }) => ({ second: visit.second, holds: holdsOf(route, visit) }))
		);
		own.forEach(({ visit: { line, to }, route }, i) => {
			const { legs, main } = legsOf(tracks, route, (units * UNIT) / 2);
			const { track, to: at, stay, door } = legs[main]!;
			const run = { every: 3600, livery: 0, way: 1, fast: route.fast, units } as const;
			const from = (seconds[i]! % 3600) - until(legs, route.fast, main);
			day.push({ ...run, track, door, stop: { at, stay }, legs, hour, line, to, from });
		});
	}
	return day;
}
/** The same at once; `tracks` are those of `eastern`. */
export const eastbound = (tracks: readonly Track[], ways: readonly Way[]): Service[] =>
	made(called(tracks, ways));

class East implements Part {
	readonly layer = 'traffic' as const;
	readonly object = new Group();
	private trains?: Trains;
	private readonly bed = new Bed();
	private lamps?: Lamps;
	/** Ostbahnhof, and the station to its south. */
	private readonly near: (readonly [number, number])[] = [OSTBAHNHOF];

	constructor() {
		this.object.name = 'S-Bahn at Ostbahnhof';
	}

	/** Reads the timetable and builds the trains, in pieces. */
	*grow({ baked, height, pass }: Kit): Generator<void, void> {
		if (!baked.lines) return;
		const tracks = yield* layEast(baked.streets, height);
		yield;
		const lines = readLines(baked.lines);
		yield;
		const plan = yield* called(tracks, lines);
		const south = visitsAt(lines, STATION).find((v) => sideOf(v.goes, v.here) === 'south')?.goes;
		if (south) this.near.push([south.x, south.z]);
		if (!plan.length) return;
		const trains = new Trains(tracks, plan);
		for (const look of ['s-head', 's-middle'] as const) {
			yield;
			yield* trains.growing(look);
		}
		this.object.add(trains.object);
		this.trains = trains;
		yield;
		yield* this.bed.grow({ baked, height }, tracks);
		yield;
		const shown = () => this.object.parent !== null && trains.object.visible;
		this.lamps = new Lamps({ pass }, shown, stationLamps(), [...OSTBAHNHOF]);
		this.object.add(this.bed.object, this.lamps.object);
		// Carriages go where their matrix says and half a kilometre of ten tracks stays where it is: the
		// corners of both need to lie on the card only.
		settle(this.object);
	}

	update(frame: Frame): void {
		const { trains } = this;
		if (!trains) return;
		const { x, z } = frame.camera.position;
		trains.object.visible = this.near.some((p) => Math.hypot(x - p[0], z - p[1]) < SEEN);
		this.bed.update(frame);
		if (trains.object.visible) this.lamps?.update(frame);
		if (trains.object.visible) trains.update(frame);
	}

	dispose(): void {
		this.trains?.dispose();
		this.bed.dispose();
		this.lamps?.dispose();
	}
}

export function* buildEast(kit: Kit): Generator<unknown, Part> {
	const part = new East();
	yield* part.grow(kit);
	return part;
}
