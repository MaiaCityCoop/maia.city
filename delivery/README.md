# I-439 · Live delivery

This is the isolated replacement under construction. No migration or runner installs it on an existing environment.

Run `TMPDIR=/private/tmp bun --no-env-file delivery/exercise.ts` with PostgreSQL 15 tools and Git 2.47 on PATH. The test creates a private Unix socket, a fresh database and a disposable Git repository. The fixture supplies review, CI, passkey and health evidence. It never uses production credentials.

## Authority

Only Live calls the SQL functions. A trusted caller must validate identity, lease, reviewed diff, immutable source, runner origin, evidence and passkey before making the corresponding call. Digest values alone prove none of those. Do not expose SQL credentials to GitHub or agents.

1. Admit reviewed changes independently. Prerequisites identify exact revisions. Superseding a prerequisite requires explicit review of its dependents. Paths carry no exclusive rights.
2. Select up to 32 eligible revisions in one transaction. Commit before calling Git. Compose in order against the last verified base. Skip conflicts. Treat a Git infrastructure error as an unsuccessful attempt.
3. Record the exact candidate and input manifest. Require the complete policy verdict set. Failed batches return in smaller groups behind already waiting work. Expiry fences late callbacks. Three singleton expirations pause that revision.
4. Stage the verified artifact. The release digest binds the candidate, policy, evidence and artifact. Consume passkey consent atomically with authorization. Require a matching deployment observation. Read board progress from Live.

One verification slot limits throughput. A five-minute cycle needs five successful changes on average for 60/hour, before retries. Independent admissions continue during verification. A database outage or a broken shared verifier can still stop progress.

## Required before activation

- Bind intake to live identity, exact review, claims, dependency changes and policy versions. Reconcile existing intent IDs and preserve history.
- Independently validate composition and signed results. Run all protected gates, including negative controls, on the required inputs. Measure sustained production-like load and failure recovery.
- Connect the board, manual delegation, real passkey challenge, artifact storage, deploy and recovery. Test rollback from an isolated migration.
- In the same cut remove old workflow dispatch, promotion branches, duplicate CI, legacy state writers and UI. Require signed approval of any changed gate coverage. Never run both coordinators on production.
