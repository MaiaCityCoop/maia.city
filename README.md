# Maia City

SvelteKit (TypeScript, Bun) app on a Neon backend. Passkey accounts, a live Kanban board,
roles per environment, and an MCP server so admins' AI agents can use the same operations.

## Environments

Only two environments run in the cloud. Everything else runs on **PGlite** (Postgres in
WebAssembly), in-process and throwaway.

| Where                                 | Database             | URL                               |
| ------------------------------------- | -------------------- | --------------------------------- |
| Feature branch, Claude session, CI    | PGlite (in memory)   | n/a                               |
| Your machine (`bun run dev`)          | PGlite in `.pglite/` | http://localhost:5173 (API :8787) |
| `next`: staging                       | Neon branch `next`   | https://next.maia.city            |
| `live`: production, owns all accounts | Neon branch `live`   | https://maia.city                 |

Flow: branch → reviewed PR → `intent.submit` → Live verifies a snapshot → `next` → passkey
signature → `live`. `cloud/worker.md` says how to work on an intent, `delivery/README.md` how a
snapshot is verified, signed and deployed. A deployment migrates that environment's database,
deploys its API and publishes its site (`live` → this repo's Pages, `next` →
`MaiaCityCoop/next.maia.city`).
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
| Adapters                  | `api/adapters/`: the only code that differs between Neon and PGlite |
| Live updates (browser)    | `src/lib/live/`: Neon Realtime or a PGlite stream, one interface    |
| Migrations                | `db/migrations/{accounts,env}/NNNN_*.sql`, applied once, in order   |
| Seed data (never on live) | `db/seed.sql`, fills an empty board                                 |

The adapters are the only place where environments differ:

|              | Neon (`next`, `live`)         | PGlite (local, sessions, CI)                              |
| ------------ | ----------------------------- | --------------------------------------------------------- |
| Database     | Neon Postgres                 | PGlite (+ Postgres socket for Better Auth and migrations) |
| Live queries | Neon Realtime, sealed queries | PGlite live queries over SSE                              |
| Files        | Neon Object Storage           | a folder on disk, signed URLs                             |

`test/contract.test.ts` is one contract for both: CI runs it on PGlite, and
`neon-contract.yml` runs it against Neon before a deployment to `next` is observed.

## Storage

One private bucket, `data`, per Neon branch, declared in `neon.ts`. The API gets its credentials
from Neon automatically; downloads go through 60-second presigned links. Admins have a
**Test upload** button on the board to check storage end to end in any environment.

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

Each session is briefed from the shared brain on connect (I-279): the MCP's instructions carry
live's rules and then the wake packet for `maia.city`; for another repository's memory, add
`?project=<repository folder name>` to the URL. Claiming an intent answers with a short cue of
what the brain holds about it.

## Changing the database

1. Add `db/migrations/env/NNNN_what.sql` (or `accounts/` for account-only tables, live only).
2. Add or change operations in `api/ops/`.
3. `bun run test` runs migrations + operations + MCP on PGlite in seconds.
4. Submit the reviewed PR: its snapshot goes to `next` (real Neon), then to `live` once signed.

Never change a migration that has run on `next` or `live`; add a new one.

## Local development

```bash
bun install
bun run dev:api   # API on http://localhost:8787 (PGlite in .pglite/)
bun run dev       # app on http://localhost:5173 → "Sign in with your Maia City account"
```

`.env.local` holds only public settings (see `.env.example`); no database secrets are needed.

```bash
bun run test      # adapter contract + operations + MCP (PGlite)
bun run test:e2e  # two environments on PGlite: passkeys, hand-off, roles, live board, storage, MCP
```

## Secrets (GitHub → Settings → Secrets and variables → Actions)

- `NEON_API_KEY`: Neon API key
- `BETTER_AUTH_SECRET`: live only. Losing it signs everyone out once; accounts and passkeys stay.
- `NEXT_PAGES_DEPLOY_KEY`: write deploy key for `MaiaCityCoop/next.maia.city`
- `HETZNER_API_KEY`: DNS for maia.city (workflow **DNS (Hetzner)**)
