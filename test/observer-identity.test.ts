// I-453: the observer proves itself to live, by hand or as the last job of live's own delivery run.
import { expect, test } from 'bun:test';
import { recordingForge } from './helpers/fixtures';
import { useLocal } from './helpers/local';
import { activate, verifiedBatch } from './helpers/verified-batch';
const recorder = recordingForge();
const local = useLocal('observer-identity', { forge: recorder.forge });
const { sql, run } = local;
const flows = 'MaiaCityCoop/maia.city/.github/workflows/';
const onMain = (file: string, ref = 'main') => `${flows}${file}@refs/heads/${ref}`;

test('only the observer job is heard, called by the delivery run or started by hand', async () => {
	await activate(sql);
	const { id } = await run('intent.create', { title: 'Observed', state: 'working' });
	await sql('select delivery.admit($1,$2,$3)', [id, 'd'.repeat(40), 'e'.repeat(64)]);
	const batch = await verifiedBatch(local, 'c', recorder.dispatched);
	const heard = async (claims: Record<string, unknown>) =>
		(await batch.submit(batch.report, await batch.token(batch.report, 'next', claims))).status;
	const called = {
		workflow_ref: onMain('delivery.yml'),
		job_workflow_ref: onMain('stage-snapshot.yml')
	};
	// 401 is the refusal of an identity. What follows it (this fixture has no approval) is not.
	expect(await heard({})).not.toBe(401);
	expect(await heard(called)).not.toBe(401);
	for (const forged of [
		{ workflow_ref: onMain('delivery.yml') },
		{ ...called, job_workflow_ref: onMain('delivery.yml') },
		{ ...called, job_workflow_ref: onMain('stage-snapshot.yml', 'next') },
		{ ...called, workflow_ref: onMain('delivery.yml', 'feature') },
		{ ...called, workflow_ref: onMain('ci.yml') },
		{ ...called, ref: 'refs/heads/feature' },
		{ ...called, event_name: 'push' },
		{ ...called, run_attempt: '2' },
		{ ...called, environment: 'live' },
		{ ...called, repository: 'someone/fork' },
		{ ...called, sub: 'repo:MaiaCityCoop/maia.city:environment:next' },
		{ ...called, sub: 'repo:MaiaCityCoop@179935835/maia.city@1:environment:next' }
	])
		expect(await heard(forged)).toBe(401);
	expect(await sql('select snapshot from delivery.stage_evidence')).toEqual([]);
});
