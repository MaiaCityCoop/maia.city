# Maia City

SvelteKit (TypeScript, Bun) app on a Neon backend. Passkey accounts, roles per environment,
billing, mail, Maia chat, and an MCP server so admins' AI agents can use the
same operations.

## Environments

Only two environments run in the cloud. Everything else runs on **PGlite** (Postgres in
WebAssembly), in-process and throwaway.

| Where                                 | Database             | URL                               |
| ------------------------------------- | -------------------- | --------------------------------- |
| Feature branch, Claude session, CI    | PGlite (in memory)   | n/a                               |
| Your machine (`bun run dev`)          | PGlite in `.pglite/` | http://localhost:5173 (API :8787) |
| `next`: staging                       | Neon branch `next`   | https://next.maia.city            |
| `live`: production, owns all accounts | Neon branch `live`   | https://maia.city                 |

## CI and deploy

Plain GitHub Actions:

1. A PR to `main` runs **CI** (`.github/workflows/ci.yml`): lint, typecheck, build, `neon.ts`,
   the tests, the API bundle on Node 24, the repo checks (`bun run checks`), the TLA+ model, the
   Lean proofs and the browser tests. Its job `ci` is the required check. A change that cannot
   reach the 3D city leaves the city's own tests out, and one that leaves the TLA+ model as it is
   does not check it again (`scripts/ci-plan.ts`); in doubt they run. The tests are dealt out over
   four runners (`scripts/ci-lanes.ts`).
   At the moment the city is paused (`CITY_PAUSED` there): none of its tests run.
2. Merge to `main`.
3. **Deploy** (`.github/workflows/deploy.yml`) deploys `next` and runs the adapter contract against
   it. It stops there. If the merged commit is not file for file what CI has passed, CI runs again
   first.
4. **Promote to live** (`.github/workflows/promote.yml`) is started by hand: Actions → Promote to
   live → Run workflow, on `main`. It deploys to `live` the commit that `next` carries, and refuses
   one that has not passed there.

Each deploy (`scripts/deploy.ts`) builds the API bundle and the site, pulls the environment's
database from Neon and checks its host, runs the migrations, deploys the API, waits until
`/health?ready=1` reports this commit and bundle, and publishes the site (`live` → this repo's
`gh-pages`, `next` → `MaiaCityCoop/next.maia.city`). Live also registers the Zernio webhook
and has Zernio test it, unless nothing changed since the last test passed.
Deploys of one environment queue; none is cancelled while it runs.

The 3D city (`munich/`, pages `/munich/` and `/munich-story/`) goes the same way. It is open to
everyone with an account.

`next` keeps its data between deploys; run the **Reset next** workflow to start it over.

## One account system, one role everywhere

- **Accounts live only on `live`.** Better Auth + passkeys run in the live API, which issues
  15-minute JWTs. Every other environment only verifies those JWTs.
- **Roles are granted on live**, on the Members page, with the granting admin's passkey. Every
  deployed environment takes them from live's signed token. Only a localhost run may override a role,
  in its own database. The first account ever is `admin`, everyone after is a `traveler` (read only).
- Passkeys are bound to `maia.city`, so one passkey works on `maia.city` and `next.maia.city`.
- **Localhost** signs in through a hand-off: the live site issues a 60-second one-time code that
  only an `http://localhost:*` origin can receive.

## Architecture

| Piece                     | Where                                                               |
| ------------------------- | ------------------------------------------------------------------- |
| Frontend (static SPA)     | `src/` → GitHub Pages                                               |
| API (Hono)                | `api/` → Neon Function `api` on `next` and `live`; Bun locally      |
| Operations                | `api/ops/`: every query and mutation, used by the app and the MCP   |
| MCP (admins only)         | `api/mcp.ts`: `search` + `execute` over the operations              |
| 3D engine (admins only)   | `engine/kernel` (Rust, wgpu), `api/engine`, `src/lib/engine`        |
| Adapters                  | `api/adapters/`: the only code that differs between Neon and PGlite |
| Live updates (browser)    | `src/lib/live/`: Neon Realtime or a PGlite stream, one interface    |
| Migrations                | `db/migrations/{accounts,env}/NNNN_*.sql`, applied once, in order   |
| Seed data (never on live) | `db/seed.sql`, fills an empty environment                           |

The adapters are the only place where environments differ:

|              | Neon (`next`, `live`)         | PGlite (local, sessions, CI)                              |
| ------------ | ----------------------------- | --------------------------------------------------------- |
| Database     | Neon Postgres                 | PGlite (+ Postgres socket for Better Auth and migrations) |
| Live queries | Neon Realtime, sealed queries | PGlite live queries over SSE                              |
| Files        | Neon Object Storage           | a folder on disk, signed URLs                             |

`test/contract.test.ts` is one contract for both: CI runs it on PGlite, and the deploy runs it
against Neon right after `next` is deployed.

## The 3D engine

Programs, assets, worlds and films are documents in the environment's own database, not files in
git: each is one Loro graph with branches (`main` first), versions, comparisons and merges. Agents
write them through the `engine.*` operations; the Playground, the Library and the Timeline
viewer only show them.

- `engine/kernel`: the one trusted part, Rust on wgpu. It draws shapes, surfaces and places in a
  look and knows no network and no accounts. `bun run engine` builds it into `static/engine` (needs
  `rustup`).
- Programs are Rust compiled to WebAssembly by [Sabi](https://github.com/iamacoffeepot/sabi) on
  our server, once for each source (`engine.build`), in a process of its own that sees no secret.
  They get a seed, a time and their settings, and no imports. `engine/abi/program.wit` is their contract.
- How a world is lit and what is made of the picture (reflections, contact shadows, focus, film) is a
  program too, of type `look`: `light.wgsl` and up to six passes, each a pure function that asks for
  the scene and for earlier passes (`engine/kernel/src/wgsl/light.wgsl` and `at.wgsl` say what
  there is). The kernel takes no shader that names a texture or another shader's variables, or that
  has a loop without an end. A device that is too slow leaves out the passes of the highest `level`.
  One setting may stand `apart` (such as `day`): where it is 0 or 1 the kernel uses shaders of their
  own, without all that the other end needs.
- A part of a world that stands round everything, as a hall does, is marked `around`: it throws no
  shadow, so the sun's picture stays as sharp as the things in the middle need it.
- The words over a film (subtitles, titles, credits) come from programs of type `say`: they read the
  film's voices, shots and lines and answer texts with a place, a size and a colour. The page draws
  them as plain text over the picture; the lines themselves are the film's (`shots[].lines`).
- A film's cover may have somebody cut out of a picture standing before it (`cover.cutout`):
  `engine.picture_add` takes the picture into our storage as `engine.sound` does a sound, and one for
  the film's card in Timelines (`thumbnail`) as well.
- What sounds in a film is the film's too (`sounds`: voice, music or effect). `engine.sound`
  takes a finished sound from its public link on fal.media into our storage; the film names it by its
  hash. While something sounds, the picture keeps up with it and never the other way round.
- A film may show a video over its world for a while (`clips`, silent; its sound is one of `sounds`),
  and have it come and go softly (`in`, `out`: seconds) over what the world shows there.
  `engine.video_add` takes it into our storage as `engine.sound` does a sound, up to 5 GB, piece by
  piece. The page keeps a small one whole on the device and reads a large one while it plays.
- Voices, music, effects, pictures and video are made by any model of fal through `fal.*`: `fal.models`
  finds one, `fal.quote` says what an exact request costs, `fal.make` runs it for at most the agreed
  price, `fal.result` keeps what came out in our storage. All runs together stay under the limit in
  `api/config.ts` (`fal`). The key is the repository secret `FAL_API_KEY`, handed to `next` only.
- How each sound, picture and video was made stays with it, by its hash (`recipe`): the run of fal with
  its whole input (prompt, instructions, voice, the files that went in), or, for what was cut or mixed,
  words and the files it was made from. `engine.recipes` answers it for a film or a file, and nothing
  new comes into a film without one. fal forgets after 90 days: `fal.ingest` writes down what it
  still knows of requests that did not come through `fal.make`.
- A film can be saved as a video file in the page (`src/lib/engine/saving.svelte.ts`): the same kernel
  draws it on a canvas of its own in 4K, 60 pictures a second, every pass of the look, and each
  picture is waited for. The browser's encoders record it and `mp4.ts` writes the file.
- What a film shows and when is worked out by programs of type `cut` (`cuts`), one after the other: one
  places the clips of all lanes, one moves the camera, one lights it. Each reads the whole film as
  rows and what those before it answered. They run once for each version; while it plays the page
  only looks up what they said (`src/lib/engine/cut.ts`). A clip lies at a second of the film, or goes
  with something (`to`) and moves along: with what is theirs to know.
- A screen that avenMAIA shows in the chat is made of programs of type `face` (`api/ops/faces.ts`,
  `src/lib/faces`): each gets its data and the width of its box and answers strokes, its height and the
  spots that can be picked. A screen is only data that names components at exact versions. She uses
  one that fits (`face.find`, `face.show`), adapts one on a branch or writes a new one (`face.make`);
  what is new is compiled, tried, and stays its maker's draft until they share it (`face.approve`, never
  an agent). A spot names a place in the data, so what a pick says is read from the data and never
  from the program, and a turn that begins with a pick may change nothing.
- Every view reports its runs as one kind of trace (`api/shared/engine.ts`): frame and GPU times, each
  program's time, errors, pages the browser closed, by the exact versions that played and without
  who watched. Agents read them with `engine.runs`, where a program of type `gate` says what is
  wrong with a run. It refuses nothing.
- No asset, game, world or film is in this repo: they are the engine's own documents, with their own
  versions. `test/fixtures/engine` has the smallest of each kind, a box that turns, for the tests.

## Storage

One private bucket, `data`, per Neon branch, declared in `neon.ts`. The API gets its credentials
from Neon automatically; downloads go through 60-second presigned links. Admins have a
**Test upload** button to check storage end to end in any environment.

## Deploying the API

`bun run build:fn` bundles `api/fn.ts` into `dist/fn` (unminified, inline source maps), and
`neon.ts` deploys that prebuilt bundle (`bundler: "none"`). CI's `bun run test:bundle` loads the
exact same file on Node 24 as `live` and as `next` before anything ships. If the account system
ever fails to start, the API stays up, logs the stack, `/health` reports it and sign-in answers 503.

## MCP for agents

Every environment serves `POST /mcp` with two tools: `search` (find operations, their role and
input schema) and `execute` (run a JSON list of operation calls, in order). No SQL, no code: an
agent can do exactly what the app can, as the account that approved it, and **only admins** of
that environment are allowed.

**Connecting an agent is one click with your live passkey** (OAuth 2.1, Better Auth `mcp`
plugin on live):

```bash
claude mcp add --transport http maia https://br-silent-hall-bh3dqkli-api.compute.c-10.eu-central-1.aws.neon.tech/mcp   # live
claude mcp add --transport http maia-next https://br-wild-fog-bhxug8xx-api.compute.c-10.eu-central-1.aws.neon.tech/mcp # next
claude mcp add --transport http maia-local http://localhost:8787/mcp                                                     # local
```

The MCP answers 401 and points the client at live (`/.well-known/oauth-protected-resource`);
the client registers itself, opens `maia.city/login/` (passkey, or "Continue as" when you're
signed in) and `maia.city/consent/`, and receives a short-lived token bound to that one
environment's MCP URL, carrying your name and live role.

## Changing the database

1. Add `db/migrations/env/<yyyymmddhhmmss>_what.sql` (or `accounts/` for account-only tables,
   live only), e.g. with `bun scripts/golden.ts --new env what`, and lock it
   (`db/migrations/lock/`) with `scripts/golden.ts`.
2. Add or change operations in `api/ops/`.
3. `bun run test` runs migrations + operations + MCP on PGlite in seconds.
4. Open a PR; once CI is green and it is merged, the deploy migrates `next`. Promoting migrates
   `live`.

Migrations are append-only: never change one that has run; add a new one.

## Local development

```bash
bun install
bun run dev:api   # API on http://localhost:8787 (PGlite in .pglite/)
bun run dev       # app on http://localhost:5173 → "Sign in with your Maia City account"
```

`.env.local` holds only public settings (see `.env.example`); no database secrets are needed.

```bash
bun run test      # adapter contract + operations + MCP (PGlite)
bun run checks    # the repo's metric checks, each against its rule
bun run check:push  # lint and the metric checks: run it before every push
bun run test:e2e  # two environments on PGlite: passkeys, hand-off, roles, storage, MCP
```

## Secrets (GitHub → Settings → Secrets and variables, and Environments)

Secrets live only in GitHub; never in the repository, never printed by a workflow.

- Repository: `NEON_API_KEY`, `HETZNER_API_KEY` (DNS and Postmark workflows), `REDPILL_API_KEY`
  (avenMAIA's model, handed to `next` only: live's function keeps its own), variables
  `MAIA_LIVE_PGHOST` and `MAIA_NEXT_PGHOST` (each deploy checks the database host against them)
- Environment `next`: `POLAR_API_KEY` (sandbox), `POSTMARK_MAIL_KEY`, `POSTMARK_API_KEY`,
  `NEXT_PAGES_DEPLOY_KEY` (write deploy key for `MaiaCityCoop/next.maia.city`)
- Environment `live`: `POLAR_API_KEY` (production), `POSTMARK_MAIL_KEY`, `POSTMARK_API_KEY`,
  `BETTER_AUTH_SECRET` (losing it signs everyone out once; accounts and passkeys stay),
  `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `SUPADATA_API_KEY`
