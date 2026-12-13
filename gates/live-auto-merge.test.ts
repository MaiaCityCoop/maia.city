import { expectOnlyVerifiers } from '../test/helpers/forge-effects';
import { expect, test } from 'bun:test';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';
import { REPOSITORY } from '../api/urls';

const facts = { conflict: false, review: false, queued: false, checks: [] };
let reads = 0;
const recorder = recordingForge({
	pulls: async (numbers) => {
		expect(numbers).toEqual([77]);
		reads++;
		return { 77: facts };
	},
	openPr: async () => {
		throw Error('delivery attempted a PR write');
	}
});
const { ctx, sql } = useLocal('no-auto-merge', { forge: recorder.forge });

test('PR deliveries refresh facts without scheduling writes for any head, base or author', async () => {
	const { applyDelivery } = await import('../api/ops/github-events');
	let n = 0;
	for (const action of ['opened', 'reopened', 'ready_for_review', 'synchronize', 'edited'])
		for (const [draft, base, repo] of [
			[false, 'main', REPOSITORY],
			[true, 'main', REPOSITORY],
			[false, 'next', REPOSITORY],
			[false, 'main', 'fork/repo']
		] as const) {
			const sha = (++n).toString(16).padStart(40, '0');
			const pull_request = {
				number: 77,
				node_id: 'PR_node77',
				draft,
				base: { ref: base },
				head: { sha, ref: 'feature', repo: { full_name: repo } }
			};
			expect(await applyDelivery(ctx, String(n), 'pull_request', { action, pull_request })).toEqual(
				{ refreshed: 1, closed: 0 }
			);
			expect(await sql('select head_sha, facts from pr_facts where pr_number=77')).toEqual([
				{ head_sha: sha, facts }
			]);
		}
	expect(reads).toBe(n);
	expect(await sql('select kind from forge_outbox')).toEqual([]);
	expect(await sql("select kind from actor_message where kind in ('pipeline','pr')")).toEqual([]);
	await expectOnlyVerifiers(sql, recorder);
});
