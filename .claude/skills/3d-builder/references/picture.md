# A picture that passes for a photograph, at sixty frames

What sells a picture, in this order: light, scale, sky, materials, traces of use, people. More
polygons come last.

## Light

- One preset changes everything together: sun or moon, sky, clouds, fog, reflections, water, lamps,
  lit windows, signs. If one of them stays behind, the picture falls apart at dusk first.
- Night is dark. Lamps light what is under them, and the paving throws a little back at the walls.
  An even brightness on the fifth floor is the sign of a scene without lamps.
- Expose for the scene as a camera does. Do not lift the shadows until everything is grey.

## Glass

Real transmission renders the scene again for each pass and halves the frame rate. Use a window
shader that follows the view ray into an imaginary room behind each pane: back wall, side walls,
floor, a lamp, a curtain, a few flat pieces of furniture, all from a random number of the window.
Vary the pane's tilt by a fraction of a degree, so that reflections break from pane to pane.

## Materials

- Colour, roughness and relief for each, never one flat colour. Real walls change over two metres
  (rain, soot, repairs) and over two centimetres (grain).
- Either grown by code or from free textures that are hosted with the page. Decide once per project.
- Hide the repeat: turn and shift the tile, add a slow change of brightness.
- Wear follows cause: dark under a sill, polished where people walk, moss where it stays damp.

## Water

Waves in layers: long swell, wind ripples, wakes, foam where it breaks. Reflect the sky and the
bank. At night the lamps stand in it as long streaks.

## Speed

- **Compile before showing.** `await renderer.compileAsync(object, camera, scene)` for everything that
  is about to appear. Otherwise the first corner that shows a new material freezes the page.
- **Freeze what stands still.** `matrixAutoUpdate = false` after one `updateMatrix()`, and
  `matrixWorldAutoUpdate = false` on static branches. Shadows of far things are drawn once
  (`shadow.autoUpdate = false`, `needsUpdate = true` after a change of the sun).
- **Few draw calls.** Instances for what repeats, merged geometry for what does not, three grades of
  detail, a flat picture of the thing at the horizon.
- **Reflections from kept probes** at a few places, renewed when light or weather changes.
- **Give memory back.** Typed arrays that went to the card can be dropped, except for things that
  change later. Trees change with the season; walls do not.
- **Load in stages.** First the landmark and the skyline, then streets, houses, trees, people, through
  one queue with a budget of a few milliseconds per frame. The title never waits for the city.
- **Step down in order** when frames get slow: resolution, then reflections, then the quality grade.
  Go up again only after a calm while, or it swings.

## Often the true reason

| It looks like                | It often is                                                       |
| ---------------------------- | ----------------------------------------------------------------- |
| grass or dirt on the road    | a mask that is one place late, or read from the wrong window      |
| rings or fans on the asphalt | a distance field read through a periodic function where it jumps  |
| cloud cut out with scissors  | extinction too hard at the rim, or too bright against a night sky |
| stickers on the ground       | two lists that no longer belong to each other                     |
| stripes on walls             | shadow bias for a sun that stands lower than it was tuned for     |
| everything shimmers          | detail finer than a pixel: fade it by its size on the screen      |
