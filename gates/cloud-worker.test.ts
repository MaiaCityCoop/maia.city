// Only a person's decision to delegate starts a cloud worker (I-459, test/delegate.test.ts). It covers
// the review of that intent and its repair rounds, which live starts (I-462, test/self-drive.test.ts).
// No old message, GitHub event, schedule or failure starts anything without it.
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { needs, QUIET_MS, type PrFacts } from '../api/stall';
import { claims, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const { forge, dispatched } = recordingForge();
const { run, ctx, sql } = useLocal('gate-cloud-worker', { forge });

test('obsolete messages and stale credentials cannot activate a worker', async () => {
	const { ADAPTERS, actorKind } = await import('../api/actors');
	expect(actorKind('intent')).toBeUndefined();
	expect(ADAPTERS).not.toHaveProperty('claudeTasks');
	for (const kinds of Object.values(ADAPTERS)) expect(kinds).not.toContain('fire');
	const { id: key } = await run('intent.create', { title: 'No launch' });
	for (const type of ['delegate', 'withdraw', 'stalled', 'relaunch', 'hand_back', 'started']) {
		await expect(
			run('actor.send', { kind: 'intent', key, type, payload: { fire: true } })
		).rejects.toThrow('unknown_actor');
	}
	expect(await sql('select id from actor_message where key=$1', [key])).toEqual([]);
	expect(await sql('select key from forge_outbox')).toEqual([]);
	for (const path of [
		'api/ops/worker.ts',
		'api/ops/intent-actor.ts',
		'api/cloud-worker.ts',
		'api/outbox/claude-tasks.ts',
		'api/ops/fire-tasks.ts'
	])
		expect(existsSync(path)).toBe(false);
});

const WF = '.github/workflows';

test('no GitHub path starts a worker: the draft and label workflows, their scripts and runner are gone', async () => {
	for (const f of [
		`${WF}/cloud-draft.yml`,
		`${WF}/needs-fixing.yml`,
		`${WF}/cloud-fix.yml`,
		'scripts/cloud-draft.ts',
		'scripts/needs-fixing.ts'
	])
		expect(existsSync(f)).toBe(false);
	for (const f of readdirSync(WF)) {
		const text = readFileSync(`${WF}/${f}`, 'utf8');
		expect(text).not.toContain('intent-delegated');
		expect(text).not.toContain('needs-fixing');
		// Only the live deployment passes the tokens on, and only as settings of the API.
		if (f !== 'delivery.yml') expect(text).not.toContain('MAIA_CLOUD_WORKER_FIRE_TOKEN');
	}
	const delivery = Bun.YAML.parse(readFileSync(`${WF}/delivery.yml`, 'utf8')) as {
		jobs: Record<string, object>;
	};
	for (const [name, job] of Object.entries(delivery.jobs))
		expect(JSON.stringify(job).includes('MAIA_CLOUD_WORKER_FIRE_TOKEN'), name).toBe(
			name === 'live'
		);
	// Live asks GitHub for no draft, and labels no PR to wake anyone.
	for (const f of ['api/ops/stall-sweep.ts', 'api/ops/forge-outbox.ts'])
		expect(readFileSync(f, 'utf8')).not.toMatch(/intent-delegated|kind: 'label'|needs-fixing/);
	const { ADAPTERS } = await import('../api/actors');
	expect(ADAPTERS.github as readonly string[]).not.toContain('label');
	// No runner of the old sweep: live trusts none, and serves no op to one.
	const groups = JSON.parse(readFileSync('api/access/groups.json', 'utf8'));
	expect(Object.keys(groups.runners)).not.toContain('cloud');
	expect(readFileSync('api/ci.ts', 'utf8')).not.toContain('needs-fixing.yml');
	await expect(run('cloud.pending', {})).rejects.toThrow();
	await expect(run('cloud.prs', { prs: [1] })).rejects.toThrow();
});

const facts = (more: Partial<PrFacts>): PrFacts => ({
	number: 9,
	draft: false,
	labels: [],
	pushedAt: '2026-12-09T10:00:00Z',
	checks: [{ name: 'ci', conclusion: 'success' }],
	changesRequested: false,
	intent: { name: 'I-216', held: false },
	...more
});

test('the pipeline reports each reason a PR needs attention', () => {
	const now = Date.parse('2026-12-09T10:30:00Z');
	expect(needs(facts({}), now)).toBeNull();
	expect(needs(facts({ checks: [{ name: 'maia judge', conclusion: 'failure' }] }), now)).toBe(
		'maia judge failure'
	);
	expect(needs(facts({ checks: [{ name: 'e2e', conclusion: 'timed_out' }] }), now)).toBe(
		'e2e timed_out'
	);
	expect(needs(facts({ revision: 'conflict' }), now)).toBe(
		'Live could not compose the reviewed revision'
	);
	expect(needs(facts({ changesRequested: true }), now)).toBe('a review asked for changes');
	const quiet = now + QUIET_MS;
	expect(needs(facts({ draft: true }), quiet)).toBe('no recent push');
	expect(needs(facts({ draft: true }), now)).toBeNull();
	// Held: a person's question, a PR live links to no intent (I-237).
	const red = { checks: [{ name: 'ci', conclusion: 'failure' }] };
	expect(needs(facts({ ...red, labels: ['needs-person'] }), now)).toBeNull();
	expect(needs(facts({ ...red, intent: { name: 'I-216', held: true } }), now)).toBeNull();
	expect(needs(facts({ ...red, intent: null }), now)).toBeNull();
});

test('failed runs cannot restart workers or dispatch a workflow', async () => {
	const { applyDelivery } = await import('../api/ops/github-events');
	for (const branch of ['main', 'next'] as const) {
		const run = claims.main('a'.repeat(40));
		await applyDelivery(ctx, branch, 'workflow_run', {
			action: 'completed',
			workflow_run: {
				name: 'CI',
				event: run.event,
				head_branch: branch,
				conclusion: 'failure',
				head_sha: run.sha
			}
		});
	}
	expect(await sql('select key from forge_outbox')).toEqual([]);
	expect(dispatched).toEqual([]);
	expect(existsSync('api/ops/ci.ts')).toBe(false);
	for (const module of ['github-events', 'snapshot'])
		expect(readFileSync('api/ops/' + module + '.ts', 'utf8')).not.toContain('startWorker');
});

test('only the op that delegates can ask for a worker', async () => {
	const callers = (name: string) =>
		[...new Bun.Glob('api/**/*.ts').scanSync()].filter((f) =>
			new RegExp(`\\b${name}\\b`).test(readFileSync(f, 'utf8'))
		);
	expect(callers('askForWorker').sort()).toEqual(['api/cloud-tasks.ts', 'api/ops/agents.ts']);
	expect(callers('\\)\\.start')).toEqual(['api/ops/starts.ts']);
	// The clock carries out what was decided. A start is written by a decision, or by live for the
	// review and the repair that the same decision covers, and on a person's answer to the worker (I-484).
	expect(callers('carryOut').sort()).toEqual([
		'api/ops/delegate.ts',
		'api/ops/jobs.ts',
		'api/ops/self-drive.ts',
		'api/ops/starts.ts'
	]);
	expect(callers('INSERT INTO forge_outbox').sort()).toEqual([
		'api/ops/delegate.ts',
		'api/ops/forge-outbox.ts',
		'api/ops/letters.ts',
		'api/ops/starts.ts'
	]);
	const { OUTBOX } = await import('../api/outbox');
	// No drain sends it, on live or anywhere, whatever the row says.
	expect(OUTBOX.agents.reachable!({ env: 'live' } as never)).toBe(false);
	for (const kind of Object.values(OUTBOX.agents.kinds))
		await expect(kind.deliver({} as never, {} as never, '')).rejects.toThrow('Only the decision');
});

test('the worker claims its task and stops at READY; another session reviews and live submits', () => {
	const worker = readFileSync('cloud/worker.md', 'utf8');
	const own = worker.slice(worker.indexOf('## Cloud worker'), worker.indexOf('## Manual handoff'));
	expect(own).toMatch(/stop without changing anything/);
	expect(own).toMatch(
		/never approve, submit \(`intent\.submit`\), merge, sign, deploy or delegate/
	);
	expect(own).toContain('`READY`');
	expect(worker).toContain('intent.claim');
	expect(worker).toContain('intent.submit');
	expect(worker).not.toMatch(/pull_request event|labeled needs-fixing|needs-fixing/i);
});
test('a check run that waits for a runner stays distinct from a running check', async () => {
	const s = (await import('../api/forge')).checkState;
	for (const status of ['QUEUED', 'WAITING', 'PENDING', 'REQUESTED'])
		expect(s({ name: 'ci', status, conclusion: null })).toEqual({
			name: 'ci',
			state: 'running',
			waiting: true
		});
	expect(s({ name: 'ci', status: 'IN_PROGRESS', conclusion: null })).toEqual({
		name: 'ci',
		state: 'running'
	});
	expect(s({ context: 'x', state: 'PENDING' })).toEqual({ name: 'x', state: 'running' });
});
