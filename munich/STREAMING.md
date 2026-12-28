# One city without a loading step

How a phone's Munich comes and goes with the eye. The code is `engine/stream/`. Why the map is cut like this is in
[PLANET.md](PLANET.md).

Numbers are marked: **m** measured on 27 December 2026 in Bun on the paper card (`film/weight/card.ts`), **c**
calculated, **a** assumed. No real phone has told us its limit or its speed yet.

## What holds

1. The page opens once. A coarse whole city is there first, and what is near gets fine, the nearest first.
2. There is one lid, in two numbers: bytes on the card, and bytes of arrays in the page. Nothing is asked for before
   there is room for it.
3. The coarse thing stands until all of the fine one is on the card. Both change places in one frame.
4. What goes, goes entirely: card, arrays, listeners, solid bodies, full-screen steps.
5. Films, kept versions and tools have none of this. They get the whole city at once, as before. A computer gets it at
   once too, but its page begins with the same first picture.
6. Nobody waits. There is no loading screen, no button for loading and no card that asks for patience.

## Who does what

| File                         | Job                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| `contract.ts`                | What a part gives: tiles with their weights, kinds with their reach, `build`        |
| `budget.ts`                  | The one table of the lid, the places that come and go, and what is still bound      |
| `wishes.ts`, `keeper.ts`     | What is wanted from here, what fits, what goes first; no three.js                   |
| `send.ts`, `around.ts`       | A megabyte a frame to the card; what only stands around the eye                     |
| `builders.ts`, `worker.ts`   | One worker for all parts                                                            |
| `sites.ts`, `owned.ts`       | A place in one spot: built by the page, in slices, with its ordinary code           |
| `../parcel.ts`, `parcels.ts` | A place too heavy for one piece, as several: the lake, both walks and the wave      |
| `pieces.ts`                  | What a heavy place falls into, each piece with a weight, a reach and a season       |
| `asked.ts`                   | A builder on the page that waits for something out of the worker                    |
| `../afar/`                   | What of the places is seen from afar and stands for good                            |
| `../sculptor.ts`             | What of the places the worker moulds: the match, the Bavaria                        |
| `open.ts`                    | Puts all of it into a city                                                          |
| `ground/`                    | Paving, lawns and kerbs near the eye; one coarse ground of the whole city           |
| `water/`                     | Rivers near the eye, what they answer, and what is asked about them from far away   |
| `land/`                      | The height of the land for everybody, all the time                                  |
| `stone/`                     | Moulded buildings of any set: all of them from afar for good, the small parts near  |
| `riverside/`                 | The first such set: bridges and buildings by the water, and the streets upon them   |
| `landmarks/`                 | The second set: 43 famous buildings, and the ways through their arches              |
| `early/`                     | The first picture, in which one can move                                            |
| `lost.ts`                    | What did not come: later again, or gone for good                                    |
| `../standing.ts`             | Lets a part join a running city and leave it: walking, sounds, offers, solid bodies |

## The lid

| What                          | Card, MB | Arrays, MB | Weighed at most (m) |
| ----------------------------- | -------- | ---------- | ------------------- |
| All that streams (`POT`)      | 102.5    | 60.5       |                     |
| Near houses with their relief | 28       | 0          | 27.9                |
| Hedges, beds, twigs, flowers  | 2        | 0          | 1.6 (c)             |
| Ground with its kerbs         | 8        | 5.6        | 7.6 and 5.5         |
| Walls and cells of the rivers | 2        | 3.2        | 1.8 and 3.1         |
| Small parts by the water      | 15       | 5.7        | 13.8 and 5.6 (c)    |
| Small parts of the landmarks  | the same | the same   | 14.9 and 5.2 (c)    |
| Beer garden and temple hill   | 13       | 12         | 11.7 and 10.1       |
| Friedensengel and Muffatwerk  | 2        | 3          | 1.8 and 1.6         |
| Park furniture by the Isar    | 2        | 4          | 1.8 and 2.8         |
| Sports ground on a roof       | 1        | 4          | 0.8 and 1.4         |
| Lake, in five pieces          | 44       | 22         | LAKE                |
| Eisbach wave and its people   | 21       | 9          | WAVE                |
| Isar walk, north              | 25       | 14         | NORTH               |
| Isar walk, south              | 19       | 14         | SOUTH               |

Near the garden the houses give way to it, the farthest first. The far houses of all Munich stand outside the lid,
because they never go. So do the coarse ground (4.2 MB) and the pictures of the rivers: 5.8 MB for 420 squares, on the
card only while there is water within reach.

## Trees and street furniture

They hardly come and go at all: written down in a few bytes each, all of them fit, and what is known everywhere is never
missing anywhere. `growing.ts` joins both to the city.

| What                                 | How many | File, kB | Card, MB  | Page, MB | How                                 |
| ------------------------------------ | -------- | -------- | --------- | -------- | ----------------------------------- |
| Trees and shrubs (`green/`)          | 71,600   | 506      | 1.1       | 1.0      | one list, for good; a card for each |
| Their 14 models, leaves and pictures |          |          | 17        | 0        | grown by the worker, shared by all  |
| Hedges and beds, by tile             | 1,213    | 240      | up to 1.3 | 0        | part `green`, reach 1.1 and 1.6 km  |
| Twigs and flowers on them            | 391,741  |          | up to 0.3 | 0        | `around`, 48 m                      |
| Lamps, benches, signs … (`street/`)  | 9,622    | 96       | 1.4       | 0.1      | one list, for good                  |

- **Shared shapes** belong to one object (`Green`, `Furniture`) as long as it stands. A new season writes other leaves
  into the same place on the card, one model a frame.
- **A place that plants or furnishes itself** has a bit in both lists (`whose`). `replace(name, there)` takes what the map
  has there out of the picture and out of the way in the same frame, and brings it back.
- **Bodies** are made around the eye, and wherever else somebody asks for room (`nearby.ts`): trunks and furniture out of
  the lists, hedges with their tile, crowns when somebody flies.
- After a change of the map or of one of the four places in `bake/tiles/green/map.ts` (`CLEARS`) bake again:
  `bun munich/bake/tiles/green/index.ts` and `bun munich/bake/tiles/street/index.ts`. Two gates (`stream-beds`,
  `stream-street`) go red if somebody forgets.

## Bridges and other buildings of stone

Moulding a bridge takes a computer 10 to 250 ms and the Deutsches Museum 740 ms (m), and cutting out its bodies as long
again. So the bake moulds them, with the very code the whole city uses, and a phone reads the result: one file for all
of a set as it looks from afar, one for every building with its small parts and its bodies, and one for what is not of
stone.

| `riverside`                                          | Files, kB | Card, MB   | Page, MB   | When         |
| ---------------------------------------------------- | --------- | ---------- | ---------- | ------------ |
| All 24 from afar (`far.bin`)                         | 504       | 4.3        | 0          | for good     |
| Streets, water on the weir, temple hill (`upon.bin`) | 152       | 1.0        | 0          | for good     |
| Small parts and bodies of one building               | 24 to 755 | 0.1 to 7.4 | 0.1 to 2.3 | near, + 40 m |

- **Water never lies under a street that is missing.** The far shapes and the streets upon the bridges are on the card
  before the first tile of a river is asked for, and they never go. So nobody has to wait for anybody.
- **Small parts** show where the whole city shows them (`landmarks/detail.ts`), and in the frame they show the far shape
  goes. Until they have come the far shape stays.
- **Bodies** come with the small parts, their grid built in the worker. Until then the outline of the map stands
  for a house, and a bridge has its deck and its railings (`solid/register.ts`), which are known everywhere.
- **Decks** are arithmetic (`riverside/decks.ts`): the height of a street on a bridge is known everywhere and always, for
  people, trams, bicycles and cars out of sight, too.
- After a change of a bridge, of a house by the water or of a tool they are moulded with, bake again:
  `bun munich/bake/tiles/stone/index.ts` (about a minute). `gates/stream-stone.test.ts` compares every corner with the
  whole city and goes red if somebody forgets.
- **The page's own work** is 12 to 50 ms for all 24 at the opening, in 31 pieces, and at most 0.3 ms a frame when one
  comes near (m, Bun). The worker reads the files, builds the grids and paints the pictures of the stones.
- **Hand out nothing from the function that fetched** (`stonesOf` in `stone/index.ts`). On an iPhone's engine a function
  made inside a generator keeps all that this generator was given: that was 19 MB of lists the card had already.

**Another set** (landmarks): a list of blocks in `bake/tiles/stone/<set>.ts`, its name in `SETS` there and in `STONES` in
`budget.ts`, a line in the table of the lid, and `openStone` in a file of its own like `riverside/index.ts`.

### The famous buildings

| `landmarks`                              | How many | Files, kB | Card, MB   | Page, MB   | When         |
| ---------------------------------------- | -------- | --------- | ---------- | ---------- | ------------ |
| Every building from afar                 | 43       | 768       | 5.6        | 0          | for good     |
| Small parts and bodies, for one building | 43       | 22 to 508 | 0.1 to 4.2 | 0.0 to 1.0 | near, + 40 m |

- **Every skyline is whole**, wherever the page opened: the towers come with the first picture, together with the houses,
  and the plain houses whose place they take rest from then on. The smallest city (`bare`) has them now, too.
- **One line in the lid for both sets.** Marienplatz and the museum are 1,000 m apart: nowhere is there much of both, and
  the gate looks at every 40 m of the city, on foot and from the air, for whoever runs. On a bicycle at 14 m/s the last
  building of a row comes a moment later (16.0 MB).
- Moulding all of them takes a computer 3.7 s and cutting out the bodies 7.7 s (m): up to 270 and 520 ms for one. Reading
  one out of its file takes the worker 2 to 89 ms and the page less than 1 ms, in pieces of half a millisecond (m).
- The arches in the outlines (`landmarks/passages.ts`) are opened once, in 1,600 small steps, for everybody who asks later.

A tile's weight comes from the bake. A place cannot know its own, so it says the most it will ever be, and
`gates/stream-sites.test.ts` weighs it. **The lid believes these numbers.** A wrong one is a closed page.

## The walks along the Isar

Both are laid out over kilometres at once, so they cannot be cut into tiles like the rest.

- **South.** It is built only when the page opened within 520 m of it, and only then is anything fetched for it: the
  ground and the river in the 67 files that lie within 335 m of its course, 2.9 MB (m). The ground's lists, 2.4 MB, go
  as soon as the walk is laid on them. The river's stay, 3.5 MB, and whoever comes back gets the same ones. If a file
  does not come, all of them are asked for again after four seconds.
- **North.** The whole map shapes its land and plants its trees while the page opens. Where the walk is not built its
  land goes again once the city stands, and `land/` alone says how high everybody is, to half a millimetre. Whoever lets
  this walk come later has to name it in `comes`: then its land stays.

## The opening

1. `ui/open.ts` makes a `First` (`early/index.ts`) on the canvas. It is a `Stage` (`../stage.ts`): renderer, camera,
   light, picture. The sky is drawn at once.
2. It fetches three files, the heights, `assets/early.bin` and the far houses of all Munich, and the near houses around
   the eye. Then one can move, with `early/walker.ts`: the same mover, stick, zoom and menu as later.
3. Only now `ui/views.ts` is fetched, the script of everything else. `new City(first)` builds the whole city on the same
   stage. Files come one after the other (`early/line.ts`), so the tiles around the eye are never behind them.
4. Each part takes the place of the early one in the frame that shows it. `ui/explore.ts` takes over the controls with
   the finger still on the stick.

Whoever moves has the picture: what is built gets 4 ms of a frame then, and more only while nobody moves
(`stirs` in `../render/arrival.ts`). One line at the edge says what is still coming (`ui/coming.ts`).

**The ground of the first picture** is one small picture of all Munich, baked by `bake/sketch.ts`. Whoever has a better
one gives it to `First.open` as `lays` (`LaysFirst` in `early/land.ts`): a function from a file to an object, and
`dispose`. `early.bin` also says how high one stands, and that has to stay.

**What the first picture reaches by import, everybody waits for.** `gates/weight.test.ts` holds the first script under
0.45 MB, and script, land and the nine heaviest tiles together under 3 MB. Two things are therefore told to it later
by whoever knows them: what is solid (`../solid/all.ts`) and who sits in a tram (`../move/seated.ts`).

## The ladder

A phone that closes the page gets the same city in smaller numbers next time. They stand in `STEPS` (`budget.ts`).

| Step     | Lid  | Reach | Pixels for one of the page | Then                          |
| -------- | ---- | ----- | -------------------------- | ----------------------------- |
| `pocket` | 1    | 1     | 1.5                        | what a phone opens            |
| `soft`   | 1    | 1     | 1                          | it stood, and was closed      |
| `bare`   | 0.75 | 0.55  | 1                          | it was closed as it opened    |
| `plain`  | 0.75 | 0.55  | 0.8                        | the first picture and no more |

All of these are assumed, but for the reach of `bare`: with 0.75 it weighs 162 MB by the Isar, with 0.55 it is 156
(measured on the paper card). `bare` and `plain` also do without passers-by, cars and stops. Those are 63 MB on the card
(measured) which no lid holds yet: with them `bare` weighs 161 to 175 MB even under half the lid, and it may weigh 160.
A single place is in it only if it comes by itself.

## A page that lives long

- **A new release** takes the old tiles away, for their names change. A file that no host has is asked for once
  (`lost.ts`); the coarse houses stay there, and the page asks for a fresh one at the same spot, once, when nobody has
  moved for 20 s or somebody comes back to the tab (`ui/stay/fresh.ts`).
- **A net that drops** is no loss: asked again after 2 s, then ever later, and at once when it is back.
- **Behind another app** a phone may take the graphics card away. Whoever comes back finds the same spot, without a word.
- **A link** opened in the same tab leads there without a reload (`ui/link.ts`), and so does the menu once `BOUND` is
  empty. A place that comes by itself is not there yet for whoever asks to be taken to it from afar: one goes over it,
  and is set down as soon as it stands (`ui/sought.ts`).

## Moving a part over

**All over the city** (ground):

1. Bake its tiles beside the houses (`bake/tiles`), each kind with its bytes.
2. Write a builder that turns a file into `Sheet[]`, and add it to `builders.ts`. No three.js, page, clock or chance in
   it: the same input gives the same bytes.
3. Sign `Part`, with a far level that always stands, and `most` as its own share of the pot.
4. Add it in `open.ts` and give it a line in `budget.ts`. Raise `POT` by what it held for good before, or by less.
5. A place gets its line in `SITES`: from then on nobody has to open the page anew to see it. `BOUND` holds what is all
   over the city and still built once, around the point where the page opened. It is empty: keep it so.

The city takes in a `Member` (`move/offers.ts`): sign that, not `Part` alone. Whoever moves finds floors, traffic and
bodies in every part by the names of its fields. A private `street` or `bodies` of your own would be taken for one, and
nobody could take a step.

**In one place** (stadium, fair, station): one line in `SITES`, and one in `COMES` if it draws nothing of itself from
1,200 m, for whatever stands unseen takes room from the houses. Its ordinary builder is used, so these things must be
true of that first:

- It is a generator that yields every few milliseconds, its people included. The page waits for each piece. Inside it
  `kit.comes?.has('<name>')` says that somebody walks up to it: then all of it is made before it is shown. Everybody
  else keeps the way they have.
- `dispose()` gives back everything, and a second visit leaves nothing more than the first. A model that is moulded
  anew lies on the shelf of bodies twice: ask `people/shelved.ts` for it.
- Its people come dressed: `kit.now?.()` is the frame they are asked for in. Changing the clothes of thousands of them
  takes a tenth of a second, so on another day `places/dressing.ts` does it a hundred a frame.
- Bodies one bumps into are cut out of its shapes while it is built. Afterwards their corners lie on the card alone.
- What takes seconds and needs no page goes to the worker: a method in `sculptor.ts`, and
  `yield* asked(kit.asks?.method())` in the builder, which does it by itself if nothing comes.
- What it shares with others (surfaces, bodies, stone) is given back and not thrown away.

**A heavy place** gives `pieces` beside its builder (`PARTS` in `parts.ts`), each with a line in `PIECES`: none may need
more than 25 MB on the card and 25 MB of arrays. A piece says how near one has to be, on which other piece it stands
(`on`), when it is wanted at all (`when`: the fair in autumn, a tent if one is before its door), and where, if there are
several of its kind (`at`: twelve tents, of which one is built). What of it is seen from beyond its reach gets a simple
shape in `afar`, which gives way in the frame in which the piece is shown.

Materials and shaders are taken care of for you (`owned.ts`): most parts forget to throw them away, and one forgotten
shader kept a megabyte of the garden alive after every visit.

**In several pieces** (lake, walks, wave): the folder of the place lists its `Parcel`s (`lake/sites.ts`,
`isar/north/sites.ts`, `isar/sites.ts`, `eisbach/sites.ts`), and `parcels.ts` puts the lists together. A parcel says
itself what it weighs, in which box or along which spots it stands and how near one has to be. What else it may do:

- `gives`: the piece in whose stead the plain houses and the mapped plants and bodies of the place go. `only` splits that:
  the shore of the lake takes the place of all but the houses, the Seehaus that of the houses.
- `there`: told in the very frame in which it is seen or goes. The ground, the river and the meadow cut out what the
  piece brings by such a switch (`lake/seam.ts`, `isar/north/plan.ts`, `eisbach/seam.ts`) and never by building anew.
- Ground of its own (only the lake has some): `fetch` hands in the city's meadow, and `meadow.hosts(...)` asks what grows
  there aside, piece by piece. Told by `there`, the city's grass changes in one frame. A meadow of its own cost the lake
  2 MB on the card and 2 MB of arrays for the same blades.
- `fetch`: a file or something grown in the worker that has to be here before. `lake.bin` is fetched there and nowhere
  else.
- What one can do there (`joins` in `../move/offers.ts`): the boats, the board and the swimming come to whoever walks
  with the piece, and go with it.

**Only around the eye** (relief, blades of grass, people): `around` in the contract.

## What to measure

```bash
bun test munich/gates/stream-*.test.ts            # lid, no holes, no trace after two visits, same houses as the bake
bun munich/film/weight/count.ts pocket garden parts   # a whole phone city, part by part
```

- Longest frame of the keeper: `stream.keeper.worst`. Aim 4 ms.
- The most that was ever held: the same place. Never above `POT`.
- After two visits: bytes on the card, objects, rooms, listeners and full-screen steps, equal to before.

## Known limits

- Nothing is bound to the opening any more (`BOUND` is empty) and no place is missing, so the page never opens anew.
- `ground.bin` and `water.bin` are still fetched whole while a phone opens (7.8 MB), though ground and rivers are
  drawn from tiles: the northern Isar walk with its trees, the floor of the people, the street furniture and the tram
  rails of Giesing read them. Until then the tiles come on top: 6 MB by the Isar (m). Once these readers have files of
  their own, `readMap` can leave both out.
- Two places are built in pieces longer than a frame: up to 260 ms for the garden with its guests and 440 ms for the
  angel's stone (m, on a machine shared with five others). One feels that as a jerk on the way there, about ten times.
  They have to be moulded in the worker.
- The garden's first visit leaves 0.7 MB on the card and about 6 MB in the page for good (m): things for the shelf of
  bodies, and how its guests sit. After that nine visits in a row added nothing.
- **The rest of the city is still built in pieces that one feels while walking.** Of 4 ms a frame nothing can be kept
  when one piece is long: whoever moves 2.7 to 5.3 s in one go, traffic up to 2.9 s, landmarks 1.7 s, rivers 1.6 s,
  people 1.6 s, the first look at ground and meadow 1.4 s, trees 1.1 s, streets 0.8 s, and 0.6 s in `City.build` between
  the map and the ground (m, time of the thread, on a machine with four times as much running as it has cores). Each
  needs a `yield` every few milliseconds, or the worker. Until then the picture stands still about a dozen times.
- Trees, rivers, streets and people come minutes after the first step on a slow line: the whole city is still 20 MB for
  whoever stays, and it is not picked by where one looks.
- A walker of the first picture meets walls, but no trees, no furniture and nobody, and rivers and lake are only
  painted: one walks over them until the city has its water.
- Computers have the same first picture, but no tiles behind it: their city is built in one go and takes its place.
- Unknown until a real phone has shown it: whether the steps of the ladder are the right ones, how long its Safari takes
  for the first picture, and whether it tells of a page it has closed the way it is assumed here.
- The keeper itself was over 4 ms in 38 of 5,508 frames of that walk, 26 ms at most (m, by the clock, with three times
  as much running as the machine has cores). By the time of the thread alone it was 3.6 ms at most.
