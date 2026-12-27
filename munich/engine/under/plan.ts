// What the map knows of a station: its platforms, its floors, its stairs and its ways to the
// street. The bake writes it (bake/under), a station's folder reads it, and nobody measures twice.
import type { Pt } from '../../city/geo';
import type { Folder, System } from './places';

/** East, up and south, as everywhere in the city. */
export type At = [number, number, number];

/** A track beside a platform. Its rails are where the baked track says they are. */
export type Rail = {
	/** The track's name, as in Under.tracks. */
	track: string;
	/** Metres along that track to the middle of the platforms, and to both of their ends. */
	at: number;
	from: number;
	to: number;
	/** Where the platforms lie, seen in the direction of travel. */
	left: boolean;
	right: boolean;
	/** Side whose doors open first where there are two: people leave there, and get in on the other. */
	out?: 'left' | 'right';
};

/** One floor with trains. */
export type Hall = {
	/** The key in places.ts. */
	place: string;
	title: string;
	system: System;
	/** Height of the platforms' edges. */
	y: number;
	/** The platforms as mapped, their edges moved to where a train leaves the right gap. */
	platforms: Area[];
	rails: Rail[];
	/** Metres of platform, measured along the first track. */
	long: number;
};

export type Flight = {
	/** Lower and upper end, in the middle of the first and the last step. */
	low: At;
	high: At;
	wide: number;
	/** The map no longer says which stairs move; the bake guesses it from how they lie together. */
	kind: 'stairs' | 'up' | 'down';
	/** The map's levels of both ends; 0 is the street. */
	from: number;
	to: number;
	/** Flights with the same number lie side by side. */
	group: number;
};

export type Area = { ring: Pt[]; holes: Pt[][] };

/** One space of a floor: the hall the trains stop in, or a passage beside or over it. */
export type Cell = {
	kind: 'hall' | 'way';
	/** Metres from the floor to the ceiling. */
	high: number;
	area: Area;
	/** What one stands on; the rest of the area is the track's bed or a stairwell. */
	floor: Area[];
	ceiling: Area[];
	/** The bed of the tracks, up to the platforms' edges. */
	pits: Area[];
};
export type Floor = {
	/** `marienplatz-4`: the folder and the map's level. Stations without a folder have their key. */
	name: string;
	folder?: Folder;
	title: string;
	/** Height of what one stands on, in the city's metres. */
	y: number;
	/** The stations' keys in places.ts whose trains stop here. */
	halls: string[];
	cells: Cell[];
	/** The mapped ways across it, for lamps and signs to follow. */
	paths: Pt[][];
};

/** Flights side by side share one shaft from a floor to the next, or to the street. */
export type Well = {
	/** Names of the floors it joins; `street` is the open air. */
	from: string;
	to: string;
	/** Middle of the lowest and the highest step, and the width of the shaft. */
	low: At;
	high: At;
	wide: number;
	/** Their places in Plan.flights. */
	flights: number[];
	/**
	 * Metres from the lowest step, seen from above: where the lower ceiling opens and closes, and
	 * where the hole in the upper floor or the pavement begins; it ends at the highest step.
	 */
	opens: number;
	closes: number;
	hole: number;
};

/** One opening in the pavement. */
export type Entrance = {
	/** The outline of the hole, for whoever cuts the ground. The stairs begin between corners 0, 1. */
	ring: Pt[];
	/** Height of the pavement at the top step. */
	y: number;
	top: Pt;
	/** Unit direction in which the stairs lead down, seen from above. */
	down: Pt;
	/** Its place in Plan.wells. */
	well: number;
	/** True where the map draws a house over it: there is no hole in the pavement then. */
	indoors: boolean;
};

export type Plan = {
	folder: Folder;
	title: string;
	/** The middle of the station on the map, and the compass direction of its longest platforms. */
	centre: Pt;
	heading: number;
	/** The street's height, as the mean of its ways in. */
	street: number;
	flights: Flight[];
	wells: Well[];
	entrances: Entrance[];
};

/** A way in to a station that is not built below: stairs one sees, and may not walk down. */
export type Mouth = {
	/** Its place in RailTimes.stations. */
	station: number;
	/** The middle of the top step, the unit way down, metres to the foot, and the width. */
	top: Pt;
	down: Pt;
	run: number;
	wide: number;
	/** Height of the pavement there. */
	y: number;
};
