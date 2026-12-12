import { expect, test } from 'bun:test';
import { liveRelease } from '../test/helpers/live-release';
import { bind, plan, verdicts } from '../api/gates/snapshot';
const { run, ci, sql, activate, start, key } = liveRelease('gate-next');
test('measurement cannot silently change a pinned baseline or bless a worse outcome', () => {
	const gate = bind(
		{ source: key, runner: 'metric', rule: '<= 10', baseline: 3, tolerance: 0 },
		'gates/value.ts'
	);
	const policy = plan([gate], [gate]);
	for (const value of [2, 3, 4, 11])
		expect(verdicts(policy, [{ key: gate.key, value }], '1', key, key).results[gate.key]).toBe(
			value <= 3
		);
	expect(gate.check.baseline).toBe(3);
});
test('a failed or incomplete measurement cannot move Live or stage a snapshot', async () => {
	await activate();
	const j = await start('c');
	await expect(j.finish({})).rejects.toThrow('incomplete or unexpected verdicts');
	await expect(j.finish({ [key]: true, extra: true })).rejects.toThrow(
		'incomplete or unexpected verdicts'
	);
	await j.finish({ [key]: false });
	expect(await j.phase()).toBe('building');
	await expect(j.stage()).rejects.toThrow('stale stage');
	expect(await run('release.pending')).toBeNull();
	await expect(ci('state.propose', { shas: [j.candidate] })).rejects.toThrow('unknown_op');
	expect(await sql('select verified from delivery.stream')).toEqual([{ verified: 'a'.repeat(40) }]);
});
test('a fresh green result stages only its exact archive, never a replay', async () => {
	const j = await start('d');
	await j.finish();
	await expect(j.finish()).rejects.toThrow();
	await expect(j.stage('c'.repeat(64))).rejects.toThrow('stale stage');
	await j.attest();
	expect((await run('release.pending')).candidate).toBe(j.candidate);
});
