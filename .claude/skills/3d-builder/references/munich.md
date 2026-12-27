# The playbook in this repository

Read `munich/README.md` (what is there), `munich/BUILDING.md` (budget and rules for a part),
`munich/GROWN.md` (surfaces grown by code), `munich/PLUGS.md` (swapping parts) and
`munich/PLANET.md` (tiles) first. This page says where each point of the playbook lives.

| Point                  | Here                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Frame                  | 1 unit = 1 m, origin Marienplatz 48.1374 N, 11.5755 E, x east, z south; `munich/city/geo.ts` |
| Offline baking         | `munich/bake/` to `munich/assets/*.bin`; raw data in the ignored `munich/.cache`             |
| Clearing for landmarks | `munich/city/clear.ts` (all parallel lists together), `*/seam.ts` of each place              |
| One height for all     | `height(x, z)`; a place that bends the ground wraps it in its seam                           |
| One owner of the grass | `munich/engine/meadow/contract.ts`; a place answers only on its own ground                   |
| Light for every hour   | `munich/engine/sky`, `munich/engine/people/lamplight.ts` for the lamps                       |
| Quality in steps       | `munich/engine/governor.ts`                                                                  |
| Giving memory back     | `munich/engine/render/once.ts`, only for what never changes (walls, not trees)               |
| What stops somebody    | `munich/engine/solid/register.ts`, all bodies by part; `references/bodies.md` says how       |
| Checks                 | `munich/gates/*.test.ts`, run with `bun --no-env-file test <file>`                           |
| Looking                | `bun munich/film/look.ts <out> <width> "name:x,z,zoom,yaw,tilt:hour:season:weather"`         |
| A link to a view       | `munich/ui/address.ts`: `#at=48.1372,11.5754&zoom=0&look=90&time=17:30&season=autumn`        |

## Different from the usual playbook

- **No downloaded textures, models or fonts.** Every surface is grown by code; photographs are only
  the ruler and never enter the repository.
- **Films are timelines** played live by the engine, not video files.
- **The host is GitHub Pages**, which sets its own cache headers. Files need a hash in their name to
  be renewed, and the page has to cope with a cached HTML of ten minutes.
- **No graphics card on the building machine.** Pictures are right, the frame rate is unknown: count
  calls, triangles and bytes against the budget, and measure on a real machine.

## Learned here

- A mask that ends at its own border must say "nothing" beyond it. A map that repeated its rim grew
  the lake's meadow on every street of the city, and no team saw it, since each looked at its place.
- A look that opens only some layers, or not the lake, hides faults that come from the others. Judge
  with everything switched on.
- When lists are filtered, filter all of them. One list kept its length and left 3,600 invisible trees
  that dropped leaves on the paving.
- Lamps on a wall need a height: light grows weaker upwards, and the paving throws some back.
