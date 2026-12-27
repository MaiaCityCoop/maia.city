// Every part of the city and what it is built from. Each lives in its own folder and is made once.
import type { Scene, WebGLRenderer } from 'three';
import type { HeightAt } from '../city/height';
import type { Walls } from '../city/outlines';
import type { Arrays } from '../city/pack';
import type { Layer } from '../film/types';
import { buildTables } from '../games/table-tennis/place';
import { PLACE as TABLES } from '../games/table-tennis/place/plan';
import { buildRoof } from '../games/rooftop-football/roof';
import { type Addresses, buildGames } from '../modules/play';
import { eisbachPart } from './eisbach';
import { WAVE } from './eisbach/plan';
import { buildFacades } from './facades';
import { buildGiesing, CANDID } from './giesing';
import { layStreets } from './guest/streets';
import { buildHacker, HACKER } from './hacker';
import { buildLandmarks } from './landmarks';
import { buildStops } from './lines/stops';
import { southWalk } from './isar';
import { northFolk, northGround } from './isar/north';
import { northStanding } from './isar/north/stand';
import type { Part } from './part';
import { buildPeople } from './people';
import { buildPlaces } from './places';
import { buildPlants } from './plants';
import { buildEast, OSTBAHNHOF } from './rail/east';
import type { Pass } from './render/pipeline';
import { buildRiverside } from './riverside';
import { buildSky } from './sky';
import type { PartName } from './solid/register';
import { buildStadium, STADIUM } from './stadium';
import { buildWiesn } from './wiesn';
import { buildYards } from './yards';

type File = { meta: unknown; arrays: Arrays };
export type Baked = Record<'ground' | 'buildings' | 'props' | 'streets', File> & {
	/** The timetable, for engine/lines; tools that need no trams and buses leave it out. */
	lines?: File;
	/** Rivers and streams, for whoever stands beside them. */
	water?: File;
};

/** What a part may use while it is built. */
export type Kit = {
	baked: Baked;
	height: HeightAt;
	walls: Walls;
	scene: Scene;
	renderer: WebGLRenderer;
	/** Adds a full-screen step before tone mapping. */
	pass: (pass: Pass) => void;
	/** Where the files of the games lie; without them nobody plays. */
	modules?: Addresses;
};
export type Build = (kit: Kit) => Part;

/** A part that takes long may be a generator: at every `yield` the running picture draws a frame. */
type Slow = (kit: Kit) => Part | Promise<Part> | Generator<unknown, Part>;
/**
 * The layer says which pictures need the part: a tool leaves out what none of its pictures shows.
 * `at` is the middle (x, z) of a part that stands in one place only.
 */
export type Listed = {
	/** Known to solid/register.ts too, where it names the bodies of whatever stands. */
	name: PartName;
	layer: Layer;
	build: Slow;
	at?: Place;
};
export const PARTS: Listed[] = [
	{ name: 'sky', layer: 'weather', build: buildSky },
	{ name: 'faces of the houses', layer: 'facades', build: buildFacades },
	{ name: 'gateways and yards', layer: 'facades', build: buildYards },
	{ name: 'landmarks', layer: 'facades', build: buildLandmarks },
	{ name: 'riverside', layer: 'facades', build: buildRiverside },
	{ name: 'beer garden and temple hill', layer: 'facades', build: buildPlaces },
	{ name: 'Hackerbrücke', layer: 'facades', build: buildHacker, at: HACKER },
	{ name: 'viaduct at Candidplatz', layer: 'facades', build: buildGiesing, at: CANDID },
	{ name: 'Theresienwiese', layer: 'facades', build: buildWiesn, at: [-1917, 645] },
	{ name: 'Stadium on Grünwalder Straße', layer: 'facades', build: buildStadium, at: STADIUM },
	{ name: 'park furniture by the Isar', layer: 'facades', build: buildTables, at: TABLES.at },
	{ name: 'sports ground on a roof', layer: 'facades', build: buildRoof, at: [-90, 470] },
	{ name: 'Eisbach wave', layer: 'map', build: eisbachPart, at: WAVE.at },
	{ name: 'Isar walk, north', layer: 'map', build: northGround },
	{ name: 'people on the Isar walk, north', layer: 'people', build: northFolk },
	{ name: 'Isar walk, south', layer: 'map', build: southWalk },
	{ name: 'Friedensengel and Muffatwerk', layer: 'facades', build: northStanding },
	{ name: 'trees', layer: 'trees', build: buildPlants },
	{ name: 'traffic', layer: 'traffic', build: layStreets },
	{ name: 'S-Bahn at Ostbahnhof', layer: 'traffic', build: buildEast, at: OSTBAHNHOF },
	{ name: 'stops', layer: 'people', build: buildStops },
	{ name: 'people', layer: 'people', build: buildPeople },
	{ name: 'games', layer: 'people', build: buildGames }
];

export type Place = readonly [number, number];
/** A part of one place this near to the eye is built before those of the whole city. */
const NEAR = 1500;
/** Metres over the ground up to which houses and trees hide everything farther than that. */
const LOW = 12;

/** From the street nobody sees a lake two kilometres away. Once hidden it stays so for a while, or
 * a walk along the border would switch it on and off. */
export function outOfSight(at: Place, eye: { x: number; z: number }, above: number, was = false) {
	return above < LOW && Math.hypot(at[0] - eye.x, at[1] - eye.z) > (was ? NEAR : NEAR + 100);
}

/** The list for somebody who looks on: houses, then what is near the eye, then the rest. */
export function inTurn(list: readonly Listed[], eye: { x: number; z: number }): Listed[] {
	const rank = ({ layer, at }: Listed) => {
		if (layer === 'facades') return 0;
		if (!at) return 2;
		return Math.hypot(at[0] - eye.x, at[1] - eye.z) < NEAR ? 1 : 3;
	};
	return [...list].sort((a, b) => rank(a) - rank(b));
}
