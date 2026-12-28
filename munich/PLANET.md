# From the inner city to the planet

One pattern that can carry a whole Earth, used now for Munich's inner city only.

Every number is marked: **m** measured in the baked map and the code on 26 December 2026, 20:44; **c** calculated;
**a** assumed. Build times come from Bun on a shared machine. Nothing here has been measured on a graphics card yet.

What runs of it today is in [STREAMING.md](STREAMING.md). Where the two differ, that file is right and this one says
why it was planned otherwise.

## What it is for

- Later: a second Earth, owned by its citizens. You travel everywhere, many people are in it at once, and hundreds of
  AI agents build it.
- Now: the inner city. 60 frames a second at 1920 x 1080 on a GTX 1660 or Apple M1, one zoom from the street to the
  skyline, nothing pops, no hitch above 8 ms.
- We fix now only what would be expensive to change later. The rest is listed under "What waits".

## The limits it follows from

| Limit                                      | Numbers                                                                                           | So                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Graphics cards count in 32 bits            | One step is 0.015 mm at 200 m, 0.24 mm at 3 km, 0.5 m at the Earth's radius (c)                   | The card never sees a planet-wide position       |
| The Earth is round                         | It drops 3 mm at a tile's corner, 0.15 m at the edge of the centre, 1.1 m at the map's corner (c) | One flat sheet per tile, one flat frame per town |
| A pixel is an angle                        | At 1 km it covers 1.1 m from the street, 0.64 m from above (c)                                    | Finer detail is paid for and not seen            |
| The eye is sharper than a pixel            | 1 against 1.6 minutes of arc, 24-inch screen at 60 cm (c)                                         | Even a change of one pixel is faded              |
| A frame has 16.7 ms, 4 of them for scripts | The houses of one tile in the centre take 10 ms to build, 42 at worst (m)                         | A worker builds, never the main thread           |
| 700 draw calls, 4.0 M triangles            | Ground and houses alone need up to 322 and 4.0 M today (c)                                        | Far tiles are coarser and fewer                  |
| 25 MB of download                          | The map is 11 MB (m)                                                                              | What is near loads first                         |
| The Earth's land has 2.5 billion tiles (c) | A frame can afford some dozens of shader programs (a)                                             | A place is data; only a part is code             |

## The pattern

The Earth is a tree of tiles. Each tile is a flat sheet of metres that knows its exact place. The error in pixels picks
the level. A worker turns a file into plain arrays. The coarse tile stays until the finer ones are on the card.

**Address.** Take a square of 360 x 360 degrees that starts at 180° west and 90° north. Cut it in four, again and again.
Each cut adds a digit: 0 north-west, 1 north-east, 2 south-west, 3 south-east. The digits are the tile's name. Its first
digits name the tiles above it.

- A leaf, the finest tile, has 17 digits: 204 x 305 m in Munich (c), about 60 houses in the centre (m). Marienplatz lies
  in `10023202221112112`. These are the tiles of the published grid WorldCRS84Quad, level 16.
- With one digit less, the houses of a tile in the centre take 53 ms and 1.9 MB (m). With one more, the centre has 280
  tiles instead of 77 (c).
- The leaf is the one unit for everything: loading, an agent's job, later a server's region. All tiles inside a tile are
  one range of whole numbers, so a plain database index finds them.

**Three frames.** Every number belongs to exactly one.

| Frame | What it counts                                                               | Who uses it                                        |
| ----- | ---------------------------------------------------------------------------- | -------------------------------------------------- |
| Earth | Longitude, latitude, metres above the sea, in 64 bits                        | Names, map sources, the bake                       |
| Town  | Metres east (x), up (y) and south (z) of one hand-picked point; good to 8 km | Film, camera, people, traffic, patterns in shaders |
| Tile  | The same, from the tile's own middle at its real height                      | Files and corners                                  |

- Munich's town point is Marienplatz, and the scene is the town's frame, as today. Film keys and kept versions stay valid.
- One function gives the matrix from tile to town. It only turns and moves. Neighbours meet within 0.01 mm (c).
- `city/geo.ts` is not quite true: 0.19 m off at the edge of the centre, 1.4 m at the map's corner (c). We fix it once,
  now, before more places are typed in by hand.
- Shaders get their place only from the engine: `vCity`, `vUpward`, `vEye`. They never use `modelMatrix` or
  `cameraPosition`. Then the scene's zero can move later, and only one file changes.

**What a tile owns.** Ground is cut along the tile's straight edges. An edge belongs to the map, not to a tile: both
sides end on the same points. A house is never cut. It belongs to the tile of its middle and may hang over; 17.6 % do, by
129 m at most (m). A coarse tile owns exactly what its four children own. Everything from the map keeps the map's own id.
Seeds come from that id, never from a position in a list.

**Levels.** A tile gives way to its four children when its error would cover more than one pixel.

| Digits | Size in Munich | Error (a) | Used beyond, street / above (c) | Left out                                   |
| ------ | -------------- | --------- | ------------------------------- | ------------------------------------------ |
| 17     | 204 x 305 m    | 0         | 0                               | Nothing                                    |
| 16     | 408 x 611 m    | 0.35 m    | 315 / 550 m                     | Kerb steps, cornices                       |
| 15     | 816 x 1,222 m  | 1.2 m     | 1,080 / 1,880 m                 | Dormers, small bends in outlines and roofs |

- In 400 views from street to skyline at most 42 tiles are in view. With all four shadow maps, ground and houses need at
  most 182 calls and 1.73 M triangles (c). Today it is 322 and 4.0 M.
- A shadow map takes the coarsest level whose error is smaller than one of its own pixels.
- Old and new level swap over 0.3 s in complementary dots, so no pixel is drawn twice or missed.
- Drawing starts at a tenth of the free height below the eye, at least 0.3 m. Today it is always 0.3 m, and at 2,400 m
  the card cannot tell depths apart that differ by less than 1.1 m (c).

**Life of a tile.** Wanted, fetched, built, waiting, on the card, shown, resting, dropped.

- What is coarse loads first and stays, so there is never a hole. For houses that became one file with all of Munich,
  0.41 MB packed and 7.0 MB on the card (m), instead of 40 tiles of level 15 with 4 MB (c).
- three.js sends a mesh to the card when it first comes into view (m). A quick turn would send about 50 tiles in one
  frame (c). So the engine sends them itself, at most 1 MB or one sheet a frame.
- A dive from skyline to street needs 160 tiles: 12 MB of download, 161 MB onto the card, 2.6 s at that pace (c). Until
  then the city is coarser, never broken.

**Time.** The world is a function of place and time. Whoever jumps to a second sees the same as someone who waited for it.
`dt` moves the camera and smooths the picture, nothing else. So what nobody has touched needs no server later.

| Budget                                | Most                                | Today                                                      |
| ------------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| Leaf, ground and houses               | 32,000 triangles                    | 12,300 in the middle, 38,900 at most; one tile is over (m) |
| Tile of level 15                      | 12,000 for houses, 6,000 for ground | 37,400 and 25,200 (m)                                      |
| One sheet, which is one mesh          | 2 MB on the card                    | 1.2 MB in a leaf (m)                                       |
| Geometry on the card                  | 256 MB                              | 109 MB at once with tiles (c)                              |
| Main thread for loading               | 2 ms a frame, never above 8         | All houses at once: 1.1 s (m)                              |
| New programs or textures while moving | 0                                   |                                                            |

## The contract

Written before anything of it was built. What parts sign today is `engine/stream/contract.ts`: `Sheet` is much the same,
`TilePart` became `Part` there, and the choice of tiles is made by weight under a lid and not by triangles.

```ts
// city/tile.ts: pure, no three.js
export type TileId = string; // one digit 0-3 per level, 17 for a leaf
export type Place = { lon: number; lat: number; h: number }; // WGS84 degrees, metres above the sea
export type ThingId = string; // from the map's own id: 16 hex digits, unique within a tile
export type TileHead = {
	id: TileId;
	h: number; // height of its zero above the sea
	box: [number, number, number, number, number, number]; // all it owns, low and high corner, tile metres
	error: number; // metres its shape may be wrong, measured by the bake
	triangles: number;
	file: { url: string; size: number; from?: number }; // named by its content; `from` lets tiles share a file later
};
/** The same eye gives the same tiles. `k` = lines of the picture / (2 tan(fov / 2)). */
export type Choose = (
	tiles: ReadonlyMap<TileId, TileHead>,
	eye: readonly number[],
	k: number,
	pixels: number
) => TileId[];

// engine/part.ts: a part that stands still. Parts that move stay as they are.
export type Sheet = {
	skin: string;
	corners: Record<string, { data: ArrayBufferView; size: 1 | 2 | 3 | 4; unit?: boolean }>;
	index: Uint16Array | Uint32Array;
	casts: boolean;
};
export type Facts = { height(x: number, z: number): number; without: ReadonlySet<ThingId> }; // in tile metres
export type TilePart = {
	kind: 'tiles';
	layer: Layer;
	/** In a worker. Same input, same bytes: no three.js, page, clock, chance or other tile. */
	build(tile: TileHead, data: Arrays, facts: Facts): Sheet[];
	/** Once, at the opening: materials and textures for all tiles and levels. */
	dress(kit: Kit): { skins: Record<string, Material>; update(frame: Frame): void; dispose(): void };
};

// versions/<part>/<name>/version.json
export type Version = {
	part: keyof Mix;
	name: string;
	at: string;
	says: string;
	broke?: string;
	code: string; // hash of its one sealed script; a version of a place names a script that exists
	tiles?: TileHead[]; // all tiles, or only the few it is about
	takes?: ThingId[]; // things it stands in for, as a landmark does for a plain house
};
/** `mix` as today. In `places` the longest name that has an answer wins. */
export type Config = { mix: Mix; places?: Record<TileId, Mix> };
```

## How agents contribute

- **Improve a part:** code, materials, textures. Windows, paving, trees. Few agents, and it works everywhere.
- **Improve a place:** data for one tile and one part, with no script, shader or texture of its own. Any number of agents,
  and the frame does not get slower.
- A version is a new folder. Nobody edits a shared list. One small file per tile and part says what is live; the lists
  are built from these files.
- A kept version is one sealed script and its data. It never changes. So three.js stays at r188 while it must play.
- Two agents on the same place make two versions, and the config points at one. Their work is never merged.
- Name a house by its id and a spot by metres in its tile. The gate measures what a version costs; its author does not.

## Built now

- The names of the tiles (`city/tile.ts`), and the houses of all Munich in tiles of 16 digits, 409 x 611 m, with one far
  level for the whole town (`bake/tiles`, `engine/stream/houses`). A leaf of 17 digits had been planned: the bigger
  tile is a quarter as many files (200 now, m), and a worker takes the time it needs to build one off the picture.
- Houses that something else stands in the place of are a tile of their own, `<tile>-<number>`.
- What is chosen is decided by bytes and not by triangles: a phone closes a page for its memory long before its
  card is too slow.
- Places that stand in one spot come and go through the same door. Films and computers still get the whole town at once.

## Nature

Most land is not city, so most of a true Earth is nature. It needs no second pattern: a forest tile is a tile like any
other. What differs is where its content comes from. The first of these that knows a thing wins, and every tile says
which one it was, so a guess is never passed off as a fact.

| Source              | What it knows                                                    | For the whole Earth                                        |
| ------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------- |
| Mapped by people    | Single trees, woods, streams, paths, cliffs                      | Overture, mostly OpenStreetMap; dense here, thin elsewhere |
| Measured from above | Height of the land, 30 m; land cover, 10 m; height of trees, 1 m | Copernicus GLO-30, ESA WorldCover, Meta and WRI            |
| Grown by rule       | Which plant, how old, what lies under it                         | From height, slope, water, climate and the tile's own seed |
| Corrected by people | Whatever the others got wrong                                    | As in OpenStreetMap: whoever knows the place               |

The map of tree heights, tried on Munich (Meta and World Resources Institute, version 2, CC BY 4.0, 0.8 m per pixel
here): it sees trees on 92 % of the mapped woods, and within 4 m of 79 % of the trees that people mapped one by one, where
chance alone gives 47 %. It also sees trees on 12 % of the houses' area, so houses are cut out first. That leaves 50,583
tree tops of 4 m and more (all m), against 27,521 trees whose places we guess today. It is an AI's reading of satellite
pictures and may be years old, so a tree that a person mapped always wins.

Built now: only what lies inside the map, which is parks, avenues and the Isar. First use: guessed trees move to the places
this map shows.

## After the base: raising a city

The base is the city exactly as it is. Only when it is true do its citizens raise it, upgrade by upgrade, towards the
best it could be. Then the next city begins. Nothing of this is built before the base stands.

- An upgrade is a version of a place, like any other: a folder, a tile, a part. So today and every proposed tomorrow
  stand beside each other, and a config shows any mix of them live.
- It says what it needs first, what it changes, and which real proposal or built example it rests on.
- What it gains is measured in the twin by one shared rule, never typed in by its author: shade at noon in July, sun on
  roofs, open water, room to walk, quiet.
- The most a city can reach also comes from its base, so every city with a map has a measure of its own from the start.
- On screen a tomorrow is always marked as one possible Munich.

First try, for the 1.9 x 1.9 km of the centre: 186 ha of roof, 116 ha of it with at least nine tenths of the sun a flat
roof gets (c). With panels on 30 % of those, about 68 GWh a year (c; 1,150 kWh of sun per square metre, panels of 20 %
and 15 % loss are assumed; neighbours' shadows and protected roofs are not counted yet).

Who decides, and what owning means, is not a matter for this file and is still open.

## What waits

- Levels above 15, orbit, joined columns north of 67.5°, a scene zero that moves, a second town, styles per region.
- Ground, water, trees, lamps, people and traffic by tile: next, see STREAMING.md. One draw call for many tiles, needed
  only above 400 calls.
- Players, servers and a clock that all visitors share. Shaders then get the seconds within the hour, because in 32 bits
  the seconds since 1970 move in steps of 128 (c).
- A store outside git. A full set of tiles is about 20 MB (c), and GitHub Pages holds 1 GB.
- To check on a real card first: 1 MB goes up in 1 ms (a), and level 15 can be this simple without looking wrong (a).
