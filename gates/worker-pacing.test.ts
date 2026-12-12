// G (I-362, I-366) Worker starts wait on GitHub's real queue, not on workers at work.
// 2026-12-10 10:45: ~25 delegated slices started within minutes and GitHub ran 22 workflow runs at
// once (the org's plan allows 20). I-362 then held every start while 8 workers were at work, sized
// for all of them pushing in the same minute; but a worker codes for ~30 minutes and holds a runner
// only while its PR's checks run, and runs over the plan are queued by GitHub, not lost. So the cap
// halved the workers at once (~20 to 8) for a worst case that costs only queue time. Now:
//   - a check run of a PR that waits for a runner (GitHub's QUEUED, WAITING, PENDING, REQUESTED) is
//     kept in pr_facts as running with waiting: true, from facts the webhook already reads (G-150:
//     no GitHub read of its own);
//   - an intent's start waits in the outbox, its attempts untouched, only while more than
//     config.cloudWorker.queuedChecks checks wait for a runner, and goes once the queue drains;
//   - workers at work no longer hold a start: a burst with idle runners starts at once (the hourly
//     fire budget, I-287, still paces starts per hour);
//   - the watcher's start (it pushes nothing) is never held.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { Fire } from '../api/cloud-worker';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';
import type { PrCheck } from '../api/shared';

const admin: User = { id: 'u-pacing', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
let run: (name: string, input: object) => Promise<any>;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let ctx: OpContext;
useLocal('gate-pacing');
let setFire: (f: Fire | null) => void = () => {};
let outbox: typeof import('../api/ops/forge-outbox');
let forge: typeof import('../api/forge');
let config: typeof import('../api/config').config;

const fired: string[] = [];
const fire: Fire = async (text) => {
	fired.push(text);
};

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input) => ops.runOp(name, input, admin);
	ctx = ops.contextFor(admin);
	sql = (q, p = []) => ctx.db.query(q, p);
	({ setFire } = await import('../api/cloud-worker'));
	outbox = await import('../api/ops/forge-outbox');
	forge = await import('../api/forge');
	({ config } = await import('../api/config'));
});
afterEach(async () => {
	fired.length = 0;
	setFire(null);
	await sql('DELETE FROM forge_outbox');
	await sql('DELETE FROM pr_facts');
	await sql('UPDATE claim SET holder = NULL');
});

const idea = async (title: string) =>
	((await run('intent.create', { title })) as { id: string }).id;

/** n open PRs, each with one check waiting for a runner and one already running. */
async function queued(n: number) {
	for (let k = 0; k < n; k++) {
		const checks: PrCheck[] = [
			{ name: 'ci', state: 'running', waiting: true },
			{ name: 'gates / gates', state: 'running' }
		];
		await sql(`INSERT INTO pr_facts (pr_number, head_sha, facts) VALUES ($1, $2, $3)`, [
			9000 + k,
			`h${k}`,
			JSON.stringify({ conflict: false, review: false, queued: false, checks })
		]);
	}
}
/** n intents held by sessions whose leases still run. */
async function held(n: number) {
	for (let k = 0; k < n; k++) {
		const id = await idea(`Held ${k}`);
		await sql(
			`INSERT INTO claim (intent_id, holder, agent, expires_at)
			 VALUES ($1, $2, 'Claude', now() + interval '10 minutes')`,
			[id, `s-${id}`]
		);
	}
}
const start = (intent: string) =>
	outbox.send(ctx, { kind: 'fire', intent, text: `start ${intent}` });

test('the bound is the queue, not workers at work: no atOnce cap is left', () => {
	expect((config.cloudWorker as { atOnce?: number }).atOnce).toBeUndefined();
	const { queuedChecks } = config.cloudWorker as { queuedChecks?: number };
	expect(queuedChecks).toBeGreaterThanOrEqual(0);
	expect(queuedChecks!).toBeLessThan(config.github.actionsAtOnce);
});

test('a check run that waits for a runner is kept as waiting; one at work and statuses are not', () => {
	const s = forge.checkState;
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

// Ten: the fires budget per minute (api/outbox/claude-tasks.ts); twenty claims held, past the old 8.
test('a burst with idle runners starts at once, however many workers are at work', async () => {
	setFire(fire);
	await held(20);
	await queued(config.cloudWorker.queuedChecks);
	const ids = [];
	for (let k = 0; k < 10; k++) ids.push(await idea(`Burst ${k}`));
	const answers = [];
	for (const id of ids) answers.push(await start(id));
	expect(answers.every((a) => a === 'sent')).toBe(true);
	expect(fired).toHaveLength(10);
});

test('with more checks queued than the margin, a start waits in the outbox, attempts untouched', async () => {
	setFire(fire);
	await queued(config.cloudWorker.queuedChecks + 1);
	const id = await idea('Waits for runners');
	expect(await start(id)).toBe('queued');
	expect(fired).toEqual([]);
	const [row] = await sql(`SELECT attempts, sent_at FROM forge_outbox WHERE key = $1`, [
		`fire:${id}`
	]);
	expect(row.sent_at).toBeNull();
	expect(row.attempts).toBe(0);
});

test('once the queue drains, the waiting start goes', async () => {
	setFire(fire);
	await queued(config.cloudWorker.queuedChecks + 1);
	const id = await idea('Goes once runners free');
	expect(await start(id)).toBe('queued');
	// The webhook reports the queued checks at work: GitHub found them runners.
	await sql(
		`UPDATE pr_facts SET facts = jsonb_set(facts, '{checks}',
		   '[{"name":"ci","state":"running"},{"name":"gates / gates","state":"running"}]')`
	);
	await sql(`UPDATE forge_outbox SET not_before = now()`);
	await outbox.drain(ctx);
	expect(fired).toEqual([`start ${id}`]);
});

test("the watcher's start is never held: it pushes nothing", async () => {
	setFire(fire);
	await queued(config.cloudWorker.queuedChecks + 5);
	expect(await start('watch')).toBe('sent');
	expect(fired).toEqual(['start watch']);
});
