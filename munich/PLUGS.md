# Everything in the city is a plug

One way to exchange anything: a tree, a brick, a shader, a whole part of the city.

The running city does not ask its plugs yet, and no graphics card has shown a mix of them. The library shows single
plugs. **m** is measured in Bun on a busy machine with 4 cores, 26 December 2026.

## Three words

| Word   | What it is                                                                       | Where                                           |
| ------ | -------------------------------------------------------------------------------- | ----------------------------------------------- |
| Slot   | A named place with a promise: what goes in, what comes out, limits, highest cost | `plugs/slots/`                                  |
| Plug   | One thing that keeps it, with maker, licence, sources                            | `plugs/kept/<slot>/<word>-<print>.json`         |
| Choice | Which plug stands where                                                          | `'all:winter/trees.species.lime': 'fine-f13c…'` |

A shot wins over its world, a longer tile name over a shorter one, a season over the year. `above` means the wider tile,
`newest` the city's own. Whole parts (`blocks`, `trees` …) are slots as well; their plugs are the sealed folders in
`versions/`.

## Make a plug

1. `bun munich/plugs/keep.ts trees.species.lime` says what the slot takes and what stands there today.
2. Write a draft. It names only what is different.
3. `bun munich/plugs/keep.ts trees.species.lime low lime.json` checks it, fills in the rest and gives it its name.
4. Look at it beside the city's own: open the library at `#trees.species.lime@<name>?beside=own`, or take a picture:
   `bun munich/film/library.ts /tmp/looks 960 "low=trees.species.lime@<name>?beside=own"`
5. Open a pull request with the new file.

A tree, `lime.json`:

```json lime.json trees.species.lime
{
	"by": "Your name",
	"says": "A lower lime with hanging twigs.",
	"licence": "CC0-1.0",
	"rests": [],
	"thing": { "tall": [6, 16], "droop": 0.6 }
}
```

A brick for all houses of the style brick, `brick.json`:

```json brick.json facades.wall.brick
{
	"by": "Your name",
	"says": "Long flat bricks with pale joints.",
	"licence": "CC0-1.0",
	"rests": [],
	"thing": { "long": 0.4, "high": 0.06, "mortar": [0.6, 0.58, 0.52] }
}
```

A shader is one function with a fixed head, in a file of its own. `bun munich/plugs/keep.ts weather.clouds.field even
even.json even.glsl` keeps this one. The library cannot show it yet.

```json even.json weather.clouds.field
{
	"by": "Your name",
	"says": "One even layer of cloud.",
	"licence": "CC0-1.0",
	"rests": []
}
```

```glsl even.glsl weather.clouds.field
float cloudAt(vec3 p, float lod, bool curls, float part) {
	float h = clamp((p.y - uSlab.x) / (uSlab.y - uSlab.x), 0.0, 1.0);
	float layer = smoothstep(0.0, 0.2, h) * (1.0 - smoothstep(0.6, 1.0, h));
	return part * clamp(uSlab.z, 0.0, 1.0) * layer;
}
```

## Names

The print is made from the whole file, so two plugs never share a name. A kept plug is never edited: a better one is a
new file. Nobody keeps a list, so a hundred branches that each add a plug have nothing to clash over.

## What the gate holds, and what a person says

| The gate                                                         | A person                              |
| ---------------------------------------------------------------- | ------------------------------------- |
| Fields, licence, limits, print                                   | Are maker and sources true?           |
| Cost of a new one: measured, not claimed                         | Frame time on the target card         |
| Shader: head, words, at most 64 turns, no counter that goes back | Looks at it by day, night, rain, snow |
| Whatever `main` has kept is still here                           | Reads sealed code line by line        |

A file holds numbers, words and lines of shader. Nothing in it runs by itself. Code comes in only through `versions/`.

## In the engine

```ts
export async function faces(from: From) {
	const { long } = from.use(wall, 'brick'); // a plug
	const { plaster } = await from.make(pictures); // a thing others share
	…
	return { material, dispose };
}
```

- Everything that can change comes through `from`. Every answer is written down. Mixes with the same answers share the
  thing, so a new brick reaches every house at once and leaves the trees alone.
- `Mixes.prepare` builds the mixes ahead beside the running city and compiles what is new. `show` changes over in 1 to
  2 µs (m). What no shot ahead shows leaves the card.
- Numbers go into a shader as uniforms: no new program. Text goes in through `graft`, and the key of the program holds
  the text, because three compares keys and never texts.
- What a part draws beside its object, such as a sky on a full screen, it lists in `draws`. Without that a chosen shader
  is refused, for nobody could check that it compiles.
- A new brick is there in 17 ms or less (m). A new kind of tree grows in 0.6 s (m), and all plants wait for it until
  growing moves to a worker.

## When something fails

| What                                                                                                     | What stands then                            |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| A file is missing, late (20 s) or breaks its promise                                                     | The city's own thing in this slot           |
| A builder throws, a shader does not compile, a mix asks for more than 700 calls, 4 M triangles or 606 MB | The city's own mix                          |
| A chosen part throws in a frame                                                                          | The city's own mix, one frame later at most |
| One of the city's own parts throws in a frame                                                            | The city without this part                  |

It is always the city's own and never what happened to stand before, so a shot looks the same whatever came first.
Trouble is told through `say`; a tool that films lets `say` throw. Kept parts that are too heavy are told and shown all
the same: they are history.

## A new slot

One file in `plugs/slots/` that exports a `Slot`: `name`, `version`, `says`, `own` with today's rows, `limits`. Take
numbers wherever you can. `most` and `cost` are for things that weigh something. `more: true` welcomes new rows, such as
a sixth car; then the builder has to read the whole `table`, and no part does yet. Nothing has to be registered.

If the promise changes, raise `version` and put the old limits and a translator into `older`. Old plugs still fit, and
sealed parts keep their own copy of the slot with the old promise.

## What waits

- The city itself: `engine/city.ts` has to build its parts through `Mixes`. Whole kept parts go on changing hands in
  `engine/mixer.ts` until then.
- New kinds of tree: the map stores a kind by its place in a list, so there is no ginkgo yet.
- A few checks need `main` in the pull request's checkout: `fetch-depth: 2` in `.github/workflows/ci.yml`. Without it
  the gate measures all plugs and cannot see that one was taken away.
