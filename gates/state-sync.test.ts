// The runner has no bookkeeping writes. Missing verification operations are fatal.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { claims } from '../test/helpers/fixtures';
import { call, OpCallError } from '../scripts/live-call';
const { ci, run } = useLocal('no-state-sync');
test('retired state callbacks cannot advance a card, even with valid CI claims', async () => {
	const { id } = await run('intent.create', { title: 'Never advanced by CI', state: 'working' });
	await run('intent.update', { intent: id, pr_number: 384 });
	for (const name of [
		'merged',
		'advance',
		'candidates',
		'last_green',
		'red',
		'red_train',
		'propose',
		'queue',
		'sync'
	]) {
		await expect(ci('state.' + name, { pr: 384 }, claims.main('a'.repeat(40)))).rejects.toThrow(
			'unknown_op'
		);
	}
	expect(await run('intent.get', { intent: id })).toMatchObject({
		state: 'working',
		pr_number: 384
	});
});
test('unknown, unauthorized, malformed and failed verification responses never become success', async () => {
	const original = globalThis.fetch;
	try {
		for (const status of [400, 401, 403, 404, 500]) {
			const error = status === 404 ? 'unknown_op' : 'denied';
			globalThis.fetch = Object.assign(async () => Response.json({ error }, { status }), {
				preconnect: original.preconnect
			});
			await expect(call('fixture', 'snapshot.report', {})).rejects.toThrow(
				new OpCallError('snapshot.report', status, error)
			);
		}
		globalThis.fetch = Object.assign(async () => new Response('<html>proxy</html>'), {
			preconnect: original.preconnect
		});
		await expect(call('fixture', 'snapshot.report', {})).rejects.toThrow('invalid_json');
		globalThis.fetch = Object.assign(async () => Response.json({ pass: true }), {
			preconnect: original.preconnect
		});
		expect(await call('fixture', 'snapshot.report', {})).toEqual({ pass: true });
	} finally {
		globalThis.fetch = original;
	}
});
