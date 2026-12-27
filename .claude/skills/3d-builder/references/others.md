# What other worlds teach

Read this when planning something new, to see how others solved it. Each entry says how it is known,
because a second-hand summary is weaker than the makers' own words. Ideas only: before taking any
code or data, read its licence.

## World Explorer (makers' post, October 2026)

<https://discourse.threejs.org/t/world-explorer-an-open-world-of-the-whole-planet-streamed-from-openstreetmap/95917>

The whole Earth at 1:1 in three.js: 40 x 40 km around the visitor from open vector tiles.

- **Pieces of one kilometre are built in a Web Worker.** Building on the main thread is a hitch.
- **One graph of lanes** serves cars, pedestrians, trains and ferries, so they agree at crossings.
- **Lit windows without an extra vertex attribute**: the switch hides in one that exists already.
- **The store of decoded tiles has a cap per thread.** Without it a long session dies slowly.
- **Phones get a smaller ring of pieces**, not a worse picture of all of them.
- Plants follow the climate, light follows the local solar time.

## Earth Marquee (makers' post)

<https://discourse.threejs.org/t/earth-marquee-the-whole-earth-in-3d-with-the-real-sun-moon-stars-and-weather-three-js-maplibre/97663>

- **The address of the page holds the view**: zoom, place, direction. One link shows a friend the
  same corner, and it names a fault exactly.
- **Cars and people follow the hour and the size of the place.** Three in the morning is empty.
- **Fronts are chosen by region**, roofs by kind of house (pitched, mansard, flat with parapet).
- **It publishes its errors**: what is measured, what comes from the map, what the code guesses.
- Sun and moon stand where they really stand, and the weather is today's.
- A list of good places to start, because an empty globe tells nobody where to go.

## True Scale Earth (known only from search summaries, December 2026)

<https://truescale.earth/>, first city Vancouver. Nobody here has opened the page or its source yet.

- **It opens on a ride.** The visitor sits on an electric bicycle at once; walking, a helicopter and
  a motorboat come later. A world is understood by moving through it, not by reading a menu.
- **Laser scans and open map data** together: the scan gives real roofs, trees and ground, the map
  gives names and kinds.
- **People with real joints and many looks are loaded after the ride has started**, so they never
  delay it, and only on computers.
- **A test page stands beside the real one**, and a report "the newest version is not online" was
  needed: show the version on the page.
- Keyboard, touch and controller have the same abilities.
- It is said to be built by a team of agents and to invite others to add their city. That works only
  when a city is data plus a few hand-made places over one shared engine.

## What they have in common

1. The visitor moves within seconds, and the crowd arrives afterwards.
2. One graph for everything that moves.
3. A worker builds, the main thread draws.
4. A link leads to an exact view.
5. They say openly what is real and what is guessed.
