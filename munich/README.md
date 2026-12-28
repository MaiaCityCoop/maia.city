# Munich in 3D

Central Munich inside the Altstadtring, built from open map data and drawn live with three.js.
Everything about it lives in this folder; the app has two thin routes on top of it.

| Route           | What it is                                                                    |
| --------------- | ----------------------------------------------------------------------------- |
| `/munich`       | The free city: one zoom from the skyline to the street, hour, season, weather |
| `/munich-story` | The series: Maia tells how she builds it, filmed live by the same engine      |

[PLANET.md](PLANET.md) says how one pattern carries this city now and a whole Earth later.
[STREAMING.md](STREAMING.md) says how a phone gets all of it without a loading step: one limit, and
what is near comes while what is behind goes.

## Folders

| Folder      | What is in it                                                                    |
| ----------- | -------------------------------------------------------------------------------- |
| `bake/`     | Map download and the bake into `assets/`; the same map gives the same city       |
| `city/`     | What bake, engine and gates share: coordinates, file format, terrain, outlines   |
| `engine/`   | The drawing: `City` holds the parts, `Frame` is all they share                   |
| `film/`     | The series as data: episodes, shots, cues; and the capture tool                  |
| `versions/` | Kept versions of every part, broken ones included; a shot mixes any of them live |
| `ui/`       | Controls and players, plain DOM, used by the routes and the stand-alone page     |
| `gates/`    | What must hold, measured against outside facts                                   |
| `page/`     | The same two views as one stand-alone page                                       |

## Commands

```bash
bun run munich:map                                 # download the map and bake it
bun munich/bake/people/index.ts                    # bake the measured body of the people
bun munich/bake/lines/index.ts                     # bake the timetables in .cache/lines
bun munich/bake/tiles/index.ts                     # the houses in tiles, after the map changed
bun munich/bake/sketch.ts                          # the ground of the first picture, after them
bun run munich:types && bun run munich:gates       # types and gates
bun run munich:shots shots 1280 marienplatz-low@8  # a still at a second of a shot
bun run munich:page out                            # the stand-alone page
bun munich/film/thumbs.ts out                      # a phone's controls, tried with real touches
bun munich/film/visit.ts out phone                 # a whole visit with a phone, weighed on the way
bun munich/film/weight/count.ts light parts        # what a phone's graphics card has to hold
bun munich/bake/materials/grown/small.ts           # the phone's surfaces, after grown.bin changed
```

On a phone the left thumb walks with the stick and farther out it runs; every other finger looks
around, and a tap does what the button on the right says. Two fingers pinch from the eyes to the
skyline and back; from above one finger moves the city, two turn and tip it, two taps land.
`ui/move/hands.ts` reads the fingers, `engine/move/grip.ts` and `flight.ts` move the eye,
`gates/thumbs.test.ts` holds both.

A phone opens a lighter city by itself: `engine/render/carry.ts` says how large its pictures may be,
`gates/weight.test.ts` how much all of it may weigh. No browser and no graphics card is needed to
count; how fast a real phone draws it, only a real phone can tell.

Its screen has four times as many pixels as it can draw in time. So each frame looks a part of a pixel
beside the last one, and the screen's own picture is gathered from many of them
(`engine/render/gather/`). `engine/governor.ts` says how many are drawn and shown, for whom
(`WAYS.phone.shown`: without it nothing is gathered), `gates/gather-bytes.test.ts` what they weigh.

## The film

An episode runs two to three minutes and says what Maia loses if it fails. Its questions are data
(`loops`): one line opens a question, a later line closes it. `gates/story.test.ts` fails when a
moment passes with none open, and the last one is carried into the next episode. A shot is a camera
path in metres from Marienplatz plus the hour, season, weather and the layers that existed when it
was made. A cue is one line of narration. Its `voice` field is kept for a later voice-over; nothing plays it
yet.

`film/log.ts` lists every step and failure of the build, told or not. A new version that is not in it
fails `gates/log.test.ts`, and so does an entry that claims an episode which does not show it.

## Kept versions

`versions/keep.ts` copies one version of one part out of history for good: its code, everything that
code imports, and its map data. `versions/index.ts` lists them. A shot names the ones it wants and
may change them while it runs:

```ts
mix: { blocks: 'torn', trees: 'balls' },                       // the rest is the newest
changes: [{ at: 12, wipe: 4, mix: { blocks: 'plain' } }]       // wiped in over four seconds
```

A kept file is never edited again; `versions/lock.json` holds its fingerprint and a gate compares.

## Data

- Buildings, streets, trees and land: [Overture Maps](https://overturemaps.org) 2026-12-16.0, which
  is mostly © OpenStreetMap contributors, under the [ODbL](https://opendatacommons.org/licenses/odbl/).
  Both views must name OpenStreetMap.
- Terrain: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS.
- Timetables: U-Bahn, trams and city buses © Münchner Verkehrsgesellschaft (MVG), regional buses
  © Münchner Verkehrs- und Tarifverbund (MVV), S-Bahn from [gtfs.de](https://gtfs.de) out of DELFI
  data; all three under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed: laid on
  the mapped tracks and streets. `bake/lines/sources.ts` tells the day read from each,
  `bake/lines/december.ts` what changed on 13 December 2026. When a new file arrives:
  `bun munich/bake/lines/index.ts`, then `bun munich/bake/under/index.ts times`.

- People: the shape of head, hands, arms and legs comes from the measured body of
  [MakeHuman](http://www.makehumancommunity.org) (base mesh hm08 and its targets), [CC0
1.0](https://creativecommons.org/publicdomain/zero/1.0/), as packed in the Python wheel
  `anny-0.6.2` (sha256 `bad70bdc…7b8d2`, whole in `bake/people/wheel.ts`). Taken: the net of the
  body, the shape files of face and body that `bake/people/recipes.ts` names, the list of mirrored
  points and of groups, the skin weights of the standard rig, and some movements of the face.
  Nothing else of that wheel is read, and nothing in it is run. Changed: brought to 1.76 m with
  hanging arms and half bent fingers, thinned to three nets, 48 ways to differ made of many files, and all
  that clothes cover left out; of the covered body the file holds only a smooth hull for cutting
  cloth. It is the one shape in the city that code did not grow, allowed by its owner;
  `gates/families.test.ts` refuses every other. `bun munich/bake/people/index.ts` makes
  `assets/people.bin` anew, always with the same bytes. Skin, hair, clothes and movement stay
  grown. `?people=measured` or `?people=grown` in the address says which body is shown;
  `engine/people/measured/switch.ts` says what is shown without it.

9,157 of the 22,364 buildings have no mapped height; they take the middle height of their neighbours.
