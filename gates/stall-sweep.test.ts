// Webhooks and the scheduled refresh surface stalls without assigning a worker.
import { beforeAll, beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { PrFacts } from '../api/shared';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const SECRET = 'test-stall-sweep-secret';
const read = (f: string) => readFileSync(f, 'utf8');
let app: { request: (path: string, init?: RequestInit) => Promise<Response> };

const HOUR = 60 * 60_000;
const clean = (more: Partial<PrFacts> = {}): PrFacts => ({
	conflict: false,
	review: false,
	queued: false,
	checks: [{ name: 'ci', state: 'passed' }],
	draft: false,
	labels: [],
	pushed_at: new Date().toISOString(),
	changes_requested: false,
	...more
});
/** What GitHub says of each PR now. */
const github = new Map<number, PrFacts>();
const { forge } = recordingForge({
	pulls: async (numbers) =>
		Object.fromEntries(numbers.filter((n) => github.has(n)).map((n) => [n, github.get(n)!])),
	openPulls: async () =>
		Array.from(github, ([number, facts]) => ({ number, sha: 'a'.repeat(40), facts })),
	dispatch: async () => {
		throw new Error('no dispatch starts a worker');
	}
});
const { run, sql, ctx } = useLocal('stall-sweep', {
	forge,
	env: { MAIA_GITHUB_WEBHOOK_SECRET: SECRET }
});

let n = 0;
const deliver = async (event: string, payload: object) => {
	const { createHmac } = await import('node:crypto');
	const body = JSON.stringify(payload);
	return app.request('/webhooks/github', {
		method: 'POST',
		headers: {
			'x-github-event': event,
			'x-github-delivery': `stall-${++n}`,
			'x-hub-signature-256': `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`
		},
		body
	});
};

/** An open intent linked to this PR; held: a session holds its claim. */
async function intentWithPr(pr: number, held = false) {
	const { id } = await run('intent.create', { title: `Has PR ${pr}` });
	await run('intent.update', { intent: id, pr_number: pr });
	if (held) await run('intent.claim', { intent: id });
	return id as string;
}

beforeAll(async () => {
	app = (await import('../api/index')).app as never;
});

beforeEach(async () => {
	github.clear();
	await sql('delete from pr_facts');
});
const old = new Date(Date.now() - 4 * HOUR).toISOString();
async function stalls() {
	const { factsOf, openPrs } = await import('../api/ops/stall-sweep');
	const { needs } = await import('../api/stall');
	const now = Date.now();
	return Object.fromEntries(
		(await openPrs(ctx)).map((row) => [row.pr_number, needs(factsOf(row, now), now)])
	);
}
async function refresh() {
	const { refreshOpen } = await import('../api/ops/github-events');
	await refreshOpen(ctx);
	return stalls();
}

/** Live could not compose this intent's reviewed head (the PR's head here). */
const liveConflict = (intent: string) =>
	sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'conflict')", [
		intent,
		'a'.repeat(40),
		'b'.repeat(64)
	]);

test("I-484: GitHub's conflict alone is no stall; live's remains visible unless a session holds the intent", async () => {
	const ids = [await intentWithPr(901), await intentWithPr(902, true)];
	for (const pr of [901, 902]) github.set(pr, clean({ conflict: true, pushed_at: old }));
	await deliver('push', { ref: 'refs/heads/main', after: 'm2' });
	expect(await refresh()).toEqual({ 901: null, 902: null });
	for (const intent of ids) await liveConflict(intent);
	const composed = 'Live could not compose the reviewed revision';
	expect(await refresh()).toEqual({ 901: composed, 902: null });
	expect(await refresh()).toEqual({ 901: composed, 902: null });
	expect(await sql("select 1 from forge_outbox where kind in ('fire','label')")).toEqual([]);
});

test('I-484: a change live refused names the refusal, not a failed check or a quiet PR', async () => {
	const id = await intentWithPr(903);
	github.set(
		903,
		clean({ draft: true, pushed_at: old, checks: [{ name: 'ci', state: 'failed' }] })
	);
	await sql(
		"insert into delivery.change(intent,head,review,state,reason) values($1,$2,$3,'refused',$4)",
		[id, 'a'.repeat(40), 'b'.repeat(64), 'G-198 is a historical check']
	);
	const { WHY } = await import('../api/stall');
	expect(await refresh()).toEqual({ 903: WHY.refused });
});

test('a signed check delivery surfaces a failure only for a linked PR without a person hold', async () => {
	await intentWithPr(911);
	await intentWithPr(912);
	for (const pr of [911, 912, 913]) {
		github.set(
			pr,
			clean({
				checks: [{ name: 'ci', state: 'failed' }],
				labels: pr === 912 ? ['needs-person'] : []
			})
		);
		const response = await deliver('check_suite', {
			action: 'completed',
			check_suite: { head_sha: 'a'.repeat(40), pull_requests: [{ number: pr }] }
		});
		expect(response.ok).toBe(true);
	}
	expect(await stalls()).toEqual({ 911: 'ci failure', 912: null });
});

test('a current open todo stays work in progress, while an old draft or requested changes is actionable', async () => {
	const intent = await intentWithPr(921);
	await run('todo.add', { intent, title: 'Still working' });
	for (const pr of [922, 923]) await intentWithPr(pr);
	github.set(921, clean());
	github.set(922, clean({ draft: true, pushed_at: old }));
	github.set(923, clean({ changes_requested: true }));
	expect(await refresh()).toEqual({
		921: null,
		922: 'no recent push',
		923: 'a review asked for changes'
	});
	github.set(921, clean({ pushed_at: old }));
	expect((await refresh())[921]).toBe('no recent push');
	await sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'failed')", [
		intent,
		'a'.repeat(40),
		'b'.repeat(64)
	]);
	expect((await stalls())[921]).toBe('Live verification failed');
	await sql('update pr_facts set head_sha=$1 where pr_number=921', ['c'.repeat(40)]);
	expect((await stalls())[921]).toBe('no recent push');
});

test('manual watch reports stale PRs without task credentials and clears resolved signals', async () => {
	const { watch } = await import('../api/ops/watch');
	const signal = async () =>
		(await run('pipeline.health')).signals.find(
			(s: { name: string }) => s.name === 'conflict_untaken'
		);
	const id = await intentWithPr(931);
	await liveConflict(id);
	github.set(931, clean({ pushed_at: old }));
	const res = await app.request('/jobs/watch', { method: 'POST' });
	expect(res.ok).toBe(true);
	const first = await signal();
	expect(first).toMatchObject({
		recorded_at: expect.any(String),
		crossed: true,
		evidence: expect.stringContaining('#931')
	});
	await sql("update delivery.change set state='superseded' where intent=$1", [id]);
	github.set(931, clean());
	await refresh();
	await watch(ctx);
	expect(await signal()).toMatchObject({ crossed: false, recorded_at: first.recorded_at });
	expect(await sql("SELECT 1 FROM forge_outbox WHERE kind='fire'")).toEqual([]);
});

test('a stall cannot enqueue an automatic wake or a label', async () => {
	const { ADAPTERS } = await import('../api/actors');
	expect(ADAPTERS.github).not.toContain('label');
	expect(read('api/ops/stall-sweep.ts')).not.toMatch(/sendAll|kind: 'label'|kind: 'fire'/);
});
test('a signed webhook only updates facts, even for an old conflicting draft named for a delegated intent', async () => {
	const { id } = await run('intent.create', { title: 'No implicit linkage' });
	const i = await run('intent.get', { intent: id });
	await run('intent.delegate', { intent: i.id, to: 'claude' });

	const facts = {
		conflict: true,
		review: false,
		draft: true,
		queued: false,
		checks: [],
		pushed_at: '2020-01-01T00:00:00Z'
	};
	github.set(951, facts);
	for (const action of ['opened', 'synchronize']) {
		const response = await deliver('pull_request', {
			action,
			pull_request: {
				number: 951,
				title: `Start (${i.name})`,
				draft: true,
				head: { sha: 'd'.repeat(40), ref: `avenMAIA/i-${i.name.slice(2)}` },
				base: { ref: 'main' }
			}
		});
		expect(response.status).toBe(200);
	}
	expect(await sql('SELECT facts FROM pr_facts WHERE pr_number=951')).toEqual([{ facts }]);
	expect((await run('intent.get', { intent: i.id })).pr_number).toBeNull();
	expect(await sql('select key from forge_outbox')).toEqual([]);
});
