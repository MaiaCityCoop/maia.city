# I-439 · Live delivery

This is the isolated replacement under construction. No migration or runner installs it on an existing environment.

Run `TMPDIR=/private/tmp bun --no-env-file delivery/exercise.ts` with PostgreSQL 15 tools and Git 2.47 on PATH. The test creates a private Unix socket, a fresh database and a disposable Git repository. Real Bun tests run on the composed file. The fixture supplies review, runner identity, passkey and health evidence. It never uses production credentials.

## Gate identity

Run `bun --no-env-file delivery/rehearse.ts preview.json sources-1.json sources-2.json` with private MCP exports of the same intent. The command checks each source and reconstructs its old definition, then emits a review map. Its 12-digit preview comparisons cannot authorize deployment. Verify against Live's complete signed definitions before activation.

A version covers the source bytes, runner, filter, rule and tolerance. The checkout manifest binds the version to a location and baseline for execution. A move preserves the definition and invalidates placement-specific evidence. The proof covers measured values, limits, snapshot, manifest and artifact. The manifest includes the tree, dependencies, toolchain, runner and environment.

## Report authentication

Live installs the obligations and policy in one transaction. Each composed snapshot accepts one assignment to a GitHub run, attempt and trusted main commit. The reporting job requests a short-lived OIDC token whose audience covers the entire report. The planning job uses a separate audience to request the exact authorized checks. The measurement job has no OIDC permission. Keep candidate execution isolated from reporting. Live verifies the token, reconstructs the obligations and computes all verdicts from raw measurements. PostgreSQL accepts a single completion while the exact assignment is current.

The Live API handles POST /ci/snapshot.plan and /ci/snapshot.report. The exercise signs tokens with a disposable RSA key, races two submissions, and runs both trusted commands over loopback HTTP. The workflow on this branch requires manual dispatch on main. It archives the candidate source and records its BLAKE3 digest. This archive alone cannot authorize release. Deployment needs the built artifact and its provenance. GitHub dispatch, the Linux sandbox, the production issuer and deployment still need end-to-end testing.

## Authority

Only Live calls the SQL functions. A trusted caller must validate identity, lease, reviewed diff, immutable source, runner origin, evidence and passkey before making the corresponding call. Digest values alone prove none of those. Do not expose SQL credentials to GitHub or agents.

1. Admit reviewed changes independently. Prerequisites identify exact revisions. Superseding a prerequisite requires explicit review of its dependents. Paths carry no exclusive rights.
2. Select up to 32 eligible revisions in one transaction. Commit before calling Git. Compose in order against the last verified base. Skip conflicts. Treat a Git infrastructure error as an unsuccessful attempt.
3. Record the exact candidate and input manifest. Keep every policy check. A full-file test with identical source bytes and a required passing result can cover that candidate file. Measure all other files separately, including changed, filtered and unregistered tests. Require the complete policy verdict set. Failed batches return in smaller groups behind already waiting work. Expiry fences late callbacks. Three singleton expirations pause that revision.
4. Stage the verified artifact. The release digest binds the candidate, policy, evidence and artifact. Consume passkey consent atomically with authorization. Require a matching deployment observation. Read board progress from Live.

One verification slot limits throughput. A five-minute cycle needs five successful changes on average for 60/hour, before retries. Independent admissions continue during verification. A database outage or a broken shared verifier can still stop progress.

## Required before activation

- Bind intake to live identity, exact review, claims, dependency changes and policy versions. Reconcile existing intent IDs and preserve history.
- Independently validate composition and signed results. Run all protected gates, including negative controls, on the required inputs. Measure sustained production-like load and failure recovery.
- Connect the board, manual delegation, real passkey challenge, artifact storage, deploy and recovery. Test rollback from an isolated migration.
- In the same cut remove old workflow dispatch, promotion branches, duplicate CI, legacy state writers and UI. Require signed approval of any changed gate coverage. Never run both coordinators on production.
