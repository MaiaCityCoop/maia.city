import { expect, test } from 'bun:test';
import { stagedReview } from '../test/helpers/staged-review';
import { useLocal } from '../test/helpers/local';
import { gateDef } from '../test/helpers/fixtures';
const { sql, run, ci } = useLocal('delivered-gates');
test('unapplied changes block the entire release before any challenge is issued', async () => {
	const { id } = await run('intent.create', { title: 'Proposed version', state: 'working' });
	const plain = await run('intent.create', { title: 'No changes', state: 'working' });
	const gate = await run('gate.define', gateDef('gates/blocked.test.ts', { intent: id }));
	await stagedReview(sql, [id, plain.id]);
	await expect(ci('state.sync', { intents: [] })).rejects.toThrow('unknown_op');
	await expect(run('release.pending')).rejects.toThrow('incomplete_release_review');
	const [{ release }] = await sql('select id AS release from delivery.release');
	await expect(run('release.challenge', { release, digest: '1'.repeat(64) })).rejects.toThrow(
		'incomplete_release_review'
	);
	expect(await sql('select challenge,receipt from delivery.release')).toEqual([
		{ challenge: null, receipt: null }
	]);
	expect((await run('gate.get', { id: gate.id })).state).toBe('draft');
	expect(
		await sql('select gate_id from gate_change where intent_id=$1 and applied_at is null', [id])
	).toEqual([{ gate_id: gate.id }]);
});
