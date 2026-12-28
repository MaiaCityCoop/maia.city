// Every part of the city and what it is built from. Each lives in its own folder and is made once.
import type { Scene, WebGLRenderer } from 'three';
import type { HeightAt } from '../city/height';
import type { Walls } from '../city/outlines';
import type { Arrays } from '../city/pack';
import type { Layer } from '../film/types';
import { buildTables } from '../games/table-tennis/place';
import { PLACE as TABLES } from '../games/table-tennis/place/plan';
import { buildRoof } from '../games/rooftop-football/roof';
import { GAMES } from '../modules/list';
import { type Addresses, buildGames } from '../modules/play';
import { eisbachPart } from './eisbach';
import { WAVE } from './eisbach/plan';
import { buildFacades } from './facades';
import { buildGiesing, CANDID } from './giesing';
import { layStreets } from './guest/streets';
import { buildHacker, HACKER } from './hacker';
import { HACKER_PIECES } from './hacker/pieces';
import { buildLandmarks } from './landmarks';
import { buildStops } from './lines/stops';
import { southWalk } from './isar';
import { COURSE } from './isar/course';
import { northFolk, northGround } from './isar/north';
import { HOME } from './isar/north/plan';
import { northStanding, STANDING } from './isar/north/stand';
import type { Member } from './move/offers';
import type { Frame, Part, Turn } from './part';
import { layPeople } from './people';
import { peopleMade } from './people/measured';
import { buildPlaces } from './places';
import type { Sculptor } from './sculptor';
import { MIDDLE } from './places/site';
import { buildPlants } from './plants';
import { buildEast, OSTBAHNHOF } from './rail/east';
import type { Pass } from './render/pipeline';
import { buildRiverside } from './riverside';
import { DECKS } from './riverside/decks';
import { HILL } from './riverside/hill';
import { HOUSES } from './riverside/houses';
import { buildSky } from './sky';
import type { Small } from './small';
import type { PartName } from './solid/register';
import { buildStadium, STADIUM } from './stadium';
import { STADIUM_PIECES } from './stadium/pieces';
import type { Asked } from './stream/helper';
import type { Piece } from './stream/pieces';
import { buildWiesn } from './wiesn';
import { ALONG as MEADOW, FAIR_PIECES } from './wiesn/pieces';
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
	/** Adds a full-screen step before tone mapping; what it returns takes the step out again. */
	pass: (pass: Pass) => () => void;
	/** Long work in pieces, for a part that has to wait for something in between (part.ts). */
	turn?: Turn;
	/** Where the files of the games lie; without them nobody plays. */
	modules?: Addresses;
	/** The furniture of all streets stands by itself (engine/stream/street): people bring none but
	 * what belongs to the yards. */
	furnished?: boolean;
	/** Parts this city does without, and where a small one was opened (engine/pocket.ts). */
	left?: ReadonlySet<PartName>;
	small?: Small;
	/** Those of the missing that come by themselves when somebody is near (engine/stream/sites.ts). */
	comes?: ReadonlySet<PartName>;
	/** The frame in which one of those is asked for: its people come dressed for that day. */
	now?(): Frame | undefined;
	/** Does for one of those in the worker what takes seconds (engine/stream/asked.ts). */
	asks?: Asked<Sculptor>;
};
export type Build = (kit: Kit) => Part;

/** A part that takes long may be a generator: at every `yield` the running picture draws a frame. */
type Slow = (kit: Kit) => Member | Promise<Member> | Generator<unknown, Member>;
/**
 * The layer says which pictures need the part: a tool leaves out what none of its pictures shows.
 * `at` is the middle (x, z) of a part that stands in one place only, `along` are points of one that
 * stands in several or runs along a river: a phone builds it only near one of them (pocket.ts).
 */
export type Listed = {
	/** Known to solid/register.ts too, where it names the bodies of whatever stands. */
	name: PartName;
	layer: Layer;
	build: Slow;
	at?: Place;
	along?: readonly Place[];
	/** What a heavy one falls into where it comes and goes (engine/stream/pieces.ts). */
	pieces?: readonly Piece[];
};
/** Both banks of the walk north, from row to row. */
const NORTH = HOME.flatMap(([z, west, east]): Place[] => [
	[west, z],
	[(west + east) / 2, z],
	[east, z]
]);
const SOUTH = COURSE.filter((_, i) => i % 12 === 0).map(({ x, z }): Place => [x, z]);
const WATERSIDE: Place[] = [
	...HOUSES.map(({ at }) => at),
	...DECKS.map(({ from, to }): Place => [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2])
];
export const PARTS: Listed[] = [
	{ name: 'sky', layer: 'weather', build: buildSky },
	{ name: 'faces of the houses', layer: 'facades', build: buildFacades },
	{ name: 'gateways and yards', layer: 'facades', build: buildYards },
	{ name: 'landmarks', layer: 'facades', build: buildLandmarks },
	{ name: 'riverside', layer: 'facades', build: buildRiverside, along: WATERSIDE },
	{
		name: 'beer garden and temple hill',
		layer: 'facades',
		build: buildPlaces,
		along: [MIDDLE, HILL.at]
	},
	{
		...{ name: 'Hackerbrücke', layer: 'facades', build: buildHacker },
		...{ at: HACKER, pieces: HACKER_PIECES }
	},
	{ name: 'viaduct at Candidplatz', layer: 'facades', build: buildGiesing, at: CANDID },
	{
		...{ name: 'Theresienwiese', layer: 'facades', build: buildWiesn, at: [-1917, 645] },
		...{ along: MEADOW, pieces: FAIR_PIECES }
	},
	{
		...{ name: 'Stadium on Grünwalder Straße', layer: 'facades', build: buildStadium },
		...{ at: STADIUM, pieces: STADIUM_PIECES }
	},
	{ name: 'park furniture by the Isar', layer: 'facades', build: buildTables, at: TABLES.at },
	{ name: 'sports ground on a roof', layer: 'facades', build: buildRoof, at: [-90, 470] },
	{ name: 'Eisbach wave', layer: 'map', build: eisbachPart, at: WAVE.at },
	{ name: 'Isar walk, north', layer: 'map', build: northGround, along: NORTH },
	{ name: 'people on the Isar walk, north', layer: 'people', build: northFolk, along: NORTH },
	{ name: 'Isar walk, south', layer: 'map', build: southWalk, along: SOUTH },
	{
		name: 'Friedensengel and Muffatwerk',
		layer: 'facades',
		build: northStanding,
		along: STANDING.map(({ at }) => at)
	},
	{ name: 'trees', layer: 'trees', build: buildPlants },
	{ name: 'traffic', layer: 'traffic', build: layStreets },
	{ name: 'S-Bahn at Ostbahnhof', layer: 'traffic', build: buildEast, at: OSTBAHNHOF },
	{ name: 'stops', layer: 'people', build: buildStops },
	{ name: 'people', layer: 'people', build: layPeople },
	{ name: 'games', layer: 'people', build: buildGames, along: GAMES.map(({ place }) => place.at) }
];

/** Whoever may dress somebody waits until the clothes are made; sky and houses need nobody. */
export const dressed = (layer: Layer): Promise<void> | undefined =>
	layer === 'weather' || layer === 'facades' ? undefined : peopleMade();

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
