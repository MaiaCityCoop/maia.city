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
| `pieces.ts`                | What a heavy place falls into, each piece with a weight, a reach and a season       |
| `asked.ts`                 | A builder on the page that waits for something out of the worker                    |
| `../places/afar/`          | What of the places is seen from afar and stands for good                            |
| `../places/sculptor.ts`    | What of the places the worker moulds: the match, the Bavaria                        |
| `open.ts`                  | Puts all of it into a city                                                          |
| `../standing.ts`           | Lets a part join a running city and leave it: walking, sounds, offers, solid bodies |

## The lid

| What                          | Card, MB | Arrays, MB | Weighed at most (m) |
| ----------------------------- | -------- | ---------- | ------------------- |
| All that streams (`POT`)      | 36       | 16         |                     |
| Near houses with their relief | 28       | 0          | 27.9                |
| Beer garden and temple hill   | 13       | 12         | 11.7 and 10.1       |
| Friedensengel and Muffatwerk  | 2        | 3          | 1.8 and 1.6         |
| Park furniture by the Isar    | 2        | 4          | 1.8 and 2.8         |
| Sports ground on a roof       | 1        | 4          | 0.8 and 1.4         |

Near the garden the houses give way to it, the farthest first. The far houses of all Munich stand outside the lid,
because they never go. So does everything in `BOUND`, which is still built once around the point where the page opened.

A tile's weight comes from the bake. A place cannot know its own, so it says the most it will ever be, and
`gates/stream-sites.test.ts` weighs it. **The lid believes these numbers.** A wrong one is a closed page.

A whole phone city, opened west of the English Garden, then four times on foot to the beer garden and back (m): 217 MB on
the card in the garden and 202 at home every time, 164 and 159 MB of arrays, 95 shaders and 78. At most 25 MB were under
the lid.

## Moving a part over

**All over the city** (ground, trees, street furniture):

1. Bake its tiles beside the houses (`bake/tiles`), each kind with its bytes.
2. Write a builder that turns a file into `Sheet[]`, and add it to `builders.ts`. No three.js, page, clock or chance in
   it: the same input gives the same bytes.
3. Sign `Part`, with a far level that always stands, and `most` as its own share of the pot.
4. Add it in `open.ts` and give it a line in `budget.ts`. Raise `POT` by what it held for good before, or by less.
5. Take its name out of `BOUND`. When `BOUND` is empty, the page never opens anew.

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
- What takes seconds and needs no page goes to the worker: a method in `places/sculptor.ts`, and
  `yield* asked(kit.asks?.method())` in the builder, which does it by itself if nothing comes.
- What it shares with others (surfaces, bodies, stone) is given back and not thrown away.

**A heavy place** gives `pieces` beside its builder (`PARTS` in `parts.ts`), each with a line in `PIECES`: none may need
more than 20 MB on the card and 12 MB of arrays. A piece says how near one has to be, on which other piece it stands
(`on`), when it is wanted at all (`when`: the fair in autumn, a tent if one is before its door), and where, if there are
several of its kind (`at`: twelve tents, of which one is built). What of it is seen from beyond its reach gets a simple
shape in `places/afar`, which gives way in the frame in which the piece is shown.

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

- Eight parts are still bound to the opening (`BOUND`): 850 m from there the page opens anew.
- Eleven places are not in `SITES` yet. Where one is missing the page still offers to load it.
- Two places are built in pieces longer than a frame: up to 260 ms for the garden with its guests and 440 ms for the
  angel's stone (m, on a machine shared with five others). One feels that as a jerk on the way there, about ten times.
  They have to be moulded in the worker.
- The garden's first visit leaves 0.7 MB on the card and about 6 MB in the page for good (m): things for the shelf of
  bodies, and how its guests sit. After that nine visits in a row added nothing.
- The keeper itself was over 4 ms in 38 of 5,508 frames of that walk, 26 ms at most (m, by the clock, with three times
  as much running as the machine has cores). By the time of the thread alone it was 3.6 ms at most.
- At the lake nothing streams yet: a page that opens there is built as before.
