# I-439 · Live delivery

The environment migration installs the empty delivery schema. The stream needs a trusted base, policy and runner before admission. A trusted host proposes them and an owner approves the exact request on Live.

Run `LC_ALL=C TMPDIR=/private/tmp bun --no-env-file delivery/exercise.ts` with PostgreSQL 15 tools and Git 2.47 on PATH. The test creates a private Unix socket, a fresh database and a disposable Git repository. Real Bun tests run on the composed file. The fixture supplies review, runner identity, passkey and health evidence. It never uses production credentials.

## Publish one snapshot

After activation, run only from the trusted Live server installation. Use the existing Live server configuration and set `MAIA_PUBLISHER_HOST` to the provisioned hostname and `MAIA_PUBLISHER_CHECKOUT` to the canonical absolute path of a dedicated Git repository. Its sole fetch and push URL for `origin` must be `https://github.com/MaiaCityCoop/maia.city.git`. Use a host credential helper. Fetch the verified base and admitted commits before running. Never give these credentials to a workflow or candidate.

Run `bun --no-env-file delivery/publish.ts once`. The publisher derives the verification inputs from its trusted configuration and the committed tree. Before installing dependencies, the verifier checks its own Git revision against GITHUB_SHA, the Linux x64 Ubuntu 24.04 image family, Bun 1.4.4 and the pinned Lean archive hash. It reconstructs the manifest from those inputs, the Git tree ID, bun.lock, protected checks and every additional test. The pin covers the Ubuntu release family. Updates within that release can change system packages. The command leases at most one batch, creates a snapshot ref if any changes compose, and queues verification in Live. An idle result means no lease was available. After failure inspect the Live lease before retrying. Never overwrite an existing snapshot ref.

## Gate identity

Run `bun --no-env-file delivery/rehearse.ts preview.json` in the clean checkout of the reviewed base. Save one `gate.preview` result for the intent, directly or as a single successful MCP response. Use full 64-character definition and source hashes. The command reconstructs each definition, verifies the source bytes against the tracked Git tree and prints the base SHA, policy digest and review map. Rehearsal grants no approval.

A version covers the source bytes, runner, filter, rule and tolerance. The checkout manifest binds the version to a location and baseline for execution. A move preserves the definition and invalidates placement-specific evidence. The proof covers measured values, limits, snapshot, manifest and artifact. The manifest includes the tree, dependencies, toolchain, runner and environment.

## Linux rehearsal before activation

Use a reviewed draft SHA and a sanitized, full-hash gate preview for that exact tree. Run the offline command above first. From a disposable detached checkout of the draft, create a single child commit adding only the regular file `.rehearsal-preview.json` with that preview. The preview will be visible in Git history. Do not include credentials, source exports or unrelated MCP results.

Push that child once to a new `refs/heads/rehearse/<40-character draft SHA>` in this repository. The read-only workflow verifies the parent and sole addition before running the draft's own trusted setup. Both runner and candidate checkouts use the parent commit. Only the isolated measurement subprocess receives that parent as its synthetic GITHUB_SHA. The rehearsal uses the same sandbox, build, verification inputs, measurement command, artifact validation and verdict calculation as the snapshot path. Compare the logged policy digest and candidate SHA with the offline review. The log records the archive digest and check count. No artifact is published, no Live proof is submitted and no approval is granted. The 30-minute diagnostic timeout does not extend the Live lease.

## Report authentication

Live installs the obligations and policy in one transaction. Each composed snapshot accepts one assignment to a GitHub run, attempt and trusted main commit. The reporting job requests a short-lived OIDC token whose audience covers the entire report. The planning job uses a separate audience to request the exact authorized checks. The measurement job has no OIDC permission. Keep candidate execution isolated from reporting. Live verifies the token, reconstructs the obligations and computes all verdicts from raw measurements. PostgreSQL accepts a single completion while the exact assignment is current.

The Live API handles POST /ci/snapshot.plan and /ci/snapshot.report. The exercise signs tokens with a disposable RSA key, races two submissions, and runs both trusted commands over loopback HTTP. Live requests one verifier run against main through the shared GitHub outbox. A lost receipt leaves the attempt pending until its lease expires. The runner verifies every protected source in the committed tree before the sandbox builds the release. The public Live API and Realtime addresses are pinned in `api/urls.ts`. The reporting job verifies the package and candidate and binds the entire archive digest to the evidence. Staging and deployment must verify provenance and use the exact same bytes. GitHub dispatch, the Linux sandbox, the production issuer and deployment still need end-to-end testing.

## Release package

The trusted measurement job needs the verified candidate checkout, dependencies installed from the frozen lockfile without lifecycle scripts, the Linux gate sandbox, Bun and Python 3. It reads the public Live endpoints from the trusted `api/urls.ts` and uses the candidate SHA as the site version. It receives no deployment credentials.

`buildRelease(ws, output, candidate)` builds the Node 24 API, the Bun migration program and the static site in one isolated view without network access. `archiveCommand(candidate)` emits a sorted USTAR stream of those outputs, the site SHA-256 manifest, migrations and locks, seed, Neon config and jobs, package metadata and commit ID. The same files produce identical archive bytes. Run `verifyArtifact` against the approved archive digest before using it. The site targets Live even during staging. Prevent staged browser tests from writing to Live.

## Authority

Only Live calls the SQL functions. A trusted caller must validate identity, lease, reviewed diff, immutable source, runner origin, evidence and passkey before making the corresponding call. Digest values alone prove none of those. Do not expose SQL credentials to GitHub or agents.

1. Admit reviewed changes independently. Prerequisites identify exact revisions. Superseding a prerequisite requires explicit review of its dependents. Paths carry no exclusive rights.
2. Select up to 32 eligible revisions in one transaction. Commit before calling Git. Compose in order against the last verified base. Skip conflicts. Treat a Git infrastructure error as an unsuccessful attempt.
3. Record the exact candidate and input manifest. Keep every policy check. A full-file test with identical source bytes and a required passing result can cover that candidate file. Measure all other files separately, including changed, filtered and unregistered tests. Require the complete policy verdict set. Failed batches return in smaller groups behind already waiting work. Expiry fences late callbacks. Three singleton expirations pause that revision.
4. Stage the verified artifact. The release digest binds the candidate, policy, evidence and artifact. Consume passkey consent atomically with authorization. Require a matching deployment observation. Read board progress from Live.

One verification slot limits throughput. A five-minute cycle needs five successful changes on average for 60/hour, before retries. Independent admissions continue during verification. A database outage or a broken shared verifier can still stop progress.

## Admission and policy review

`intent.submit` records the approved head and prerequisite revisions in one
transaction. The board and admission read the same dependency status. Verified
prerequisites satisfy code dependencies. Live dependencies require observation.
A failed prerequisite's replacement needs a new review of dependent revisions.

A pending gate proposal returns `policy_review_required` before the intent can
enter a cumulative release. Keep its proposal open for the policy review.
Only the trusted snapshot workflow may report measurements to Live.

### Stage a policy for owner approval

Apply the reviewed migration and provision the trusted host before bootstrap.
Use Live server configuration with `NEON_BRANCH=live`, the canonical Live API
URL, a direct Live database connection with `sslmode=verify-full`, and its
independently pinned `MAIA_LIVE_PGHOST`. Pin `MAIA_POLICY_HOST` to the hostname
and `MAIA_POLICY_RUNNER` to the reviewed runner SHA. Run from that clean
checkout at the local `origin/main` pin. Set `MAIA_POLICY_CHECKOUT` to an
absolute clean checkout at the reviewed initial base or current verified SHA.
Both checkouts use the canonical GitHub HTTPS origin. Refresh and verify pins
before use. Keep credentials on the host, outside either checkout and CI.

Review the gate changes using the offline rehearsal above. Supply full lowercase hashes.

```sh
bun --no-env-file delivery/policy.ts stage I-439 "$BASE_SHA" "$RUNNER_SHA" "$POLICY_DIGEST"
bun --no-env-file delivery/policy.ts rollback "$PREDECESSOR_UUID" "$BASE_SHA" "$RUNNER_SHA" "$POLICY_DIGEST"
```

Choose one command. Staging recomputes the full definitions from Live. Every
source must already be tracked at the reviewed version in the base and each
published candidate. No files are installed or overwritten. A prior check
requires explicit replacement or retirement. Deliver a changed test at a new
tracked path alongside the protected file, then rotate to that version.
Rollback requires the signed predecessor on the same verified base. Pin its
runner first and retain its tracked bytes through the rollback window.
Rollback cannot restore missing source bytes or rewind code.

The command returns a pending request and leaves the stream unchanged.
Compare its ID, hashes, gate changes and predecessor with `policy.pending`
before the owner approves through `policy.challenge` and `policy.sign`.
Drain conflicting work and resolve stale requests before retrying. Verify
the signed receipt and stream on Live before publishing.

## Trusted host deployment

Provision a dedicated operator account with a clean, immutable installation of
the Live-approved runner commit and frozen dependencies. Install Bun, Git and
Neon CLI 9.15.3 in /usr/local/bin or /usr/bin. Run with a private temporary
directory, umask 077 and a clean environment outside CI. Keep the downloaded
verified archive outside the checkout. Disable other writers before activation.
Each target owns its entire gh-pages tree including CNAME. Preserve any previews
elsewhere before switching staging to this publisher.

Set these inputs through the host's secret manager.

- MAIA_DEPLOY_HOST must equal the system hostname. MAIA_DEPLOY_TARGET is next
  or live. MAIA_DEPLOY_RUNNER is the full trusted commit SHA approved by Live.
- MAIA_COORDINATOR_URL is a direct Live PostgreSQL connection for a read-only
  role with access to delivery proof data and public.release. MAIA_LIVE_PGHOST
  and MAIA_TARGET_PGHOST pin direct Neon endpoints. They must match only for
  production. Both connections enforce TLS with full verification.
- NEON_API_KEY must permit environment reads and deployment for the designated
  project. MAIA_PAGES_TOKEN needs contents write for the selected Pages repo.
  Provision the existing gh-pages branch and custom domain first.
- Set POLAR_API_KEY and POSTMARK_SERVER_TOKEN with the prefix MAIA_NEXT_ for
  sandbox or MAIA_LIVE_ for production. For production also prefix each of
  BETTER_AUTH_SECRET, REDPILL_API_KEY,
  ZERNIO_API_KEY, ZERNIO_WEBHOOK_SECRET, MAIA_GITHUB_WEBHOOK_SECRET and
  SUPADATA_API_KEY with MAIA_LIVE_. Verify the App ID and key are already
  bound on the Live function. The host leaves both bindings untouched on Live
  and clears them on Next. Never install App or worker credentials on the host.

Run each step separately with its own target settings. Check the original
verifier run succeeded including attestation. Before staging, verify the
archive against the Live digest and the approved runner using an authenticated
GitHub CLI with read access to attestations.

```sh
bun --no-env-file scripts/provenance.ts "$ARCHIVE" "$ARTIFACT" "$MAIA_DEPLOY_RUNNER"
```

The staging adapter contract uses the trusted checkout on main and the Next
environment. It needs a Neon credential for staging. The observer separately
checks provenance again before anonymous auth probes and reporting.

```sh
bun --no-env-file delivery/deploy-host.ts apply next "$SNAPSHOT" "$ARCHIVE"
```

Have the trusted observer verify the staged snapshot from the original verifier
run and submit the observation through GitHub OIDC. Review and sign the release
in Live. Only then run the production command with the identical archive.

```sh
bun --no-env-file delivery/deploy-host.ts apply live "$SNAPSHOT" "$ARCHIVE"
```

Run the trusted observer again with the signature receipt. Only the authenticated
observation advances Live. Host output is diagnostic. Preserve the existing
attestation alerts until host provenance has been independently verified.

The host holds a per-target transaction lock and checks authorization before
each write. All database files, jobs and Neon policy must match the installed
reviewed tree. Policy or schema changes require a reviewed runner update.
Only the installed migrator runs. Neon receives the prebuilt API with bundling
disabled. After API readiness, the Live host checks the Zernio webhook and
its test delivery. The host then performs a fast-forward Pages push and
checks API identity and the served manifest. No rebuild or force push occurs.

A lost lock or failed readiness check stops the attempt. External writes can
already have completed. Inspect migration state, API identity and gh-pages
before retrying. Recheck Live authorization and reuse the exact archive only if
still authorized. Recover incompatible schema changes from a tested restore
point under operator review. Cross-service rollback is manual.

## Required before activation

- Provision the trusted publisher and the initial reviewed registry on Live.
- Bind and verify the owner-approved policy transition and its rollback.
- Provision the trusted deployment host and rehearse interruption and recovery.
- Reconcile in-flight intent IDs, check the board on staging, then verify one
  real signed delivery and measure sustained throughput under contention.

## Retirement evidence for the CI cut

### PR runner fetched locked sources and measured grouped tests

test/runner.test.ts exercises tracked sources, source substitution, per-file isolation and absent results. test/snapshot-inventory.test.ts checks inventory.

Verify real hosted execution on the trusted runner.

### PR judge accepted only authorized jobs and pinned reports

test/judge.test.ts rejects retired endpoints, stale keys and nonfinite values. delivery/exercise.ts checks authenticated HTTP submissions.

Required GitHub contexts still refer to the branch path.

### Main verdict tightened baselines and alerted on regressions

Signed policy fixes the baseline. gates/bisect.test.ts isolates bad revisions before advancement.

Automatic ratchet updates retired. Owner review of policy changes and rollback is still required.

### Branch release and deployment

test/snapshot-authorization.test.ts checks archive, consent and recovery against isolated hosts.

Real staging, independent observation and production rollback remain unverified.

### Branch bundle and site attestations

verify-snapshot.yml attests release.tar after successful verification. gates/fail-closed-release.test.ts checks the exact SHA-256, main workflow and runner identity.

Confirm real GitHub attestation issuance and verification before staging.

### Next smoke and runtime checks

gates/train-bisect.test.ts, gates/stage-deploy-fast.test.ts and gates/runtime-invariants.test.ts cover anonymous refusals, MCP challenge and zero invariant count. gates/live-stage-probes.test.ts exercises overlapping probes.

The old GitHub status timing subtraction is retired. Measure real switch and total latency independently.

### Environment credentials and integrations

gates/secrets-reach-live.test.ts and the billing, Postmark and Zernio tests check synthetic target bindings. neon-contract.yml exercises staging database, realtime and storage before observation.

Verify real environment provisioning, Live App binding and sandbox integration without exposing production keys.
Keep production on its current policy until all required controls have a verified successor.

### Fresh measurement and integrity

Every checkout verifies HEAD, the index and each tracked blob before building.
Each assignment executes again. No branch verdict cache, tracing or cross-run
reuse remains. Live recomputes the verdict set from immutable keys, reviewed
baselines and fresh readings. The release binds the snapshot, manifest, proof
and archive. The repeat-execution, changed-input and replay controls are in
test/runner.test.ts, test/snapshot-checkout.test.ts, test/judge.test.ts and
test/snapshot-recovery.test.ts.
