import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';

useLocal('independent-ports');

test('each set of ports keeps its own clients', async () => {
	const { createPorts } = await import('../api/adapters');
	const a = createPorts(),
		b = createPorts();
	expect(a.publisher).toBe(a.publisher);
	expect(a.publisher).not.toBe(b.publisher);
});

test('two local instances isolate model records and shutdown', async () => {
	const { startTestLocal } = await import('./helpers/local');
	const { getAdapters, setAdapters } = await import('../api/adapters');
	const { ask, budget } = await import('../api/ai');
	const { PROMPTS } = await import('../api/prompts');
	const original = getAdapters();
	const [a, b] = await Promise.all([startTestLocal('ports-a'), startTestLocal('ports-b')]);
	let stopped = false;
	try {
		setAdapters(b.ctx);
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
	} finally {
		setAdapters(original);
		if (!stopped) await a.stop();
		await b.stop();
	}
}, 20000);
