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
