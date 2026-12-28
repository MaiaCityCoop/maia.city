# Building a part of the city

The city is made of parts that know nothing of each other. A part lives in its own folder under
`engine/`, exports one `build…` function (`engine/parts.ts`) and is told about every frame
(`engine/part.ts`). What parts share is the `Frame`, the uniforms in `engine/surface.ts` and the map.

## The frame's budget

60 frames a second at 1920 x 1080 on a middling graphics card (GTX 1660, Apple M1). For the whole
picture, shadows included, in every view from the street to the skyline:

| What                | Most   |
| ------------------- | ------ |
| Draw calls          | 700    |
| Triangles           | 4.0 M  |
| Texture memory      | 350 MB |
| Download            | 25 MB  |
| Work per frame (JS) | 4 ms   |

| Part          | Calls | Triangles | Textures |
| ------------- | ----- | --------- | -------- |
| Ground        | 90    | 0.6 M     | 60 MB    |
| Houses' faces | 120   | 1.2 M     | 80 MB    |
| Landmarks     | 60    | 0.5 M     | 30 MB    |
| Plants        | 60    | 0.7 M     | 40 MB    |
| Traffic       | 60    | 0.4 M     | 20 MB    |
| People, props | 80    | 0.4 M     | 30 MB    |
| Sky, clouds   | 10    | 0.1 M     | 30 MB    |
| Render steps  | 40    | -         | 60 MB    |

## Rules

- Use `weathered()` for every lit material, so rain, snow and cloud shadow reach it.
- Metres, y up, north is -z. Ask `height(x, z)` for the ground; nothing floats or sinks.
- A film sets `time`, so the same second must always look the same: no `Math.random()` or clock in
  `update`, only `frame.time` and hashes of a place.
- Everything is made by code or comes from the open map. No image, model or font from elsewhere
  without its licence and origin in `README.md`.
- Every part brings a gate in `gates/` that measures it against something outside itself.
- Everything that stands names its body: `engine/solid/register.ts` says how, `engine/body.ts` has the
  shapes. A part that is missing there does not compile, and `gates/solid*.test.ts` hold every body
  against every other and against the ways of whoever moves.
- What a part has made goes with it: `off()` (`engine/render/off.ts`) for shapes and materials, the
  function that `kit.pass()` returns for a step over the picture, `closeChest()` and `unseen()` for
  what is shared. `gates/again.test.ts` builds a part three times and finds nothing left.
- Numbers in thousands belong into typed arrays, not into objects: a list of pairs takes ten times
  the room and no count of the graphics card sees it. `gates/foot.test.ts` counts them.

## Opening the city, step by step

Later anybody may add to the city: looks, shapes, games, vehicles, shaders. There is no day on which
everything changes over. Whoever works on an area anyway leaves its border cleaner than it was:

1. **One front door.** Others import from the area's `index.ts` or its plan, never from deep inside.
2. **Nobody needs each other.** `gates/borders.test.ts` lists the areas that still do. The list only
   gets shorter. What both need moves to a contract beside `engine/part.ts`, or comes in through the kit.
3. **Data before code.** What can be a number, a colour or a word within limits becomes a slot in
   `plugs/` (`PLUGS.md`).
4. **Requests before access.** A part that others may write one day asks for what it wants and gets
   checked answers. It does not reach into the scene.
5. **Things name their bodies, costs and sounds** themselves, so that the city can refuse them.

The order in which doors open, from what can do the least harm to what can do the most: looks as
data, shapes from generators, small games, vehicles, shaders. Code from strangers runs in a sandbox
only (`modules/`). Drawing, collisions, the camera and accounts stay with the city.
