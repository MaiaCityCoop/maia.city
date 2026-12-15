import { expect, test } from 'bun:test';
import { liveRelease } from './helpers/live-release';

const { activate, start, signature, ctx, run, sql, policy } = liveRelease('snapshot-stalls');

test('green members stay out of stale PR alarms through observation even when the branch moves', async () => {
	const { watch } = await import('../api/ops/watch');
	await activate();
	const a = await start('c');
	const other = await run('intent.create', { title: 'Unrelated work', state: 'working' });
	await run('intent.update', { intent: other.id, pr_number: 902 });
	const old = new Date(Date.now() - 86400000).toISOString();
	const failure = {
		pushed_at: old,
		checks: [{ name: 'build', state: 'failed' }],
		conflict: true,
		changes_requested: true
	};
	await sql(
		`insert into pr_facts(pr_number,head_sha,facts) select pr_number,$2::text,$3::jsonb from intent where id=$1
 union all select 902,$2,$4::jsonb`,
		[a.id, a.candidate, failure, { pushed_at: old, conflict: true }]
	);
	// I-484: GitHub's conflict with main alone is no stall reason. Live's own conflict is.
	const alarm = async (value: number, conflicts = 0) => {
		await watch(ctx);
		const signals = (await run('pipeline.health')).signals as {
			name: string;
			value: number;
			crossed: boolean;
		}[];
		const byName = Object.fromEntries(signals.map((s) => [s.name, s]));
		expect(byName.red_unfixed).toMatchObject({ value, crossed: value > 0 });
		expect(byName.conflict_untaken).toMatchObject({ value: conflicts, crossed: conflicts > 0 });
		expect(byName.pr_unworked.value).toBe(0);
	};
	await alarm(1);
	await a.finish();
	await alarm(0);
	await a.attest();
	await run('release.sign', await signature());
	await a.observe();
	expect(await a.phase()).toBe('live');
	await alarm(0);
	await sql(
		'update pr_facts set head_sha=$1 where pr_number=(select pr_number from intent where id=$2)',
		['d'.repeat(40), a.id]
	);
	await alarm(0);
	// A verified label without membership cannot silence the second PR.
	await sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'verified')", [
		other.id,
		a.candidate,
		policy
	]);
	await alarm(0);
	await sql("update delivery.change set state='failed' where intent=$1", [other.id]);
	await alarm(1, 0);
	// A revision failure cannot follow a new head.
	await sql('update pr_facts set head_sha=$1 where pr_number=902', ['e'.repeat(40)]);
	await alarm(0);
	await sql("update delivery.change set state='conflict', head=$2 where intent=$1", [
		other.id,
		'e'.repeat(40)
	]);
	await alarm(0, 1);
});
