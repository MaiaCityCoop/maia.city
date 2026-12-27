# A page that survives real visitors

What runs on the builder's machine still breaks for visitors. Each of these has happened to somebody
on the day of a launch.

- **Old tabs after a new version.** Hashed files of the last build are gone, and the next lazy import
  fails. Listen for `vite:preloadError` on `window`, call `preventDefault()` and reload once; keep the time
  of that reload in `sessionStorage`, so a file that is really missing cannot cause a loop.
- **Caching.** Hashed build files: a year, `immutable`. Data and pictures without a hash: a day. HTML:
  `no-cache`, so that it is asked for again each time. A wrong header here makes the first point
  happen to everybody.
- **The graphics context goes away.** Phones and tired laptops take it back. On the canvas listen for
  `webglcontextlost`, call `preventDefault()`, stop the loop and say so in a sentence; on
  `webglcontextrestored` go on, or offer a button that opens the page again in light mode. Test it
  with the extension `WEBGL_lose_context`.
- **A light mode by link.** `?lite=1` opens the smallest version: low resolution, no reflections, few
  people, near shadows only. It is also what a support answer can point to. Beside it Auto, High and
  Balanced as a choice for the visitor.
- **Phones.** Say honestly what they get. If walking and flying need a keyboard, show a good-looking
  card that recommends a computer and offers the light mode, instead of broken controls.
- **No foreign hosts.** Fonts, textures, data and decoders come from the page's own address.
- **Sound** starts after the first click, or the browser blocks it.
- **Films** are camera, light and acting written as a timeline that the engine plays live. A video file
  is only for places outside the page, made frame by frame in a headless browser, off the main branch.
