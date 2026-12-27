# Judging a scene

An agent cannot feel that a house floats. It has to be measured, and looked at by somebody else.

## Measure: a check that runs before every push

Cast rays or compare numbers for all objects, not for a sample:

- **Floating or sunk**: the lowest corners of a house, tree, lamp or person against the ground there.
- **Overlap**: two houses, a tree in a wall, a lamp on the rails, a car inside a car.
- **Open bodies**: holes in walls and roofs, faces turned inside out, numbers that are not numbers.
- **Real measures**: height of the landmark, width of the street, step of the stairs, size of a door.
- **Sense**: grass only on green, cars only on roads, nobody walks through a wall.
- **Cost**: draw calls, triangles, textures, bytes to load.

Every fault that somebody found by eye becomes a check, so that it cannot come back.

## Look: always beside a photograph

1. Take a photograph with a known place, direction, day and hour.
2. Stand there at the same hour, in the same season and weather, with the same lens.
3. Put both side by side at the same size and let somebody judge who did not build it.
4. They name what a stranger would notice first, worst first, at most eight, each with the smallest
   change that would fix it. Praise is left out.
5. The owner repairs, looks again, and the loop goes on until a stranger hesitates.

Photographs are the ruler. Whether one may be shipped is a question of its licence and the project.

## Travel: random places

Draw places at random from the streets, with random hour, season and weather, and look at twelve at
once. This finds in ten minutes what a week of chosen views never shows, because everybody chooses
the view that works. Move as well: flicker, holes and things that pop up only show in motion.

## Name a place exactly

Let the page's address hold the view: place, direction, zoom, hour, season, weather. Then a fault is
one link, the builder stands where the finder stood, and the repair can be looked at in the same light.

## Walk through the main ways of use

In a real browser, by script: start, walk, get on something, drive, get off, enter a room, change the
time of day, resize the window, lose the graphics context, come back. Fail on any console error.
