// I-459: a delegated task carries its context in, says who does what while it runs, and hears what
// changed with its next call.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import type { User } from '../api/identity';
import { gateDef } from './helpers/fixtures';
import { actors, useLocal } from './helpers/local';

const { ctx, run, sql, provide } = useLocal('delegated-work');
const TOKENS = ['', '_2', '_3'].map((n) => `MAIA_CLOUD_WORKER_FIRE_TOKEN${n}`);
const as = (session: string): User => ({ ...actors.agent, session });

const mayStart = async (start: boolean) => {
	(await import('../api/config')).config.agents.start = start;
};

beforeAll(async () => {
	await mayStart(true);
	for (const key of TOKENS) process.env[key] = 'test-value';
	useNetwork(async () => new Response(null));
});
afterAll(async () => {
	useNetwork(null);
	await mayStart(false);
	for (const key of TOKENS) delete process.env[key];
});

async function delegate(intent: string, to: string | null, note?: string) {
	const { delegateOps } = await import('../api/ops/delegate');
	const live = { ...ctx, user: actors.admin };
	const op = delegateOps.find((o) => o.name === 'intent.delegate')!;
	return (await op.run(live, { intent, to, note } as never)) as { task: { id: string } };
}
const idea = async (title: string, more = {}) =>
	(await run('intent.create', { title, ...more })).id as string;
const get = (intent: string) => run('intent.get', { intent });
async function working(title: string, session: string) {
	const id = await idea(title);
	const { task } = await delegate(id, 'cloud-worker');
	await run('intent.claim', { intent: id, task: task.id }, as(session));
	return { id, task: task.id, worker: as(session) };
}
const answer = async (intent: string) =>
	run('intent.decide', { intent, decision: 'Yes', question: (await get(intent)).asked.id });
const call = async (user: User, op = 'intent.list', input: object = { limit: 1 }) => {
	const { executeOps } = await import('../api/agent-tools');
	const r = await executeOps(user, [{ op, input: input as Record<string, unknown> }], ctx);
	return (r as { board?: { messages: { body: string }[] }[] }).board?.flatMap((b) =>
		b.messages.map((m) => m.body)
	);
};

test('taking a task answers everything it needs, for a worker and for a named session', async () => {
	const { id: need } = await run('intent.create', { title: 'Comes first' });
	await run('trace.append', { intent: need, kind: 'note', title: 'Here' }, as('eeeeeeee-named'));
	for (const [to, session] of [
		['cloud-worker', 'worker-brief'],
		['session:eeeeeeee', 'eeeeeeee-named']
	] as const) {
		const id = await idea(`Brief for ${to}`, { goal: 'The goal', research: 'The research' });
		await run('todo.add', { intent: id, title: 'Write the test' });
		await run('gate.define', gateDef('gates/own-brief.test.ts', { intent: id, title: 'Own gate' }));
		const { task } = await delegate(id, to, 'Keep it small');
		if (to !== 'cloud-worker') await run('intent.needs', { intent: id, needs: [{ intent: need }] });
		const { brief } = await run(
			'intent.claim',
			{ intent: id, ...(to === 'cloud-worker' && { task: task.id }) },
			as(session)
		);
		expect(brief).toMatchObject({
			goal: 'The goal',
			research: 'The research',
			todos: [{ title: 'Write the test' }],
			gates: [{ title: 'Own gate' }],
			task: { id: task.id, agent: to, state: 'working', note: 'Keep it small' },
			rules: expect.stringContaining('# Maia City')
		});
		expect(brief).toHaveProperty('delivery_base');
		expect(brief.needs).toHaveLength(to === 'cloud-worker' ? 0 : 1);
		expect(brief.trace[0].title).toMatch(/^Claimed by/);
		await delegate(id, null);
	}
	const plain = await idea('Nobody was handed this');
	const { brief } = await run('intent.claim', { intent: plain }, as('plain'));
	expect(brief.rules).toBeUndefined();
});

test('two workers are told apart by the session that signed the call, whatever name they send', async () => {
	const one = await working('First', 'worker-a');
	const two = await working('Second', 'worker-b');
	for (const w of [one, two]) {
		const { id: todo } = await run('todo.add', { intent: w.id, title: 'Step' }, w.worker);
		await run('todo.update', { id: todo, done: true }, w.worker);
		await run(
			'trace.append',
			{ intent: w.id, kind: 'tested', title: 'Built', session: 'somebody-else' },
			w.worker
		);
		await run('intent.ask', { intent: w.id, question: 'Go on?' }, w.worker);
		const { trace } = await get(w.id);
		for (const title of [
			'Claimed by Claude Code',
			'Todo added: Step',
			'Todo done: Step',
			'Built',
			'Needs a decision: Go on?'
		])
			expect(
				trace.find((t: { title: string }) => t.title === title),
				title
			).toMatchObject({
				session: w.worker.session,
				agent: 'Claude Code',
				correlation: w.task
			});
		await answer(w.id);
	}
	const trip = await run('trace.of', { correlation: one.task });
	expect(trip.records.every((r: { session: string }) => r.session !== 'worker-b')).toBe(true);
	for (const w of [one, two]) await delegate(w.id, null);
});

test('a message and a changed todo reach the working session with its next call, once', async () => {
	const { id, worker } = await working('Hears', 'worker-c');
	await call(worker);
	await run('intent.message', { intent: id, body: 'Mind the empty case' });
	expect(await call(as('somebody'))).toBeUndefined();
	expect(await call(worker)).toEqual(['Mind the empty case']);
	expect(await call(worker)).toBeUndefined();
	// Its lease ran out, so someone else may edit. It hears of that too.
	await sql("update claim set expires_at=now()-interval '1 minute' where intent_id=$1", [id]);
	await run('todo.add', { intent: id, title: 'And the full one' });
	expect(await call(worker)).toEqual(['Changed by someone else: Todo added: And the full one']);
	expect(await call(worker)).toBeUndefined();
	await delegate(id, null);
});

test('a task that says nothing for 15 minutes is silent until its next call, and keeps its worker', async () => {
	const id = await idea('Goes quiet');
	const { task } = await delegate(id, 'cloud-worker');
	const worker = as('worker-d');
	const { claim } = await run('intent.claim', { intent: id, task: task.id, lease_s: 3600 }, worker);
	// A longer lease would hide the silence.
	expect(Date.parse(claim.expires_at) - Date.now()).toBeLessThanOrEqual(600_000);
	const beat = await run(
		'intent.heartbeat',
		{ intent: id, token: claim.token, lease_s: 3600 },
		worker
	);
	expect(Date.parse(beat.expires_at) - Date.now()).toBeLessThanOrEqual(600_000);
	const quiet = (minutes: number) =>
		sql(
			"update claim set expires_at=now()+interval '10 minutes'-make_interval(mins=>$2) where intent_id=$1",
			[id, minutes]
		);
	await quiet(14);
	expect((await get(id)).task.silent_since).toBeNull();
	await quiet(16);
	const silent = (await get(id)).task;
	expect(silent).toMatchObject({
		state: 'working',
		says: expect.stringMatching(/^cloud worker is working, silent since 2/)
	});
	expect(Date.now() - Date.parse(silent.silent_since)).toBeGreaterThan(15 * 60_000);
	// Shown only: it is still the worker's, and nobody else may take it.
	await expect(run('intent.claim', { intent: id }, as('someone'))).rejects.toThrow('delegated:');
	await call(worker);
	expect((await get(id)).task).toMatchObject({ state: 'working', silent_since: null });
	await delegate(id, null);

	const never = await idea('Never began');
	const started = await delegate(never, 'cloud-worker');
	await sql("update forge_outbox set sent_at=now()-interval '16 minutes' where id=$1", [
		started.task.id
	]);
	expect((await get(never)).task.says).toMatch(/^cloud worker started, silent since/);
	await delegate(never, null);
});

test("the open page's live row changes with its trace, todos, claim, question and task", async () => {
	const { PAGE_SQL } = await import('../api/ops/tasks');
	const { id, worker } = await working('Watched', 'worker-e');
	const row = async () => JSON.stringify(await sql(PAGE_SQL, [id]));
	let last = await row();
	const moved = async (what: string, change: () => Promise<unknown>) => {
		await change();
		const next = await row();
		expect(next === last, what).toBe(false);
		last = next;
	};
	await moved('trace', () => run('trace.append', { intent: id, kind: 'note', title: 'x' }, worker));
	const { id: todo } = await run('todo.add', { intent: id, title: 'y' }, worker);
	await moved('todo', () => run('todo.update', { id: todo, done: true }, worker));
	await moved('question', () => run('intent.ask', { intent: id, question: 'z?' }, worker));
	await moved('answer', () => answer(id));
	await moved('withdrawal', () => delegate(id, null));
	expect(await run('intent.live_page', { intent: id })).toMatchObject({ kind: 'stream' });
	expect(PAGE_SQL).not.toMatch(/\bnow\(|delivery\./);
	// A call alone renews the lease and is no reason to read the page again.
	const still = await row();
	await call(worker);
	expect(await row()).toBe(still);
});

test('a worker cannot hand work on through avenMAIA either', async () => {
	const { worker } = await working('Sends her ahead', 'worker-f');
	// No start may be open here: while one is, every unknown session is refused anyway.
	await sql(
		`update forge_outbox set parked_at = parked_at - interval '1 day' where kind = 'start'`
	);
	const { id } = await run('intent.create', { title: 'Wanted by the worker' });
	const call = { op: 'intent.delegate', input: { intent: id, to: 'claude' } };
	const ask = async (by?: User) => {
		const replies = [
			{
				content: null,
				tool_calls: [
					{
						id: 'c1',
						type: 'function',
						function: { name: 'execute', arguments: JSON.stringify({ calls: [call] }) }
					}
				]
			},
			{ content: 'I passed it on.' },
			{ content: 'I could not.' },
			{ content: 'I could not.' }
		];
		provide('ai', {
			chat: async () => ({
				message: { role: 'assistant', ...replies.shift()! },
				verified: true,
				receiptId: null
			})
		} as never);
		await run('maia.chat', { message: 'Give it to claude' }, by).finally(() =>
			provide('ai', null as never)
		);
		return (await run('intent.get', { intent: id })).delegate_to;
	};
	expect(await ask(worker)).toBeNull();
	expect(await ask()).toBe('claude');
});
