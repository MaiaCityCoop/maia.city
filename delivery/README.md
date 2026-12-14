# I-439 · Live delivery

Live Postgres owns admission, policy, verification leases, releases and observations, and Live starts every step itself (`api/ops/advance.ts`): verification of what was submitted, next for what passed, live for what the owner signed, and a policy review on `policy.request`. Each start is one run of `delivery.yml` on `main`, a bounded number of times, live only once. The job asks Live for authorization again before it changes anything. `pipeline.steps` shows what Live waits for and which step is stuck. The manual dispatches below repeat a single step after someone looked at why it stopped. The two decisions that authorize changes are made on Live with a human passkey. Assignment is manual. Recording an assignment never starts a session.

## Before the first dispatch

- Review the exact trusted `main` commit. Protect the workflow and the environments it uses. Use GitHub-hosted runners and a fresh `workflow_dispatch` for every operation. A re-run has a different attempt number and is rejected. The workflow, checkout and `runner` input must agree on one full lowercase 40-character SHA. Keep `main` at that SHA through verification, staging, signing and observation.
- Set GitHub variables `MAIA_LIVE_PGHOST` and `MAIA_NEXT_PGHOST` to independently verified, distinct, direct Neon endpoint hostnames. Use project `summer-wind-84184820`, Live `br-silent-hall-bh3dqkli` and Next `br-wild-fog-bhxug8xx`. Use the direct PostgreSQL endpoint for each branch. The API, Realtime and pooled hostnames cannot substitute for these pins.
- Provision `NEON_API_KEY` for the required project operations. The trusted job uses Neon CLI 9.15.3 and verifies branch identity and the unpooled endpoint before connecting with `sslmode=verify-full`. Keep credentials out of dispatch inputs, artifacts, PR jobs and candidate code. Keep the GitHub App ID and private key on the existing Live function. It must be able to read PR reviews and dispatch the verifier.
- Confirm the existing `gh-pages` branches, custom domains and repository write access. Next uses `NEXT_PAGES_DEPLOY_KEY` for the separate staging repository. Live publishes this repository’s `gh-pages` branch with the job's own token, which ends with the job. No Pages secret is stored. A deployment replaces the target Pages tree, including CNAME. Preserve any previews independently.
- Set `POLAR_API_KEY` and `POSTMARK_MAIL_KEY` separately in the `next` and `live` environments. Live also requires `BETTER_AUTH_SECRET`, `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `MAIA_GITHUB_WEBHOOK_SECRET` and `SUPADATA_API_KEY`. Verify that the Live function retains its existing RedPill and GitHub App bindings. The live job also passes `MAIA_CLOUD_WORKER_FIRE_TOKEN`, `_2` and `_3`, with which Live starts a cloud worker on a person's decision (I-459). They are optional: a missing one never holds back a delivery, and next never gets one.

## Dispatch inputs

Select one operation and leave unrelated fields empty. Copy identifiers from Live and the original verification run. Always use complete lowercase hashes.

| operation | Inputs besides `operation` and `runner` | Expected result                                                                    |
| --------- | --------------------------------------- | ---------------------------------------------------------------------------------- |
| `inspect` | None                                    | Read installation status, verified base, runner and policy.                        |
| `policy`  | `base`, `review`, `policy`              | Stage one new delivery tool for owner approval.                                    |
| `publish` | Optional `snapshot` and `suspect`       | Publish at most one immutable candidate. Skip up to four fully conflicted batches. |
| `next`    | `snapshot`, `artifact`, `verifier`      | Deploy the authorized package to staging.                                          |
| `live`    | Same three values as `next`             | Deploy the signed package to production.                                           |

`base` is the reviewed 40-character commit. For installation set it equal to `runner`. For an existing stream use `stream.verified`. `review` names the intent that asks for the tool (for example `I-439`). `policy` is the 64-character digest of the set of checks in force, which a new tool never changes. `snapshot` is the decimal Live snapshot ID. `artifact` is the SHA-256 of `release.tar`, without a prefix. `verifier` is the numeric GitHub run ID of the original successful `verify-snapshot.yml` run, distinct from the artifact ID and the deployment run ID.

## Bootstrap and policy rotation

1. Run `inspect`. If `installed` is false, stop. The probe checks required relations, functions and both active outbox fences. Review the migration ledger separately. The initial reviewed Live migrations, API with policy and snapshot operations, and passkey UI must be installed before normal delivery can authorize itself. When `installed` is true and `stream` is null, the initial policy is still required. The first install applies `env/20261213031822_delivery.sql` in one transaction. Before installing, verify that the delivery schema is absent and the migration ledger contains no earlier delivery drafts. Stop on any existing or partial installation and reconcile its history. Never drop or replace an existing schema to force installation. Observation ends leases only for signed release members. A failed observation leaves all leases intact. Confirm that the old writers are quiet, reconcile in-flight work, and check restore readiness. Never seed a stream, receipt or green result by hand.
2. Rehearse the full gate inventory at the reviewed base. Every protected source must be tracked with matching bytes. Introduce a replacement at a distinct tracked location before rotating away from a protected source. Retain the old bytes for rollback. Explicitly review each replacement or retirement.
3. Dispatch `policy`. Staging a new request cancels any unsigned predecessor. Open the successful first attempt of **Operate Live delivery** on the reviewed main commit. In the review job compare the request ID, base, runner, previous and proposed policy, check count, change count and mode with Live. The public log shows counts and hashes. The owner reviews the new tool on the board, with the diff to the one at work. The card shows the start of the review digest. Compare it with the digest in that job's log, which commits to the whole request, including the ordered changes. Live binds the passkey to the digest the card shows and refuses any other. A different request for the same policy has a different digest. Stop on any mismatch.
4. Run `inspect` again and check `blockers` before signing. Require `active` to be null, with zero `queued` revisions, `legacyReleases` and `unobserved` green batches. Initial activation also rejects unsent `legacyEffects`, including leases and parked retries. Review `legacyChecks` against GitHub before reconciling outstanding check writes. The new adapter cannot publish them. Split retired worker effects by missing or recorded task ID (`workerRequests`, `workerReceipts`). Reconcile every `legacyPr` with GitHub while the old drain is stopped. Missing sender identity can conceal an accepted remote write, even on an expired lease. A pending PR send freezes manual changes to its branch and PR link. A current holder can share a branch name for an unlinked draft, but cannot take over an existing linked PR. A confirmed pre-send rejection (`stalePr`) keeps its audit row and frees the branch key for a fresh holder request. An uncertain GitHub write (`uncertainPr`) retains the key and blocks resubmission. Check GitHub before resolving a held request. Unclassified requests appear in `pendingPr`. Review pending `legacyMessages` from retired actors separately. They cannot dispatch through the new engine. Reconcile old effects against actual remote state before retrying. Changing `main` mid-flight can strand verification or observation on the old runner.
5. Once the checks pass, the owner uses `policy.challenge` and `policy.sign` on Live. Run `inspect` again and compare `policyReceipt.request` with the reviewed request ID. Confirm the active runner, policy and verified base against the reviewed request before admission. If the reply is lost, inspect the signed request before considering another review. An absent receipt requires investigation.
6. A tool is replaced only by another signed tool. To go back, revert it on `main` and sign that commit. The set of checks in force never changes here, and a request that carries a check change is refused (`checks_travel`).

## Manual delivery

A delegation records an assignment. The session still claims the intent before work. Another session cannot change the assignment or dependencies while a lease is active. Pinned revisions refuse reassignment and withdrawal. A draft App request keeps the assignment. A confirmed non-draft App receipt clears it and records the handoff once. If metadata was updated but draft promotion failed, reconcile GitHub before any retry. The write remains unconfirmed and the claim stays separate from the assignment.

Use `intent.claim` → `brief.delivery_base` or `intent.get` → `delivery_base` for a new feature branch. A null value means no active stream. Fetch the snapshot ref named by Live and compare the fetched commit with `verified`. Before the first snapshot, compare the fetched main commit with `verified`. Stop on any mismatch. The PR still targets main, which pins the trusted runner. Include the starting verified SHA in the PR and review the diff from that SHA to distinguish new work from previous verified changes. Live recomposes against its current base at selection time.

Keep the database tree, Neon configuration and job declarations identical to the trusted runner. Composition isolates an incompatible member before verification so the remaining members can advance. Database and host changes require a separate reviewed installation with delivery idle and the verified base and runner updated together.

The publisher checks each proposed merge against the same inventory rules as the verifier. A conflicting edit, unrelated history, unsupported file mode, absent scanner scope or invalid suite stays out of the candidate. A missing commit in the fetched checkout is listed separately in `unavailable`. Live retries that revision alone on a later publication and pauses it after three unsuccessful attempts. An empty batch with a missing commit ends the dispatch. Dispatch again with a fresh checkout. The verified base must always exist. Git and storage failures abort publication.

Read `harness.metrics` for the same half-open UTC window before and after a change. Verified members count at successful verification. Observed members count when Live observes the signed release, including members carried forward together. A lost claim, failed batch or expired attempt remains visible separately. The 60 per hour target applies to verified members. A null cost means the sampled job histories or readings cannot establish it.

1. Live drives a finished intent itself (`api/ops/self-drive.ts`, I-462). The builder says READY with `intent.ready` for the exact head of its non-draft same-repository PR into `main`. Live starts one reviewer for every READY and counts only that session's verdict, or a person's, as the approval of that head, and submits it. The newest READY counts, older ones are void. An open question, a withdrawal or a change asked for on GitHub stops every later stage until it is settled. The manual way remains: start a session, claim the intent, check `intent.get` for current assignment, outstanding decisions and revision status, and call `intent.submit` for the exact head that live or a person on GitHub approved. Resolve decisions, dependencies and open todos first. Gate proposals travel along. A commit that contains the verified one of the same intent takes its place while that is unsigned (`api/ops/submission.ts`, makeWay): a release that holds both counts the approval of the later one, and dependents keep theirs, pinned to the repaired commit and verified with it. Superseding a prerequisite in any other way requires fresh review of its dependents. If a repair has advanced the verified base, a holder can resubmit a failed or conflicting head with `retry_base` set to the new verified SHA from inspection. This requires the original approval and dependencies, preserves the failed snapshot and queues fresh verification at width one. Ordinary repeated submissions leave the state unchanged.
   The next steps are for an intent without READY, approved on GitHub. After READY, reopen the same PR or say READY again. If a verified PR closes before signature, open the replacement directly on GitHub and obtain approval on that PR to main in the same repository with the identical branch and commit. Live refuses `intent.pr` for a pinned revision. Reconcile pending PR writes before submission. The current holder calls `intent.submit` with that head, the current `revision_review` from `intent.get` in `refresh_review` and the new number in `replacement_pr`. Live checks both PRs together and retains the original admission. The signer sees the full PR history and must request a fresh challenge. A merged, missing or changed head cannot use this recovery. If a replacement is also closed, use the latest effective digest returned by submission. Never change a signed grant through this operation.

2. Dispatch `publish`. Live leases up to 32 eligible revisions against the verified base. Composition isolates conflicting revisions. If a batch contains only conflicts, publication continues with a fresh lease. After four such batches the operator returns `limitReached` with `resume` set to `publish`. Dispatch again to continue. An infrastructure failure invalidates the attempt. Never overwrite an existing snapshot ref. The Live outbox requests `verify-snapshot.yml` on `main`. Wait for Live to record green and for successful artifact attestation. The ten-minute lease includes queue and verification time.
3. Run `inspect` and save the complete `stageable` object. If it is null, no staging candidate is listed. Dispatch `next` with its snapshot, artifact and verifier. After deployment, dispatch the independent staging observation described below. Verify that Live recorded it before requesting consent. A newer green snapshot supersedes an unsigned stage. An outstanding signed release must be observed before another can be staged.
4. Review `release.pending` on Live. Consent includes every successful, non-conflicting member since the last observed deployment. Confirm the gate changes, candidate, proof, staging evidence and archive. The owner signs through `release.challenge` and `release.sign`.
5. Confirm that `inspect.signed` matches the saved identifiers. Dispatch `live` with the identical snapshot, artifact and verifier. After deployment, dispatch the production observation. Confirm the Live API response to `GET /release/<candidate SHA>` shows `observed` for the exact candidate and check the board before marking delivery complete. A successful deploy command alone cannot advance Live.

The delivery run ends with the observation, in a job without deployment credentials. That job and the staging contract start beside the deployment and wait (`delivery/wait.ts`): the contract until next serves the candidate, the observer until this run's deploy job, and on next its contract, succeeded. A wait that hears of a failure or runs out of time ends red. To repeat one by hand, dispatch **Observe Live snapshot on next or live** (`stage-snapshot.yml`) on the same `main` revision. It requires the exact snapshot, candidate, manifest, artifact and verifier. Staging omits the signature and runs the Next adapter contract. For production obtain the receipt from the authorized `release.status` query for this candidate and supply it as `signature`. Inspection deliberately omits signatures and passkey data. The observer verifies provenance, anonymous API and MCP protection, API identity and site manifest, then sends OIDC evidence to `snapshot.stage` or `snapshot.observe`. Confirm that Live accepted the evidence for the intended target.

## Front door

Built, and switched off in both environments (`FRONT_DOOR` in `delivery/front-door.ts`). While it is off a delivery replaces `api` as described above. I-461 holds the design and what must be measured before it is switched on.

With it on, `api` is the front door and `apia` and `apib` each hold one version. `delivery.front_door` is one row in the target's own database and names the version that answers. A delivery claims the free name, installs there, asks that version directly until it answered five times in a row and refused every call without a proof, confirms the authorization again and only then switches. The door sends every request with a short-lived proof for one commit and bundle. A version answers 421 to anything else, so an unfinished installation, an old copy Neon still remembers and a direct call all reach nobody.

- **Failed before the switch:** the active version goes on answering. Dispatch the same operation again.
- **Overtaken by another delivery:** the older one ends red with "Another delivery took the front door". The generation in `GET /door` and the commit show what answers.
- **503 `no_version`:** the pointer is empty or could not be read for a minute, or the active name holds another version than the pointer says. Deliver the active release again.
- **Undo:** `undoSwitch` in `delivery/pointer.ts` goes back once, as long as the version before is still installed and no migration ran since. Starting a delivery ends that possibility. No operation calls it yet. On live it will need a passkey.
- **The door itself** is built from the trusted checkout. It is installed if anything it is made of differs from what `GET /door` tells: its code, the schedule or the key. That installation waits for Neon's switch.
- **A rotated Realtime secret:** deliver once. The release first becomes `api` itself, then goes behind a new door, so nobody sees a gap. That delivery waits for Neon's switch twice, and the version before it cannot come back.
- **Switching off:** with `FRONT_DOOR` off the next delivery installs the API as `api` again, as without a door.

Before live is switched on, a person gives `apia` and `apib` there the three keys that only the live function holds: `MAIA_BOT_APP_ID`, `MAIA_BOT_PRIVATE_KEY` and `REDPILL_API_KEY`. A version without them refuses to start and is never switched on.

## Recovery and capacity

Before the first signature, the holder can call `intent.submit` with the same head and `refresh_review` set to the last accepted review digest. Live reconstructs the original approval, requires a fresh approval on the identical PR and dependencies, and invalidates earlier review challenges. Obtain a fresh review digest from the board before signing.

After signing, if a review was withdrawn before any Live deployment grant, obtain fresh approvals on the exact same PRs and heads. The original signer can choose **Check renewed approvals** under Proposal, inspect the unchanged stage and archive, then **Renew consent** with a passkey. The three release operations use `renew: true` for this review. A new receipt supersedes the archived signature. Recheck `release.status` before dispatching step 5. Changed inputs, older signatures without a recorded unused grant, or any issued grant (even if its response was lost) block renewal. Reconcile possible effects separately and never clear the marker by hand.

A deployment takes a per-target transaction lock and rechecks authorization before writes. Run only the trusted checkout’s `api/migrate.ts` after verifying the archived migrations against that checkout. The archive excludes executable migration code. The Neon policy must match the reviewed jobs and configuration. The prebuilt API is deployed without bundling. On next the site is pushed beside the API. On live it is pushed only after the new API answered and Live confirmed the signature again, with the Zernio check beside it: a failed check fails the job but can leave the new site up, unobserved. API readiness, the production Zernio check and a fast-forward Pages push can fail independently. After interruption inspect migrations, API health, Pages and recorded evidence before any fresh dispatch. If the package is already deployed, reconcile observation first. Reuse an archive only while Live still authorizes it. Restore incompatible schema changes under separate operator review.

After a measured failure, if a diagnostic points to a single revision, dispatch `publish` with the failed `snapshot` ID and its `suspect` change ID. Use the IDs from the previous publish result. Live can group the other revisions once when at least three measured changes are still ready on the same base, runner and policy. Stale or inapplicable hints fall back to ordinary splitting. That retry can precede new arrivals once. The suspect stays ready for singleton verification. Both groups must earn fresh proof. A failed hinted batch returns to normal splitting.

One verification slot serves the stream. At five minutes per successful batch, 60 intents per hour requires five successful members per batch before retries. Measure queue and verification time, successful members, retries, conflicts and observed deployment latency. Failed batches return in smaller groups behind waiting work. Three singleton expirations pause that revision. An expired lease is reclaimed by the next selection. A lost dispatch receipt must never trigger a second send for the same lease. Compare `awaitingReceipt` with the assigned run on GitHub. Inspect `uncertainDispatch` and `staleDispatch` separately. The former may have started on GitHub. A confirmed composition failure before dispatch or an authenticated failure of an assigned run makes the lease immediately reclaimable by the next publish. Only Live can select its successor.

## Checks travel with their intent

An intent carries its check changes (I-467). There is one set of checks, always derived in `api/ops/policy-plan.ts`: what is in force on live plus the net changes of the intents that wait for a release. Nothing stores a second copy.

1. `intent.submit` admits an intent with pending changes and pins them. One that Live cannot derive is refused with its reason.
2. `publish` lays each member's changes over the set, in order. Every check must then be in the merged tree with exactly its declared bytes. A second change of the same check, other bytes, or a version looser than the one in force is a conflict of that member. A failing member leaves with its changes.
3. The snapshot is judged by its own set. A changed or removed Security check also runs in its old version: last, alone, in its own process, on the new tree. Live sends those bytes with the assignment. What an old version says is bound by the manifest and the proof and decides nothing. It is a hint: candidate code can influence a test process.
4. The card names every difference between the set in force and the new one, Security first and never folded. The digest and the passkey cover these lines. A missing or changed old result refuses the review. One that did not run counts as failed.
5. Before live receives anything, and again in the observation's transaction, Live compares the signed changes with what it derives. Only an observed release moves the set in force. Its history row in `delivery.policy_request` carries the release's receipt.

To take out an unsigned change, do not sign and submit a change that puts the check back. Every snapshot runs its whole set on the whole tree, so the restored check also judges what was built in between. Until then the unsigned version is part of the verified base, never of what is in force.

What judges does not travel. `pinned()` in `delivery/support.ts` lists it: the delivery tool, the workflows, the code that derives, judges, signs and shows checks, their tests, every helper, fixture and golden file. An intent that touches one stays out of the snapshot. It changes through a reviewed merge to `main` and the tool's own signature. Only a metric that is itself a declared check may differ from `main`, and not while another check or helper imports it.

### When a verified snapshot can never be released

The worst state is a green snapshot that cannot be released while the repair touches a pinned file: a new tool cannot be signed beside it (`delivery_busy`), and the repair is refused without one. `delivery/way-back/free-the-base.sql` takes every unsigned, unobserved snapshot out and puts the verified tip back on the last observed release. A person runs it by hand, in one transaction, only with the owner's word, and only after reading what it prints. It refuses while something is being verified, while a signed release is not observed, and when the chain back to the last release has a gap. Nothing live serves or enforces changes. Afterwards sign the repaired tool, then submit the intents again with commits that contain it.

## Gate identity

### Propose source changes

An admin holding the intent claim calls `gate.from_branch` with exactly `{ intent, commit, entries: [{ gate, expected_def_hash, source_hash }] }`. Use the full 40-character lowercase Git commit SHA on the claimed branch. Live reads the chosen files at that commit. It no longer selects gates from a branch diff.

- Read `gate.get` for each active gate. Use its UUID as `gate` and its current active `def_hash` as `expected_def_hash`. This BLAKE3 digest covers the stored runner, specification including the path and optional test name, rule, tolerance and source hash.
- Compute `source_hash` as BLAKE3 over the exact new file bytes at the commit. Both hash fields require 64 lowercase hexadecimal characters. Git object IDs and abbreviated display hashes are invalid here.
- Include one entry per active gate sharing each mounted file, even when filters differ. They share the new source hash and each supplies its own current definition hash. Refresh the full set if the claim, branch or definitions change.
- Use `gate.define` for new gates and `gate.retire` for explicit retirements. Deleting a file never retires its gate. A proposal travels with its intent (see Checks travel with their intent).

### Verify the proposed policy

For one local pass use `bun --no-env-file run gates:changed --pre-push <head> <policy> <sha256> <preview.json>` with the reviewed commit, policy digest and SHA-256 of the full external preview. This runs CI's build and quality lanes and gives the complete Bun inventory to the two measurement lanes once. Use `bun run gates:changed preview.json [G-1,G-2]` for diagnostics. Linux x64 is required for the proof. A missing proof is reported as unavailable. Only Live can accept a verification result.

Save one `gate.preview` result for the intent, directly or as a single successful MCP response. Run `bun --no-env-file delivery/rehearse.ts preview.json` in the clean checkout of the reviewed base. Use full 64-character definition and source hashes. The command reconstructs each definition, verifies the source bytes against the tracked Git tree and prints the base SHA, policy digest and review map. Rehearsal grants no approval.

For a proposed integration, use a disposable clean clone with the canonical HTTPS origin. Fetch main and the current GitHub PR head and merge refs into `refs/remotes/origin/main`, `refs/remotes/origin/pr/<number>/head` and `refs/remotes/origin/pr/<number>/merge` together. Detach at the merge commit. Run the independently reviewed runner's `delivery/rehearse.ts preview.json integration.json` from that checkout. Supply both files from outside the candidate. Pin `repository`, `headRepository`, numeric `pr`, `base`, `head`, `merge` and `tree` from independent review. Use full commit and tree IDs. Recheck the refs after measurement and discard results on movement. This checks local provenance and inventory only. It cannot authenticate approvals, post a required check or authorize landing.

The execution version covers the source bytes, runner, filter, rule and tolerance. The checkout manifest binds the version to a location and baseline for execution. A move preserves the execution version but changes the stored definition hash and invalidates placement-specific evidence. The proof covers measured values, limits, snapshot, manifest and artifact. The manifest includes the tree, dependencies, toolchain, runner and environment.

The publisher and measurement job compare browser tests, their server, shared test helpers and fixtures with the reviewed runner by Git mode and blob. Changes to those inputs require a runner review. New standalone Bun suites enter the measured inventory automatically. Workspace setup must generate the route metadata and app configuration successfully before measurement.

## Report authentication

Live installs the obligations and policy in one transaction. Each composed snapshot accepts one assignment to a GitHub run, attempt and trusted main commit. The reporting job requests a short-lived OIDC token whose audience covers the entire report. The planning job uses a separate audience to request the exact authorized checks. The measurement job has no OIDC permission. Keep candidate execution isolated from reporting. Live verifies the token, reconstructs the obligations and computes all verdicts from raw measurements. PostgreSQL accepts a single completion while the exact assignment is current.

The Live API handles POST /ci/snapshot.plan and /ci/snapshot.report. Live requests one verifier run against main through the shared GitHub outbox. A lost receipt leaves the attempt pending until its lease expires. The runner verifies every protected source in the committed tree before the sandbox builds the release. The public Live API and Realtime addresses are pinned in `api/urls.ts`. The reporting job verifies the package and candidate and binds the entire archive digest to the evidence. Staging and deployment must verify provenance and use the exact same bytes. GitHub dispatch, the Linux sandbox, the production issuer and deployment still need end-to-end testing.

## Release package

The trusted measurement job needs the verified candidate checkout, dependencies installed from the frozen lockfile without lifecycle scripts, the Linux gate sandbox, Bun and Python 3. It reads the public Live endpoints from the trusted `api/urls.ts` and uses the candidate SHA as the site version. It receives no deployment credentials.

`buildRelease(ws, output, candidate)` builds the Node 24 API, the Bun migration program and the static site in one isolated view without network access. `archiveCommand(candidate)` emits a sorted USTAR stream of those outputs, the site SHA-256 manifest, migrations and locks, seed, Neon config and jobs, package metadata and commit ID. The same files produce identical archive bytes. Run `verifyArtifact` against the approved archive digest before using it. The site targets Live even during staging. Prevent staged browser tests from writing to Live.

## Retirement evidence for the CI cut

### PR runner fetched locked sources and measured grouped tests

test/runner.test.ts exercises tracked sources, source substitution, per-file isolation and absent results. test/snapshot-inventory.test.ts checks inventory.

Verify real hosted execution on the trusted runner.

### PR judge accepted only authorized jobs and pinned reports

test/judge.test.ts rejects retired endpoints, stale keys and nonfinite values. gates/snapshot-trust.test.ts checks authenticated HTTP submissions.

Required GitHub contexts still refer to the branch path.

### Main verdict tightened baselines and alerted on regressions

Signed policy fixes the baseline. gates/bisect.test.ts isolates bad revisions before advancement.

Automatic ratchet updates retired. Every changed check is on the release card the owner signs.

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
