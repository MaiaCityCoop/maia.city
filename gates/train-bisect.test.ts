import { afterAll, beforeAll, expect, test } from 'bun:test';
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
let api: ReturnType<typeof Bun.serve>;
beforeAll(async () => {
	const app = (await import('../api/index')).app;
	api = Bun.serve({ port: 0, fetch: (req) => app.fetch(req) });
});
afterAll(async () => {
	api?.stop(true);
});

test('the smoke check passes on a healthy API serving the commit, and names what fails', async () => {
	const { smoke } = await import('../scripts/smoke');
	const url = `http://localhost:${api.port}`;
	expect(await smoke(url, 'c'.repeat(40))).toEqual([]);
	expect(await smoke(url, 'd'.repeat(40))).toEqual(['health']);
	const dead = await smoke('http://localhost:9', 'c'.repeat(40));
	expect(dead.length).toBeGreaterThanOrEqual(3);
	expect(dead).toContain('health');
});
