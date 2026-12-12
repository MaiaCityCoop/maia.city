import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { add, take, prepare, states } = queueFixture('q-train-bisect', {
	MAIA_COMMIT: 'c'.repeat(40)
});
test('Red groups split behind fresh arrivals and isolate the failing change', async () => {
	await add(1);
	await add(2);
	const job = await take();
	const unrelated = await add(3);
	await (await prepare(job.id)).finish(false);
	expect(await states()).toEqual(['ready', 'ready', 'ready']);
	const fresh = await take();
	expect(fresh.members).toEqual([unrelated.id]);
	await (await prepare(fresh.id)).finish(true);
	for (const member of job.members) {
		const retry = await take();
		expect(retry.members).toEqual([member]);
		await (await prepare(retry.id)).finish(member === job.members[1]);
	}
	expect(await states()).toEqual(['failed', 'verified', 'verified']);
});

test('the real API rejects anonymous calls and challenges MCP before deployment observation', async () => {
	const { checkAuth } = await import('../scripts/check-auth');
	const { app } = await import('../api/index');
	await checkAuth('next', async (url, init) => app.request(new URL(url).pathname, init));
	const health = await (await app.request('/health')).json();
	expect(health).toMatchObject({ ok: true, commit: 'c'.repeat(40) });
});
