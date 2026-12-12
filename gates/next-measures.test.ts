// G (I-56) next measures the gates, then proposes. On a push to next the runner, once next serves
// the commit and passes its smoke check, measures every planned gate and reports it. All green:
// the intents the push carries move from merged to proposal, where a person signs the release
// (I-11). Until then they stay merged, marked as being checked on next (I-78); a failing gate holds
// them there. Only main moves a baseline.
import { expect, test } from 'bun:test';

import { activeGate } from '../test/helpers/active-gate';
import type { User } from '../api/identity';
import { b64, claims, gateDef } from '../test/helpers/fixtures';
import { liveRelease } from '../test/helpers/live-release';

const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run, ci, sql, activate, start, key } = liveRelease('gate-next');

const push = (branch: 'main' | 'next', sha: string) =>
	claims.main(sha, { branch, runId: `r-${branch}-${sha[0]}` });

test('a report from next is judged, but only main moves the baseline', async () => {
	const g = await activeGate(
		person,
		gateDef('gates/warnings.ts', {
			title: 'Fewer warnings',
			runner: 'metric',
			rule: '<= 10',
			scope: 'global',
			source: { base64: b64('console.log(3)') }
		})
	);
	const onNext = await ci(
		'gate.report',
		{ gate_id: g.id, def_hash: g.def_hash, value: 3 },
		push('next', 'a'.repeat(40))
	);
	expect([onNext.pass, onNext.tightened]).toEqual([true, false]);
	expect((await run('gate.get', { id: g.id })).baseline).toBeNull();
	const onMain = await ci(
		'gate.report',
		{ gate_id: g.id, def_hash: g.def_hash, value: 4 },
		push('main', 'b'.repeat(40))
	);
	expect(onMain.tightened).toBe(true);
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
	await expect(
		ci('state.propose', { shas: [j.candidate] }, push('next', j.candidate))
	).rejects.toThrow('unknown_op');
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
