---

name: 3d-builder
description: How to build a large, realistic 3D world of a real place in the browser with three.js and AI agents, from real map data to a page that survives real visitors. Use it whenever someone builds, extends, reviews, speeds up, briefs agents for, or ships a 3D city, landscape, street, building, interior or landmark in three.js or WebGL, including everything under munich/ in this repository, and also when a 3D scene "looks fake", floats, flickers, stutters, stays black, or breaks after every fix, even if nobody says "skill" or "playbook".
---

# 3D builder

A 3D world made by agents usually fails in the same way: one long chat guesses the scale, invents
the shapes, uses an outdated three.js call, and breaks three things with every repair. What works is
the opposite: real data in one coordinate system, narrow lanes for every builder, cheap tricks in
place of expensive effects, and a judgement made from pictures and measurements and never from what
the builder says about their own work.

## Which file to open

| You are about to                                         | Read                           |
| -------------------------------------------------------- | ------------------------------ |
| choose data, scale, origin, landmarks                    | `references/world.md`          |
| work on glass, light, water, materials, shadows, speed   | `references/picture.md`        |
| put it online, or handle phones, old tabs, weak machines | `references/ship.md`           |
| check, compare, judge or test a scene                    | `references/judge.md`          |
| add something that stands or moves, or check collisions  | `references/bodies.md`         |
| write a task for a builder agent                         | `references/brief.md`          |
| plan something new, or wonder how others solved it       | `references/others.md`         |
| work under `munich/` in this repository                  | `references/munich.md` as well |

## The loop

1. **Say the one change.** One batch is one visible thing: "shop windows show a room", not "nicer
   streets". A batch that cannot be judged with four pictures is too big.
2. **Plan first.** Read the code, list the files that will change, name how it will be checked and
   what must keep working. Nothing is edited yet. A wrong plan costs a minute, a wrong scene a night.
3. **Build in a lane.** One owner per folder, or per worktree. Two agents in one file overwrite each
   other without either noticing.
4. **Measure.** Types, tests, the geometry checks. A model that floats is found by a ray, not by eye.
5. **Look.** Render the changed place at eye level, from above, at noon and at night, and put it
   beside a photograph of the same place at the same size. Name what gives it away, worst first.
6. **Look where nobody built.** Draw random places. Builders photograph their own corner; the faults
   that everybody sees live between the corners.
7. **Ship small.** One batch, one commit, with what changed, what was checked, what is still open.

## Three roles, never one

- **Planner**: turns a wish into numbers, files, sources and a list of what may not break. Looks
  things up (real heights, dates of data, the current API of the pinned version) before code exists.
- **Builder**: owns one lane and carries out one plan, only that plan.
- **Judge**: did not build it, sees pictures and photographs only, and lists faults. The judge's list
  goes back to the builder. An agent asked about its own scene says that it looks great.

These can be different models, or the same model in separate contexts. What matters is that the
judge has not seen the builder's reasons.

## Rules that save the most time

- **Fix the cause, not the place.** If one pavement is wrong, ask which rule paints all pavements.
- **Keep a list of what must not break** in every task: controls, loading, times of day, speed.
- **Pin the versions** of three.js and the bundler, and check a call in the installed package's own
  types before using it. Most agents remember an older three.js.
- **Say what was not measured.** A machine without a graphics card cannot tell the frame rate.
- **Write down what a trick costs**: draw calls, triangles, textures, milliseconds.
