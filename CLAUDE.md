# Maia City

Maia City is a SvelteKit app (TypeScript, Bun) on Neon: passkey accounts, roles per environment,
billing (Polar), mail (Postmark), Zernio posts, Maia chat and an MCP server over
the same operations. The API (Hono) lives in `api/`, the app in `src/`, migrations in
`db/migrations/`. Two cloud environments, `next` (staging) and `live`; everything else runs on
PGlite. See `README.md` for the architecture.

## Run it locally

```bash
bun install
bun run dev:api   # API on http://localhost:8787 (PGlite in .pglite/)
bun run dev       # app on http://localhost:5173
bun run test      # unit, contract and MCP tests on PGlite
bun run checks    # the repo's metric checks, each against its rule
bun run check:push  # lint and the metric checks, under a minute
```

## CI and deploy

PR to `main` → CI (`.github/workflows/ci.yml`, required check `ci`) → merge → Deploy
(`.github/workflows/deploy.yml`): `next`, after CI again if the merge is not exactly what CI has
passed. `live` follows only by hand: **Promote to live** (`.github/workflows/promote.yml`). The deploy steps are in `scripts/deploy.ts`. GitHub
Actions is the only way code reaches `next` or `live`. What the 3D engine shows (programs, assets,
worlds, films) is no code of this repo: agents publish it through the `engine.*` operations.

## Rules

- Secrets live only in GitHub (repository and environment secrets). Never read, print, copy or
  commit them; scripts get them as env and never log them.
- Write a failing test first, then the code that makes it pass.
- Keep files under 400 lines and functions under 80 lines.
- Migrations are append-only: never edit one that exists; add a new one and lock it with
  `scripts/golden.ts` (`db/migrations/lock/`).
- Run `bun run check:push` before every push: most checks that fail in CI fail there first.
- Work on a branch and open a PR; never push to `main` directly.
