import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
const { activate, start, run, ci, signature, sql } = liveRelease('derived');
test('the Live board follow verified, attested, signed and observed evidence', async () => {
	await activate();
	const j = await start('c');
	const { BOARD_SQL } = await import('../api/ops/intents');
	const phase = async () => (await sql(BOARD_SQL)).find((i: { id: string }) => i.id === j.id).phase;
	expect(await phase()).toBe('verifying');
	await j.finish();
	expect(await phase()).toBe('verifying');
	await j.attest();
	expect(await phase()).toBe('ready to sign');
	await run('release.sign', await signature());
	expect(await phase()).toBe('deploying');
	await j.observe();
	expect(await phase()).toBe('live');
});
test('unknown PRs and unauthenticated branch callbacks have no transition authority', async () => {
	for (const op of ['state.merged', 'state.advance', 'state.sync', 'state.propose']) {
		await expect(ci(op, { pr: 999 })).rejects.toThrow('unknown_op');
		await expect(run(op, {})).rejects.toThrow();
	}
});
