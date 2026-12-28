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
5. Films, kept versions, tools and computers have none of this. They get the whole city at once, as before.

## Who does what

| File                       | Job                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `contract.ts`              | What a part gives: tiles with their weights, kinds with their reach, `build`        |
| `budget.ts`                | The one table of the lid, the places that come and go, and what is still bound      |
| `wishes.ts`, `keeper.ts`   | What is wanted from here, what fits, what goes first; no three.js                   |
| `send.ts`, `around.ts`     | A megabyte a frame to the card; what only stands around the eye                     |
| `builders.ts`, `worker.ts` | One worker for all parts                                                            |
| `sites.ts`, `owned.ts`     | A place in one spot: built by the page, in slices, with its ordinary code           |
| `open.ts`                  | Puts all of it into a city                                                          |
| `../standing.ts`           | Lets a part join a running city and leave it: walking, sounds, offers, solid bodies |

## The lid

| What                          | Card, MB | Arrays, MB | Weighed at most (m) |
| ----------------------------- | -------- | ---------- | ------------------- |
| All that streams (`POT`)      | 38       | 16         |                     |
| Near houses with their relief | 28       | 0          | 27.9                |
| Hedges, beds, twigs, flowers  | 2        | 0          | 1.6 (c)             |
| Beer garden and temple hill   | 13       | 12         | 11.7 and 10.1       |
| Friedensengel and Muffatwerk  | 2        | 3          | 1.8 and 1.6         |
| Park furniture by the Isar    | 2        | 4          | 1.8 and 2.8         |
| Sports ground on a roof       | 1        | 4          | 0.8 and 1.4         |

Near the garden the houses give way to it, the farthest first. The far houses of all Munich stand outside the lid,
because they never go. So does everything in `BOUND`, which is still built once around the point where the page opened.

A tile's weight comes from the bake. A place cannot know its own, so it says the most it will ever be, and
`gates/stream-sites.test.ts` weighs it. **The lid believes these numbers.** A wrong one is a closed page.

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

## Moving a part over

**All over the city** (ground):

1. Bake its tiles beside the houses (`bake/tiles`), each kind with its bytes.
2. Write a builder that turns a file into `Sheet[]`, and add it to `builders.ts`. No three.js, page, clock or chance in
   it: the same input gives the same bytes.
3. Sign `Part`, with a far level that always stands, and `most` as its own share of the pot.
4. Add it in `open.ts` and give it a line in `budget.ts`. Raise `POT` by what it held for good before, or by less.
5. Take its name out of `BOUND`. When `BOUND` is empty, the page never opens anew.

**In one place** (stadium, fair, station): one line in `SITES`, and one in `COMES` if it draws nothing of itself from
1,200 m, for whatever stands unseen takes room from the houses. Its ordinary builder is used, so three things must be
true of that first:

- It is a generator that yields every few milliseconds, its people included. The page waits for each piece.
- `dispose()` gives back everything, and a second visit leaves nothing more than the first. A model that is moulded
  anew lies on the shelf of bodies twice: ask `people/shelved.ts` for it.
- What it shares with others (surfaces, bodies, stone) is given back and not thrown away.

Materials and shaders are taken care of for you (`owned.ts`): most parts forget to throw them away, and one forgotten
shader kept a megabyte of the garden alive after every visit.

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

- Six parts are still bound to the opening (`BOUND`): 850 m from there the page opens anew.
- Eleven places are not in `SITES` yet. Where one is missing the page still offers to load it.
- Two places are built in pieces longer than a frame: up to 260 ms for the garden with its guests and 440 ms for the
  angel's stone (m, on a machine shared with five others). One feels that as a jerk on the way there, about ten times.
  They have to be moulded in the worker.
- The garden's first visit leaves 0.7 MB on the card and about 6 MB in the page for good (m): things for the shelf of
  bodies, and how its guests sit. After that nine visits in a row added nothing.
- At the lake nothing streams yet: a page that opens there is built as before.
