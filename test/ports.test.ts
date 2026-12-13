import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';

const { ctx, actors } = useLocal('independent-ports');

test('concurrent operations keep the clients of their own context across async boundaries', async () => {
	const { runOp } = await import('../api/ops');
	const { createPorts } = await import('../api/adapters');
	const a = createPorts(),
		b = createPorts();
	expect(a.publisher).toBe(a.publisher);
	expect(a.publisher).not.toBe(b.publisher);
	const now = Date.now();
	const measure = async (seconds: number) => {
		const forge = recordingForge({
			runTimes: async () => {
				await Promise.resolve();
				return [{ id: 1, started: now - 120000, ended: now - 60000, queued: [seconds * 1000] }];
			}
		}).forge;
		const ports = createPorts({ forge });
		const result = await runOp(
			'harness.metrics',
			{ from: new Date(now - 3600000).toISOString(), to: new Date(now).toISOString() },
			actors.admin,
			undefined,
			{ ...ctx, ports }
		);
		expect(result).toMatchObject({ runner_queue: { jobs: 1, p80_seconds: seconds } });
	};
	await Promise.all([measure(2), measure(17)]);
});

test('two local instances isolate model records, titles, claims, unread messages and shutdown', async () => {
	const { startTestLocal } = await import('./helpers/local');
	const { getAdapters, setAdapters } = await import('../api/adapters');
	const { titleOf } = await import('../api/ops/maia-tools');
	const { executeOps } = await import('../api/agent-tools');
	const { claimCues } = await import('../api/mcp-brief');
	const { ask, budget } = await import('../api/ai');
	const { PROMPTS } = await import('../api/prompts');
	const original = getAdapters();
	const [a, b] = await Promise.all([startTestLocal('ports-a'), startTestLocal('ports-b')]);
	let stopped = false;
	try {
		setAdapters(b.ctx);
		const agent = actors.agent;
		const seed = async (local: typeof a, title: string) => {
			const { id } = await local.run('intent.create', { title });
			const result = await local.run('intent.claim', { intent: id }, agent);
			await local.run('intent.message', { intent: id, body: title });
			const [{ seq }] = await local.sql('select seq::text from intent where id=$1', [id]);
			return { id, result, seq };
		};
		const aa = await seed(a, 'First title');
		const bb = await seed(b, 'Second title');
		expect(aa.seq).toBe(bb.seq);
		expect(await titleOf(agent, aa.seq, a.ctx)).toBe('First title');
		await claimCues(agent, 'maia.city', [{ ok: true, result: aa.result }], a.ctx);
		for (const local of [a, b])
			expect(await local.sql('select body from inbox where read_at is null')).toHaveLength(1);
		const call = () => executeOps(agent, [{ op: 'intent.get', input: { intent: aa.id } }], a.ctx);
		const replies = await Promise.all([call(), call()]);
		const messages = replies.flatMap((r) =>
			'board' in r ? r.board.flatMap((x) => x.messages.map((m) => m.body)) : []
		);
		expect(messages).toEqual(['First title']);
		expect(await b.sql('select body from inbox where read_at is null')).toEqual([
			{ body: 'Second title' }
		]);
		await ask({
			db: a.ctx.db,
			gateway: {
				chat: async () => ({ message: { role: 'assistant', content: 'isolated' }, verified: true })
			},
			prompt: PROMPTS.maiaRole,
			budget: budget({ steps: 1, tokens: 100000 }),
			messages: []
		});
		expect(await a.sql('select ok from ai_call')).toEqual([{ ok: true }]);
		expect(await b.sql('select ok from ai_call')).toEqual([]);
		await a.stop();
		stopped = true;
		expect((await b.ctx.db.pool.query('select 1 as alive')).rows).toEqual([{ alive: 1 }]);
		expect(await b.run('intent.get', { intent: bb.id })).toMatchObject({ title: 'Second title' });
	} finally {
		setAdapters(original);
		if (!stopped) await a.stop();
		await b.stop();
	}
}, 20000);
