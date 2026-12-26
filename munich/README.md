# Munich in 3D

Central Munich inside the Altstadtring, built from open map data and drawn live with three.js.
Everything about it lives in this folder; the app has two thin routes on top of it.

| Route           | What it is                                                                    |
| --------------- | ----------------------------------------------------------------------------- |
| `/munich`       | The free city: one zoom from the skyline to the street, hour, season, weather |
| `/munich-story` | The series: Maia tells how she builds it, filmed live by the same engine      |

## Folders

| Folder    | What is in it                                                                  |
| --------- | ------------------------------------------------------------------------------ |
| `bake/`   | Map download and the bake into `assets/`; the same map gives the same city     |
| `city/`   | What bake, engine and gates share: coordinates, file format, terrain, outlines |
| `engine/` | The drawing: `City` holds the parts, `Frame` is all they share                 |
| `film/`   | The series as data: episodes, shots, cues; and the capture tool                |
| `ui/`     | Controls and players, plain DOM, used by the routes and the stand-alone page   |
| `gates/`  | What must hold, measured against outside facts                                 |
| `page/`   | The same two views as one stand-alone page                                     |

## Commands

```bash
bun run munich:map                                 # download the map and bake it
bun run munich:gates                               # types and gates
bun run munich:shots shots 1280 marienplatz-low@8  # a still at a second of a shot
bun run munich:page out                            # the stand-alone page
```

## The film

An episode runs two to three minutes and says what Maia loses if it fails. Its questions are data
(`loops`): one line opens a question, a later line closes it. `gates/story.test.ts` fails when a
moment passes with none open, and the last one is carried into the next episode. A shot is a camera
path in metres from Marienplatz plus the hour, season, weather and the layers that existed when it
was made. A cue is one line of narration. Its `voice` field is kept for a later voice-over; nothing plays it
yet.

## Data

- Buildings, streets, trees and land: [Overture Maps](https://overturemaps.org) 2026-12-16.0, which
  is mostly © OpenStreetMap contributors, under the [ODbL](https://opendatacommons.org/licenses/odbl/).
  Both views must name OpenStreetMap.
- Terrain: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS.

9,157 of the 22,364 buildings have no mapped height; they take the middle height of their neighbours.
