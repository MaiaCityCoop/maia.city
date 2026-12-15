-- The self-built intent pipeline is gone (2026-12-15): GitHub Actions deploys again, and live runs
-- the code without it, so nothing that runs reads these any more. Its schema,
-- tables and rows go with it. Kept: the trace table (the actor engine's step records), ref (artifact
-- authorship), and the one outbox with its product adapters.

-- 1. The triggers that tie product tables to the delivery schema.
DROP TRIGGER IF EXISTS fence_delivery ON forge_outbox;
DROP TRIGGER IF EXISTS reserve_pr_history ON intent;

-- 2. The delivery schema: snapshots, changes, policies, releases, the front door and their functions.
DROP SCHEMA IF EXISTS delivery CASCADE;

-- 3. The outbox: forge_outbox_unsent (20261215130000) is its one-unsent-write-per-key rule now; the
-- old index that spared parked pipeline writes and the pipeline adapters' rows go.
DROP INDEX IF EXISTS forge_outbox_pending;
DELETE FROM forge_outbox WHERE adapter IN ('github', 'claudeTasks', 'agents', 'delivery', 'evals');
ALTER TABLE forge_outbox DROP COLUMN IF EXISTS task;
-- Kinds and adapters stay unlisted in the schema (I-325: each adapter declares its own in api/outbox).

-- 4. The pipeline's tables, leaves first. Links from or to an intent go before the intents do.
DROP TABLE IF EXISTS verdict_input, verdict, baseline, measurement, gate_def, gate_change,
	intent_need, inbox, claim, run_plan, ci_pass, release, pr_facts, watch_signal, github_delivery
	CASCADE;
DROP TABLE IF EXISTS gate, skill, todo CASCADE;
DELETE FROM ref WHERE from_id IN (SELECT id FROM intent) OR to_id IN (SELECT id FROM intent);
DROP TABLE IF EXISTS intent, resource CASCADE;

-- 5. Rows the pipeline left in kept tables.
DELETE FROM ref
WHERE rel IN ('todo', 'requires')
	OR (rel = 'about' AND from_id NOT IN (SELECT id FROM trace WHERE kind = 'step'));
DELETE FROM actor_message WHERE kind IN ('rule-evals', 'pipeline', 'nightly', 'pr', 'intent');
DELETE FROM actor WHERE kind IN ('rule-evals', 'pipeline', 'nightly', 'pr', 'intent');
DELETE FROM trace WHERE kind <> 'step';
ALTER TABLE trace DROP CONSTRAINT IF EXISTS trace_kind_check;
ALTER TABLE trace ADD CONSTRAINT trace_kind_check CHECK (kind = 'step');
DELETE FROM inbound_delivery WHERE provider = 'github';
DELETE FROM job_slot WHERE path <> '/jobs/actors';
ALTER TABLE inbound_delivery DROP CONSTRAINT IF EXISTS inbound_delivery_provider_check;
ALTER TABLE inbound_delivery ADD CONSTRAINT inbound_delivery_provider_check
	CHECK (provider IN ('zernio', 'polar', 'postmark'));
DELETE FROM job_run WHERE path <> '/jobs/actors';
