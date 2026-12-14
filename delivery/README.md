# I-439 · Live delivery

Live Postgres owns admission, policy, verification leases, releases and observations, and Live starts every step itself (`api/ops/advance.ts`): verification of what was submitted, next for what passed, live for what the owner signed, and a policy review on `policy.request`. Each start is one run of `delivery.yml` on `main`, a bounded number of times, live only once. The job asks Live for authorization again before it changes anything. `pipeline.steps` shows what Live waits for and which step is stuck. The manual dispatches below repeat a single step after someone looked at why it stopped. The two decisions that authorize changes are made on Live with a human passkey. Assignment is manual. Recording an assignment never starts a session.

## Before the first dispatch

- Review the exact trusted `main` commit. Protect the workflow and the environments it uses. Use GitHub-hosted runners and a fresh `workflow_dispatch` for every operation. A re-run has a different attempt number and is rejected. The workflow, checkout and `runner` input must agree on one full lowercase 40-character SHA. Keep `main` at that SHA through verification, staging, signing and observation.
- Set GitHub variables `MAIA_LIVE_PGHOST` and `MAIA_NEXT_PGHOST` to independently verified, distinct, direct Neon endpoint hostnames. Use project `summer-wind-84184820`, Live `br-silent-hall-bh3dqkli` and Next `br-wild-fog-bhxug8xx`. Use the direct PostgreSQL endpoint for each branch. The API, Realtime and pooled hostnames cannot substitute for these pins.
- Provision `NEON_API_KEY` for the required project operations. The trusted job uses Neon CLI 9.15.3 and verifies branch identity and the unpooled endpoint before connecting with `sslmode=verify-full`. Keep credentials out of dispatch inputs, artifacts, PR jobs and candidate code. Keep the GitHub App ID and private key on the existing Live function. It must be able to read PR reviews and dispatch the verifier.
- Confirm the existing `gh-pages` branches, custom domains and repository write access. Next uses `NEXT_PAGES_DEPLOY_KEY` for the separate staging repository. Live publishes this repository’s `gh-pages` branch with the job's own token, which ends with the job. No Pages secret is stored. A deployment replaces the target Pages tree, including CNAME. Preserve any previews independently.
- Set `POLAR_API_KEY` and `POSTMARK_MAIL_KEY` separately in the `next` and `live` environments. Live also requires `BETTER_AUTH_SECRET`, `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `MAIA_GITHUB_WEBHOOK_SECRET` and `SUPADATA_API_KEY`. Verify that the Live function retains its existing RedPill and GitHub App bindings. Keep worker tokens out of these jobs.

## Dispatch inputs

Select one operation and leave unrelated fields empty. Copy identifiers from Live and the original verification run. Always use complete lowercase hashes.

| operation | Inputs besides `operation` and `runner` | Expected result                                                                    |
| --------- | --------------------------------------- | ---------------------------------------------------------------------------------- |
| `inspect` | None                                    | Read installation status, verified base, runner and policy.                        |
| `policy`  | `base`, `review`, `policy`              | Stage one request for owner approval.                                              |
| `publish` | Optional `snapshot` and `suspect`       | Publish at most one immutable candidate. Skip up to four fully conflicted batches. |
| `next`    | `snapshot`, `artifact`, `verifier`      | Deploy the authorized package to staging.                                          |
| `live`    | Same three values as `next`             | Deploy the signed package to production.                                           |

`base` is the reviewed 40-character commit. For installation set it equal to `runner`. For an existing stream use `stream.verified`. `review` names the gate-change intent (for example `I-439`) or the signed predecessor request UUID for a rollback. `policy` is the 64-character digest from the reviewed gate plan. `snapshot` is the decimal Live snapshot ID. `artifact` is the SHA-256 of `release.tar`, without a prefix. `verifier` is the numeric GitHub run ID of the original successful `verify-snapshot.yml` run, distinct from the artifact ID and the deployment run ID.

## First installation

For the initial build only, compare the pinned preview and policy in `initial-build.yml` to the full Live inventory. Dispatch from protected main with its exact SHA. Require a successful first attempt, verify the hosted provenance against this repository, workflow, SHA and archive, then retire the workflow after the observed transition. The build issues no deployment consent.

Before the first installation, fetch the reviewed main commit and check the archive digest against independent build provenance. From the clean checkout run `bun --no-env-file scripts/initial-provenance.ts <release.tar> <archive-sha256> <reviewed-main-sha>`. This requires GitHub’s attestation for the protected initial build and checks the signed subject against the reviewed archive. Stop on any failure. Then run `bun --no-env-file delivery/bootstrap.ts <reviewed-main-sha> <release.tar> <archive-sha256>`. It compares the archive and tracked inputs without extraction. It cannot authorize installation, attest the generated code or create a release. Record the bundle, site, archive and runner hashes with the owner approval and tested rollback point.

### Hold writes during the first installation

Before migrating, stop incoming writes at every origin, including direct function access, webhooks and scheduled jobs. Drain requests and retain events for controlled replay. Confirm the hold independently with the old API, then repeat after installing the new one. The delivery migration changes the outbox index. The former writer fails even for mail with PostgreSQL error `42P10`. Restore the matching API, database, site and scheduler state together if installation fails.

Keep the private operator connection and readiness probe available. Restrict the owner session to the Live origin and controlled maintenance access. Preserve CORS preflights, authorization and the cookie relay headers. The direct page needs GET `/api/auth/passkey/generate-authenticate-options` and `/api/auth/token`, POST `/api/auth/passkey/verify-authentication` and POST `/api/op/policy.pending`, `/api/op/policy.challenge` and `/api/op/policy.sign`. Allow the API's own GET `/api/auth/jwks`. Authentication and identity resolution can write session and membership data. After installation and policy staging, use the full `reviewUrl` from the trusted job. Opening `/login/activate/` without the digest permits inspection only. This page opens the existing policy dialog without starting the board or registering an account. Sign in with an existing administrator passkey, select **Review policy** and verify all changes before the separate signing prompt. This signature covers the policy only. The first archive needs its own prior authorization.

Keep the external hold through post-sign inspection. Reopen for one manual canary once the expected runner, base, policy and outstanding effects have been verified. Reconcile held events before resuming public traffic.

## Bootstrap and policy rotation

1. Run `inspect`. If `installed` is false, stop. The probe checks required relations, functions and both active outbox fences. Review the migration ledger separately. The initial reviewed Live migrations, API with policy and snapshot operations, and passkey UI must be installed before normal delivery can authorize itself. When `installed` is true and `stream` is null, the initial policy is still required. The first install applies `env/20261213031822_delivery.sql` in one transaction. Before installing, verify that the delivery schema is absent and the migration ledger contains no earlier delivery drafts. Stop on any existing or partial installation and reconcile its history. Never drop or replace an existing schema to force installation. Observation ends leases only for signed release members. A failed observation leaves all leases intact. Confirm that the old writers are quiet, reconcile in-flight work, and check restore readiness. Never seed a stream, receipt or green result by hand.
2. Rehearse the full gate inventory at the reviewed base. Every protected source must be tracked with matching bytes. Introduce a replacement at a distinct tracked location before rotating away from a protected source. Retain the old bytes for rollback. Explicitly review each replacement or retirement.
3. Dispatch `policy`. Staging a new request cancels any unsigned predecessor. Open the successful first attempt of **Operate Live delivery** on the reviewed main commit. In the review job compare the request ID, base, runner, previous and proposed policy, check count, change count and mode with Live. The public log shows counts and hashes. Inspect the complete gate changes and predecessor on Live against your approved inventory. Open the `reviewUrl` from that verified job on the Live site and compare the full review digest. The link fragment carries the 64-character digest committing to the whole request, including the ordered changes. Treat the link as public. It grants no access. Never take the digest from the pending page itself. A different request for the same policy has a different digest. Stop on any mismatch.
4. Run `inspect` again and check `blockers` before signing. Require `active` to be null, with zero `queued` revisions, `legacyReleases` and `unobserved` green batches. Initial activation also rejects unsent `legacyEffects`, including leases and parked retries. Review `legacyChecks` against GitHub before reconciling outstanding check writes. The new adapter cannot publish them. Split retired worker effects by missing or recorded task ID (`workerRequests`, `workerReceipts`). Reconcile every `legacyPr` with GitHub while the old drain is stopped. Missing sender identity can conceal an accepted remote write, even on an expired lease. A pending PR send freezes manual changes to its branch and PR link. A current holder can share a branch name for an unlinked draft, but cannot take over an existing linked PR. A confirmed pre-send rejection (`stalePr`) keeps its audit row and frees the branch key for a fresh holder request. An uncertain GitHub write (`uncertainPr`) retains the key and blocks resubmission. Check GitHub before resolving a held request. Unclassified requests appear in `pendingPr`. Review pending `legacyMessages` from retired actors separately. They cannot dispatch through the new engine. Reconcile old effects against actual remote state before retrying. Changing `main` mid-flight can strand verification or observation on the old runner.
5. Once the checks pass, the owner uses `policy.challenge` and `policy.sign` on Live. Save the receipt displayed by Live. Run `inspect` again and compare `policyReceipt.request` and `policyReceipt.receipt` with the reviewed request ID and the displayed digest. Confirm the active runner, policy and verified base against the reviewed request before admission. If the reply is lost, inspect the signed request before considering another review. An absent or mismatched receipt requires investigation.
6. For policy rollback use the immediately preceding signed request UUID and its approved runner and policy. Both approvals must refer to the current verified base, with source bytes still available. If the required runner differs from trusted `main`, stop for a reviewed runner change. Rollback requires a fresh passkey and leaves deployed code and data unchanged.

## Manual delivery

A delegation records an assignment. The session still claims the intent before work. Another session cannot change the assignment or dependencies while a lease is active. Pinned revisions refuse reassignment and withdrawal. A draft App request keeps the assignment. A confirmed non-draft App receipt clears it and records the handoff once. If metadata was updated but draft promotion failed, reconcile GitHub before any retry. The write remains unconfirmed and the claim stays separate from the assignment.

Use `intent.claim` → `brief.delivery_base` or `intent.get` → `delivery_base` for a new feature branch. A null value means no active stream. Fetch the snapshot ref named by Live and compare the fetched commit with `verified`. Before the first snapshot, compare the fetched main commit with `verified`. Stop on any mismatch. The PR still targets main, which pins the trusted runner. Include the starting verified SHA in the PR and review the diff from that SHA to distinguish new work from previous verified changes. Live recomposes against its current base at selection time.

Keep the database tree, Neon configuration and job declarations identical to the trusted runner. Composition isolates an incompatible member before verification so the remaining members can advance. Database and host changes require a separate reviewed installation with delivery idle and the verified base and runner updated together.

The publisher checks each proposed merge against the same inventory rules as the verifier. A conflicting edit, unrelated history, unsupported file mode, absent scanner scope or invalid suite stays out of the candidate. A missing commit in the fetched checkout is listed separately in `unavailable`. Live retries that revision alone on a later publication and pauses it after three unsuccessful attempts. An empty batch with a missing commit ends the dispatch. Dispatch again with a fresh checkout. The verified base must always exist. Git and storage failures abort publication.

Read `harness.metrics` for the same half-open UTC window before and after a change. Verified members count at successful verification. Observed members count when Live observes the signed release, including members carried forward together. A lost claim, failed batch or expired attempt remains visible separately. The 60 per hour target applies to verified members. A null cost means the sampled job histories or readings cannot establish it.

1. Start a session manually and claim the intent. Check `intent.get` for current assignment, outstanding decisions and revision status. Complete the work and obtain an approved, non-draft same-repository PR into `main`. Call `intent.submit` for the exact reviewed head. Resolve decisions, dependencies, open todos and gate proposals first. Superseding a prerequisite requires fresh review of its dependents. If a repair has advanced the verified base, a holder can resubmit a failed or conflicting head with `retry_base` set to the new verified SHA from inspection. This requires the original approval and dependencies, preserves the failed snapshot and queues fresh verification at width one. Ordinary repeated submissions leave the state unchanged.
   If a verified PR closes before signature, open the replacement directly on GitHub and obtain approval on that PR to main in the same repository with the identical branch and commit. Live refuses `intent.pr` for a pinned revision. Reconcile pending PR writes before submission. The current holder calls `intent.submit` with that head, the current `revision_review` from `intent.get` in `refresh_review` and the new number in `replacement_pr`. Live checks both PRs together and retains the original admission. The signer sees the full PR history and must request a fresh challenge. A merged, missing or changed head cannot use this recovery. If a replacement is also closed, use the latest effective digest returned by submission. Never change a signed grant through this operation.

2. Dispatch `publish`. Live leases up to 32 eligible revisions against the verified base. Composition isolates conflicting revisions. If a batch contains only conflicts, publication continues with a fresh lease. After four such batches the operator returns `limitReached` with `resume` set to `publish`. Dispatch again to continue. An infrastructure failure invalidates the attempt. Never overwrite an existing snapshot ref. The Live outbox requests `verify-snapshot.yml` on `main`. Wait for Live to record green and for successful artifact attestation. The ten-minute lease includes queue and verification time.
3. Run `inspect` and save the complete `stageable` object. If it is null, no staging candidate is listed. Dispatch `next` with its snapshot, artifact and verifier. After deployment, dispatch the independent staging observation described below. Verify that Live recorded it before requesting consent. A newer green snapshot supersedes an unsigned stage. An outstanding signed release must be observed before another can be staged.
4. Review `release.pending` on Live. Consent includes every successful, non-conflicting member since the last observed deployment. Confirm the gate changes, candidate, proof, staging evidence and archive. The owner signs through `release.challenge` and `release.sign`.
5. Confirm that `inspect.signed` matches the saved identifiers. Dispatch `live` with the identical snapshot, artifact and verifier. After deployment, dispatch the production observation. Confirm the Live API response to `GET /release/<candidate SHA>` shows `observed` for the exact candidate and check the board before marking delivery complete. A successful deploy command alone cannot advance Live.

The delivery run ends with the observation, in a job without deployment credentials. To repeat one by hand, dispatch **Observe Live snapshot on next or live** (`stage-snapshot.yml`) on the same `main` revision. It requires the exact snapshot, candidate, manifest, artifact and verifier. Staging omits the signature and runs the Next adapter contract. For production obtain the receipt from the authorized `release.status` query for this candidate and supply it as `signature`. Inspection deliberately omits signatures and passkey data. The observer verifies provenance, anonymous API and MCP protection, API identity and site manifest, then sends OIDC evidence to `snapshot.stage` or `snapshot.observe`. Confirm that Live accepted the evidence for the intended target.

## Recovery and capacity

Before the first signature, the holder can call `intent.submit` with the same head and `refresh_review` set to the last accepted review digest. Live reconstructs the original approval, requires a fresh approval on the identical PR and dependencies, and invalidates earlier review challenges. Obtain a fresh review digest from the board before signing.

After signing, if a review was withdrawn before any Live deployment grant, obtain fresh approvals on the exact same PRs and heads. The original signer can choose **Check renewed approvals** under Proposal, inspect the unchanged stage and archive, then **Renew consent** with a passkey. The three release operations use `renew: true` for this review. A new receipt supersedes the archived signature. Recheck `release.status` before dispatching step 5. Changed inputs, older signatures without a recorded unused grant, or any issued grant (even if its response was lost) block renewal. Reconcile possible effects separately and never clear the marker by hand.

A deployment takes a per-target transaction lock and rechecks authorization before writes. Run only the trusted checkout’s `api/migrate.ts` after verifying the archived migrations against that checkout. The archive excludes executable migration code. The Neon policy must match the reviewed jobs and configuration. The prebuilt API is deployed without bundling. API readiness, the production Zernio check and a fast-forward Pages push can fail independently. After interruption inspect migrations, API health, Pages and recorded evidence before any fresh dispatch. If the package is already deployed, reconcile observation first. Reuse an archive only while Live still authorizes it. Restore incompatible schema changes under separate operator review.

After a measured failure, if a diagnostic points to a single revision, dispatch `publish` with the failed `snapshot` ID and its `suspect` change ID. Use the IDs from the previous publish result. Live can group the other revisions once when at least three measured changes are still ready on the same base, runner and policy. Stale or inapplicable hints fall back to ordinary splitting. That retry can precede new arrivals once. The suspect stays ready for singleton verification. Both groups must earn fresh proof. A failed hinted batch returns to normal splitting.

One verification slot serves the stream. At five minutes per successful batch, 60 intents per hour requires five successful members per batch before retries. Measure queue and verification time, successful members, retries, conflicts and observed deployment latency. Failed batches return in smaller groups behind waiting work. Three singleton expirations pause that revision. An expired lease is reclaimed by the next selection. A lost dispatch receipt must never trigger a second send for the same lease. Compare `awaitingReceipt` with the assigned run on GitHub. Inspect `uncertainDispatch` and `staleDispatch` separately. The former may have started on GitHub. A confirmed composition failure before dispatch or an authenticated failure of an assigned run makes the lease immediately reclaimable by the next publish. Only Live can select its successor.

## Isolated verification

Run `LC_ALL=C TMPDIR=/private/tmp bun --no-env-file delivery/exercise.ts` with PostgreSQL 15 tools and Git 2.47 on PATH. The test creates a private Unix socket, a fresh database and a disposable Git repository. Real Bun tests run on the composed file. The fixture supplies review, runner identity, passkey and health evidence. It never uses production credentials.

## Gate identity

### Propose source changes

An admin holding the intent claim calls `gate.from_branch` with exactly `{ intent, commit, entries: [{ gate, expected_def_hash, source_hash }] }`. Use the full 40-character lowercase Git commit SHA on the claimed branch. Live reads the chosen files at that commit. It no longer selects gates from a branch diff.

- Read `gate.get` for each active gate. Use its UUID as `gate` and its current active `def_hash` as `expected_def_hash`. This BLAKE3 digest covers the stored runner, specification including the path and optional test name, rule, tolerance and source hash.
- Compute `source_hash` as BLAKE3 over the exact new file bytes at the commit. Both hash fields require 64 lowercase hexadecimal characters. Git object IDs and abbreviated display hashes are invalid here.
- Include one entry per active gate sharing each mounted file, even when filters differ. They share the new source hash and each supplies its own current definition hash. Refresh the full set if the claim, branch or definitions change.
- Use `gate.define` for new gates and `gate.retire` for explicit retirements. Deleting a file never retires its gate. Proposals require separate policy approval.

### Verify the proposed policy

For one local pass use `bun --no-env-file run gates:changed --pre-push <head> <policy> <sha256> <preview.json>` with the reviewed commit, policy digest and SHA-256 of the full external preview. This runs CI's build and quality lanes and gives the complete Bun inventory to the two measurement lanes once. Use `bun run gates:changed preview.json [G-1,G-2]` for diagnostics. Linux x64 is required for the proof. A missing proof is reported as unavailable. Only Live can accept a verification result.

Save one `gate.preview` result for the intent, directly or as a single successful MCP response. Run `bun --no-env-file delivery/rehearse.ts preview.json` in the clean checkout of the reviewed base. Use full 64-character definition and source hashes. The command reconstructs each definition, verifies the source bytes against the tracked Git tree and prints the base SHA, policy digest and review map. Rehearsal grants no approval.

For a proposed integration, use a disposable clean clone with the canonical HTTPS origin. Fetch main and the current GitHub PR head and merge refs into `refs/remotes/origin/main`, `refs/remotes/origin/pr/<number>/head` and `refs/remotes/origin/pr/<number>/merge` together. Detach at the merge commit. Run the independently reviewed runner's `delivery/rehearse.ts preview.json integration.json` from that checkout. Supply both files from outside the candidate. Pin `repository`, `headRepository`, numeric `pr`, `base`, `head`, `merge` and `tree` from independent review. Use full commit and tree IDs. Recheck the refs after measurement and discard results on movement. This checks local provenance and inventory only. It cannot authenticate approvals, post a required check or authorize landing.

The execution version covers the source bytes, runner, filter, rule and tolerance. The checkout manifest binds the version to a location and baseline for execution. A move preserves the execution version but changes the stored definition hash and invalidates placement-specific evidence. The proof covers measured values, limits, snapshot, manifest and artifact. The manifest includes the tree, dependencies, toolchain, runner and environment.

The publisher and measurement job compare browser tests, their server, shared test helpers and fixtures with the reviewed runner by Git mode and blob. Changes to those inputs require a runner review. New standalone Bun suites enter the measured inventory automatically. Workspace setup must generate the route metadata and app configuration successfully before measurement.

## Linux rehearsal before activation

Use a reviewed draft SHA and a sanitized, full-hash gate preview for that exact tree. Run the offline command above first. From a disposable detached checkout of the draft, create a single child commit adding only the regular file `.rehearsal-preview.json` with that preview. The preview will be visible in Git history. Do not include credentials, source exports or unrelated MCP results.

Push that child once to a new `refs/heads/rehearse/<40-character draft SHA>` in this repository. The read-only workflow verifies the parent and sole addition before running the draft's own trusted setup. Both runner and candidate checkouts use the parent commit. Only the isolated measurement subprocess receives that parent as its synthetic GITHUB_SHA. The rehearsal uses the same sandbox, build, verification inputs, measurement command, artifact validation and verdict calculation as the snapshot path. Compare the logged policy digest and candidate SHA with the offline review. The log records the archive digest and check count. No artifact is published, no Live proof is submitted and no approval is granted. The 30-minute diagnostic timeout does not extend the Live lease.

## Report authentication

Live installs the obligations and policy in one transaction. Each composed snapshot accepts one assignment to a GitHub run, attempt and trusted main commit. The reporting job requests a short-lived OIDC token whose audience covers the entire report. The planning job uses a separate audience to request the exact authorized checks. The measurement job has no OIDC permission. Keep candidate execution isolated from reporting. Live verifies the token, reconstructs the obligations and computes all verdicts from raw measurements. PostgreSQL accepts a single completion while the exact assignment is current.

The Live API handles POST /ci/snapshot.plan and /ci/snapshot.report. The exercise signs tokens with a disposable RSA key, races two submissions, and runs both trusted commands over loopback HTTP. Live requests one verifier run against main through the shared GitHub outbox. A lost receipt leaves the attempt pending until its lease expires. The runner verifies every protected source in the committed tree before the sandbox builds the release. The public Live API and Realtime addresses are pinned in `api/urls.ts`. The reporting job verifies the package and candidate and binds the entire archive digest to the evidence. Staging and deployment must verify provenance and use the exact same bytes. GitHub dispatch, the Linux sandbox, the production issuer and deployment still need end-to-end testing.

## Release package

The trusted measurement job needs the verified candidate checkout, dependencies installed from the frozen lockfile without lifecycle scripts, the Linux gate sandbox, Bun and Python 3. It reads the public Live endpoints from the trusted `api/urls.ts` and uses the candidate SHA as the site version. It receives no deployment credentials.

`buildRelease(ws, output, candidate)` builds the Node 24 API, the Bun migration program and the static site in one isolated view without network access. `archiveCommand(candidate)` emits a sorted USTAR stream of those outputs, the site SHA-256 manifest, migrations and locks, seed, Neon config and jobs, package metadata and commit ID. The same files produce identical archive bytes. Run `verifyArtifact` against the approved archive digest before using it. The site targets Live even during staging. Prevent staged browser tests from writing to Live.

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
