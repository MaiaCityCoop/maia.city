// I-444: live's open question holds a stalled PR, with no GitHub label involved.
import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';

const { run, sql, ctx } = useLocal('stall-question');

test('a question to a person silences a red PR until it is answered', async () => {
	const { factsOf, openPrs } = await import('../api/ops/stall-sweep');
	const { needs } = await import('../api/stall');
	const { id: intent } = await run('intent.create', { title: 'Asks a person' });
	await run('intent.update', { intent, pr_number: 941 });
	const facts = {
		conflict: false,
		review: false,
		queued: false,
		checks: [{ name: 'ci', state: 'failed' }],
		labels: []
	};
	await sql("insert into pr_facts(pr_number,head_sha,facts) values(941,'h941',$1::jsonb)", [
		JSON.stringify(facts)
	]);
	const why = async () => {
		const now = Date.now();
		return (await openPrs(ctx)).map((row) => needs(factsOf(row, now), now));
	};
	expect(await why()).toEqual(['ci failure']);
	await run('intent.ask', { intent, question: 'Keep both columns?' });
	expect(await why()).toEqual([null]);
	const { asked } = await run('intent.get', { intent });
	await run('intent.decide', { intent, decision: 'Yes', question: asked.id });
	expect(await why()).toEqual(['ci failure']);
});
