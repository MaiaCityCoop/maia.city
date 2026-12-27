# The task for a builder, in seven parts

Fill in all seven. Keep the batch small, and do not start the next one before a picture was seen.

```
1. Role and goal
   You own [folder or lane]. Goal of this batch: [one visible change].

2. Context
   three.js [version], [bundler and version]. 1 unit = 1 m, origin [landmark, latitude, longitude],
   x to the [east], z to the [south]. Read [guide of the repository] and [files] before planning.

3. Contract
   Do exactly this: [numbered, with measures, heights, materials, colours].
   Sources: [data sets with date, reference photographs].
   Budget: [draw calls near and far, textures, bytes].

4. Must keep working
   [controls, menus, loading, times of day, seasons, speed]. Do not touch: [lanes of others].
   Leave the border of your area cleaner than it was: one front door, no new pair of areas that
   need each other (in Munich: gates/borders.test.ts and BUILDING.md).

5. Plan first
   List the files you will change and how you will check it. Edit nothing before the plan stands.

6. Check
   Run [types, tests, geometry check]. Take pictures from [places] at [hours] and look at them beside
   [photographs]. List whatever looks wrong, also what is not yours.

7. Ship small
   One commit. Report what changed, what was checked, and what is still open.
```

Part 5 needs an answer from somebody: a person, or the coordinating agent when the person asked not
to be disturbed. Part 4 is the one that people leave out, and it is the one that prevents most of
the damage.

When many builders share one machine, give them a queue for browsers and tests. Six browsers at once
are slower than two after another, and the first one killed for lack of memory takes an hour of work.
