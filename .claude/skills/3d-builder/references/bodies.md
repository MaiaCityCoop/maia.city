# Bodies: what stops somebody, and how it is checked

A picture and what one can walk through are two lists, and two lists drift apart: a wall that nobody
sees, a bench one strolls through, a tram full of people who only cross the street. The cure is one
register, bodies told from the very plan that is drawn, and gates that hold everything against
everything.

## An asset names its body

1. Write `(ground) => Body[]` beside the plan the part is drawn from. It knows the map alone, no
   renderer, so a gate gets the same bodies without a browser. Shapes: `post()`, `box()` or a ring,
   in `munich/engine/body.ts`, each with a plain word for what it is.
2. A body is what stops a real one: the trunk and not the twigs, a table with its benches, the
   plinth, the basin. Up to a knee or a step of 38 cm one climbs; over the head nobody is stopped.
3. Add it to `REGISTER` in `munich/engine/solid/register.ts` under the part's name. A name that is
   missing does not compile. Only there for a season? Say so in `seasons`. Nothing to stop anybody?
   Say why in `none`. Not done yet? Say what is owed in `owes`: a gate counts the debts.
4. Something moulded (a statue, a fountain, a porch) needs no second list: `late: bodiesOfMoulds()`
   cuts its bodies out of the shape it is drawn with, once somebody comes near. A landmark drawn in
   place of houses keeps their outline only `until` then; where its shape has arcades one could slip
   through, the outline still stands some way behind them (`loose`, `OPEN` in `solid/plain.ts`).
5. Rooms, decks, water and moving floors stay with the part's `indoors`; it overrules the houses it
   lies in.
6. **You take something of the map out of the picture? Then take its body out too**
   (`munich/engine/solid/plain.ts`). A hall that was not drawn any more stopped people on an open
   meadow for a day, and no gate saw it, for each looked at what is drawn or at what is solid.
7. What moves is no body. It writes boxes into `Space.boxes` round whoever asks (`move/yard.ts` for
   vehicles, `move/passers.ts` for people), at the place where it is drawn and at the same second.

## How it is checked

| Question                                                    | Gate                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------- |
| Does every part name its bodies?                            | `solid.test.ts`, first test, and the compiler        |
| Does a fixed thing stand in another, in a lane, in a way?   | `solid.test.ts`, limits in `gates/solid/limits.json` |
| Does something moving go through something else?             | `solid-moving`, `solid-crowds`                       |
| Is a walker stopped by a thing, and can they get on?        | `solid-things`                                       |
| Does something invisible stop them?                         | `solid-plain`                                        |
| Can one run through somebody who walks?                     | `solid-passers`                                      |
| Do birds keep clear of every boat, seen from anywhere?      | `solid-birds`                                        |

- The limits are counts of the day they were written. They only go down, and the goal is zero.
- `SOLID_LISTS=<folder>` writes every fault with its place; `bun munich/film/solid.ts <x>,<z>` shows
  what is drawn there beside what is solid.
- Ask the way a visitor does: walk straight lines from open ground and explain each stop, run into
  people from behind and from the side, stand in the way of a bus, follow one car for minutes.
- Judge both ways: what is drawn and does not stop, and what stops and is not drawn.
- What is chosen by nearness to the viewer (wakes, boxes, detail) must not decide where others are.
  Birds gave way to the twelve boats nearest to the eye and swam through the other eighteen.
