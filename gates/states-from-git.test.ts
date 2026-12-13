import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run, ci, sql } = liveRelease('no-git-writer');
test('git ancestry cannot forge delivery or override a staged receipt', async () => {
	await activate();
	const j = await start('e');
	const report = {
		intents: [{ name: 'I-1', sha: j.candidate, next: true, live: true }],
		reverted: []
	};
	await expect(ci('state.sync', report)).rejects.toThrow('unknown_op');
	expect(await j.phase()).toBe('verifying');
	await j.finish();
	await j.attest();
	const pending = await run('release.pending');
	await j.stage();
	await expect(ci('state.sync', report)).rejects.toThrow('unknown_op');
	expect((await run('release.pending')).digest).toBe(pending.digest);
	expect(await sql('select receipt,observed from delivery.release')).toEqual([
		{ receipt: null, observed: null }
	]);
	expect(await j.phase()).toBe('ready to sign');
});
