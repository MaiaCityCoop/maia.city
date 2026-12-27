// What a room is to the city. A room is one folder with an index.ts that exports `room: Room`; the
// frame around it (walking, light, doors, glass) reads only what stands here.
//
// How one is built, all from the repository's root:
//   1. Fill engine/rooms/<name>/index.ts, with more files beside it. shapes.ts has walls with real
//      openings, floors and vaults; test/index.ts is a whole small example.
//   2. bun munich/bake/rooms/index.ts --quick <name>     seconds; without --quick for good
//      Again whenever walls, windows, doors, lamps or large colours change, not for ornament.
//   3. bun munich/film/room.ts <outDir> 960 <name> nave:0,1.7,-3:0,4,-30:62:11:summer:clear
//   4. bun test munich/gates/rooms.test.ts
// As soon as assets/room-<name>.bin exists, the door stands open in the city.
//
// The room's own metres: the origin lies on the floor, in the middle of the main door, where its
// leaves would close. You walk in towards -z, +x is on your right, y goes up from the floor.
import type { Group, InstancedMesh, Material, Mesh, MeshPhysicalMaterial, Texture } from 'three';
import type { Air } from '../part';

export type V2 = [number, number];
export type V3 = [number, number, number];

export const ROOMS = [
	'frauenkirche',
	'asamkirche',
	'theatinerkirche',
	'peterskirche',
	'antiquarium',
	'hofbraeuhaus',
	'michaelskirche'
] as const;
export type RoomName = (typeof ROOMS)[number] | 'test';

export type Head = 'flat' | 'round' | 'point';

/** An opening in a wall: `at` is the middle of its foot, `out` points outside. */
type Opening = { at: V3; out: V2; w: number; h: number; head: Head };

/**
 * `clear` is leaded panes, `crown` old round panes, `stained` a mosaic whose mean is the tint.
 * A room may paint its glass itself, see `Room.glass`.
 */
export type Glass = 'clear' | 'crown' | 'stained';
export type Window = Opening & {
	/** Share of light that gets through, by colour. */
	tint: V3;
	glass?: Glass;
	/** Share of the sun the glass scatters, 0.1 when not named; milky glass has 0.5. */
	veil?: number;
	/** Upright parts of stone or wood divide it into so many lights. */
	lights?: number;
};

/**
 * A real way in: the city is seen through it, and it lets daylight in. The room builds the sides,
 * the arch and the threshold itself, the threshold up to 0.1 m before the leaves.
 */
export type Door = Opening & {
	/** Metres from the leaves to where the room's outline begins: the thickness of the wall. */
	deep: number;
	/** Metres one walks outside before the street is free: a porch, a deep doorway. */
	porch: number;
};

/** One flame, bulb or chandelier. */
export type Lamp = {
	at: V3;
	/** Lux at one metre: a candle 1, a bulb of 60 W 65, a big chandelier 1500, a spot 1000. */
	power: number;
	colour: V3;
	/** Lamps of a group are switched together; `candles` burn day and night. */
	group: LampGroup;
};
export const GROUPS = ['lamps', 'candles'] as const;
export type LampGroup = (typeof GROUPS)[number];

export type Room = {
	name: RoomName;
	title: string;
	place: {
		/** Middle of the main door, in the city's metres. */
		door: V2;
		/** Compass degrees one looks to when walking in: 0 north, 90 east. */
		heading: number;
		/** Metres of the floor over the street before the door. */
		rise: number;
	};
	/**
	 * The inner faces of the walls. Nothing of the room reaches outside it but doors and windows, and
	 * the walls leave no gap: the building's own outer body stands right behind them.
	 */
	outline: V2[];
	/** The highest point of the vault or the dome. */
	height: number;
	/** Floors higher or lower than 0: steps and choirs. The last one that holds a point counts. */
	levels?: { ring: V2[]; y: number }[];
	/** Round pillars; they also stand in the way of the sun. `top` is the room's height if left out. */
	pillars?: { at: V2; r: number; top?: number }[];
	/** Whatever else one cannot walk through: pews, altars, tables. */
	blocks?: V2[][];
	/** The first one is the main door at the origin. */
	doors: Door[];
	/** At most 90, doors included. */
	windows: Window[];
	lamps: Lamp[];
	/** How bright a group burns, 0 to 1; without it `lamps` come on in the dusk until 22:30. */
	burns?(group: LampGroup, air: Air): number;
	/** Metres between the points the light is kept for; chosen by the room's size if left out. */
	cell?: number;
	/** Middle of the reflections, at about the height of an eye; the outline's middle if left out. */
	mirror?: V3;
	/**
	 * GLSL: vec3 roomGlass(vec2 at, vec2 size, float id, float blur). `at` is in metres from the
	 * middle of the window's foot, `id` its place in `windows`; `blur` is the size in metres of what
	 * can still be told apart. The mean over the window has to be 1: the tint is multiplied in.
	 */
	glass?: string;
	/** Photographs in engine/rooms/<name>/pictures/, by file name; origins stand in pictures.md. */
	pictures?: string[];
	/**
	 * Builds what is seen. It also runs in Bun for the light, so: no document, no canvas, no clock.
	 * As a generator it may yield between two pieces; then it is built while one walks up to it.
	 */
	build(kit: RoomKit): void | Generator<void, void, void>;
};

export type Surface = {
	/** Linear colour, multiplied with the picture and the geometry's own colours. */
	colour: V3;
	rough: number;
	metal?: number;
	/** 0 to 1: a polished coat over the colour, as on marble or varnish. */
	coat?: number;
	map?: Texture | null;
	normalMap?: Texture | null;
	roughMap?: Texture | null;
	/** Mean linear colour of `map`, for the light the surface sends on. White if left out. */
	mean?: V3;
	/** True when the geometry has a `color` attribute. */
	painted?: boolean;
	/** Extra GLSL as in weathered(): before main, after the colour, after the roughness. */
	head?: string;
	paint?: string;
	polish?: string;
	/** Seen from both sides: cloth, leaves. */
	thin?: boolean;
};

export type Adding = {
	/** Throws a shadow in the sun: benches and altars, never the walls around a window. */
	casts?: boolean;
	/** False for small ornament the light need not know of; it saves time in the bake. */
	bakes?: boolean;
};

export type RoomKit = {
	/** Everything belongs in here, in the room's own metres. Use add(). */
	object: Group;
	surface(s: Surface): MeshPhysicalMaterial;
	/** What shines by itself: flames, bulbs. `strong` in candela per m²: a flame has 10,000. */
	glow(group: LampGroup, colour: V3, strong: number): Material;
	add<T extends Mesh | InstancedMesh>(mesh: T, how?: Adding): T;
	/** A photograph from the room's folder; in the bake a grey square. */
	picture(file: string, how?: { colour?: boolean }): Texture;
	/** A picture drawn by code: `at` gets u and v in 0..1 and returns linear colour. */
	draw(width: number, height: number, at: (u: number, v: number) => V3): Texture;
	/** True while the light is baked. */
	baking: boolean;
};

export type { Air };
