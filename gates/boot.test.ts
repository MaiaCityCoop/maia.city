// G-6 (I-18) One boot call: the user and every live query the app opens, in one request.
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
const {
	run: runOp,
	actors: { admin, traveler }
} = useLocal('gate-boot');

test('app.boot returns the user and a live handle for every board query', async () => {
	const boot = await runOp('app.boot', {}, admin);
	expect(boot.me).toMatchObject({ id: 'u-admin', role: 'admin' });
	const queries = ['intent.live', 'intent.live_claims', 'intent.live_prs'];
	expect(Object.keys(boot.live).sort()).toEqual(queries);
	for (const q of queries) {
		expect(boot.live[q]).toBeTruthy();
		expect(['neon', 'stream']).toContain(boot.live[q].kind);
	}
});

test('a traveler boots with no live queries', async () => {
	const boot = await runOp('app.boot', {}, traveler);
	expect(boot.me.role).toBe('traveler');
	expect(Object.keys(boot.live)).toEqual([]);
});
