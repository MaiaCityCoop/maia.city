// Explicit delegation runs through Live's budget and claim checks when enabled.
// GitHub deliveries and stalled PRs are read-only inputs for reporting.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Fire } from '../api/cloud-worker';
import type { Forge } from '../api/forge';
import type { User } from '../api/identity';
import { needs, QUIET_MS, type PrFacts } from '../api/stall';
import { claims, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-fire', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const { run, sql, ctx } = useLocal('gate-cloud-worker', { as: admin });
let setForge: (f: Forge | null) => void = () => {};
let setFire: (f: Fire | null) => void = () => {};

const fired: string[] = [];
let refuse = false;
const fire: Fire = async (text) => {
	fired.push(text);
	if (refuse) throw new Error('claude /fire: 429');
};
const { forge, dispatched } = recordingForge();

beforeAll(async () => {
	({ setForge } = await import('../api/forge'));
	({ setFire } = await import('../api/cloud-worker'));
});
afterEach(() => {
	fired.length = 0;
	dispatched.length = 0;
	refuse = false;
	setForge(null);
	setFire(null);
});

/** A fresh idea and its name. */
async function idea(title: string) {
	const { id } = (await run('intent.create', { title })) as { id: string };
	const { name } = (await run('intent.get', { intent: id })) as { name: string };
	return { id, name };
}
const titles = async (id: string) =>
	((await run('intent.get', { intent: id })) as { trace: { title: string }[] }).trace.map(
		(t) => t.title
	);

test('a new delegation to Claude fires the task once, naming the intent; GitHub is never asked', async () => {
	setForge(forge);
	setFire(fire);
	const i = await idea('Fire me');
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	expect(fired).toHaveLength(1);
	expect(fired[0]).toContain(`Start intent ${i.name} (${i.id})`);
	expect(dispatched).toEqual([]);
	expect(await titles(i.id)).toContain(`Cloud worker started for ${i.name}: live fired its task`);
	// Delegated again while it still is: nothing more. Taken back and delegated anew: once more.
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	expect(fired).toHaveLength(1);
	await run('intent.delegate', { intent: i.id, to: null });
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	expect(fired).toHaveLength(2);
	expect(dispatched).toEqual([]);
});

test('without the task token no worker starts and the intent says so; a refused fire waits in the outbox', async () => {
	setForge(forge);
	const quiet = await idea('No task token here');
	await run('intent.delegate', { intent: quiet.id, to: 'claude' });
	expect(fired).toEqual([]);
	expect(dispatched).toEqual([]);
	expect(await titles(quiet.id)).toContain(`No cloud worker can start for ${quiet.name}`);

	setFire(fire);
	refuse = true;
	const i = await idea('Refused');
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	expect(await titles(i.id)).toContain(`Cloud worker for ${i.name} waits in the outbox`);
	const { delegate_to } = (await run('intent.get', { intent: i.id })) as { delegate_to: string };
	expect(delegate_to).toBe('claude');

	// The task takes fires again: the drain sends the waiting one, once.
	fired.length = 0;
	refuse = false;
	await sql(`UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL`);
	const { drain } = await import('../api/ops/forge-outbox');
	expect((await drain(ctx)).sent).toBe(1);
	expect(fired).toHaveLength(1);
	expect(fired[0]).toContain(i.id);
	expect(dispatched).toEqual([]);
});

test('at most one start waits per intent, and none fires while a session holds the intent', async () => {
	setFire(fire);
	refuse = true;
	const i = await idea('Waits once');
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	const { startWorker } = await import('../api/ops/worker');
	// A hand-back or a freed need starts it again while the first start still waits: nothing more.
	await startWorker(ctx, { id: i.id, name: i.name, title: 'Waits once' });
	// One start, asked of each worker task at most once (I-287: a refusing task hands it on).
	expect(new Set(fired).size).toBe(1);
	expect((await titles(i.id)).filter((t) => t.includes('waits in the outbox'))).toHaveLength(1);
	expect(
		await sql(`SELECT 1 FROM forge_outbox WHERE key = 'fire:' || $1 AND sent_at IS NULL`, [i.id])
	).toHaveLength(1);

	// A session holds the intent: it is at work, so live starts no second one.
	refuse = false;
	fired.length = 0;
	const held = await idea('Held');
	await run('intent.claim', { intent: held.id });
	await startWorker(ctx, { id: held.id, name: held.name, title: 'Held' });
	expect(fired).toEqual([]);
	expect((await titles(held.id)).some((t) => t.startsWith('Cloud worker'))).toBe(false);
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
	}
	// Live asks GitHub for no draft, and labels no PR to wake anyone.
	for (const f of ['api/ops/worker.ts', 'api/ops/stall-sweep.ts', 'api/ops/forge-outbox.ts'])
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
	mergeable: 'clean',
	pushedAt: '2026-12-09T10:00:00Z',
	wokenAt: null,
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
	expect(needs(facts({ mergeable: 'dirty' }), now)).toBe('it conflicts with main');
	expect(needs(facts({ changesRequested: true }), now)).toBe('a review asked for changes');
	const quiet = now + QUIET_MS;
	expect(needs(facts({ draft: true }), quiet)).toBe('its worker went quiet');
	expect(needs(facts({ draft: true }), now)).toBeNull();
	// Held: a person's question, a fire within the hour, a PR live links to no intent (I-237).
	const red = { checks: [{ name: 'ci', conclusion: 'failure' }] };
	expect(needs(facts({ ...red, labels: ['needs-person'] }), now)).toBeNull();
	expect(needs(facts({ ...red, wokenAt: '2026-12-09T10:00:00Z' }), now)).toBeNull();
	expect(needs(facts({ ...red, intent: null }), now)).toBeNull();
});

test('failed runs cannot restart workers or dispatch a workflow', async () => {
	setForge(forge);
	setFire(fire);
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
	expect(fired).toEqual([]);
	expect(dispatched).toEqual([]);
	expect(existsSync('api/ops/ci.ts')).toBe(false);
	for (const module of ['github-events', 'snapshot'])
		expect(readFileSync('api/ops/' + module + '.ts', 'utf8')).not.toContain('startWorker');
});

test('worker instructions match explicit starts', async () => {
	const { fireText } = await import('../api/cloud-worker');
	const worker = readFileSync('cloud/worker.md', 'utf8');
	expect(fireText({ id: 'u', name: 'I-7', title: 'T' })).toContain('Start intent I-7 (u)');
	expect(worker).toContain('Start intent I-<n> (<uuid>)');
	expect(worker).not.toMatch(/pull_request event|labeled needs-fixing|needs-fixing/i);
});
