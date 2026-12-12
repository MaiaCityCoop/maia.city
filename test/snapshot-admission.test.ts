import { afterEach, expect, test } from 'bun:test';
import { useLocal } from './helpers/local';
import { recordingForge } from './helpers/fixtures';
const { ctx, run, sql } = useLocal('snapshot-intake');
afterEach(async () => {
	(await import('../api/forge')).setForge(null);
});
test('one reviewed revision produces one assigned verifier run', async () => {
	const { setForge, toFacts } = await import('../api/forge');
	const head = 'a'.repeat(40),
		branch = 'codex/approved',
		candidate = 'b'.repeat(40),
		manifest = 'c'.repeat(64);
	const pr = {
		mergeable: 'MERGEABLE',
		reviewDecision: 'APPROVED',
		isInMergeQueue: false,
		baseRefName: 'main',
		headRefName: branch,
		headRefOid: head,
		isDraft: false,
		isCrossRepository: false,
		state: 'OPEN',
		reviews: { nodes: [{ id: 'review1', commit: { oid: head } }] },
		commits: { nodes: [] }
	};
	for (const change of [
		{ isDraft: true },
		{ state: 'CLOSED' },
		{ isCrossRepository: true },
		{ baseRefName: 'next' },
		{ headRefOid: candidate },
		{ reviews: { nodes: [] } },
		{ reviewDecision: 'CHANGES_REQUESTED' }
	])
		expect(toFacts({ ...pr, ...change }).approved).toBeUndefined();
	let changePr = false;
	const sent: unknown[] = [];
	setForge(
		recordingForge({
			pulls: async () => {
				if (changePr) await sql('update intent set pr_number=855 where pr_number=854');
				return {
					854: toFacts(pr)
				};
			},
			dispatch: async (target) => {
				sent.push(target);
				return '123';
			}
		}).forge
	);
	const { id: intent } = await run('intent.create', {
		title: 'Admit one change',
		state: 'working'
	});
	await run('intent.update', { intent, branch, pr_number: 854 });
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('not_holder');
	await run('intent.claim', { intent });
	await expect(run('intent.submit', { intent, head: candidate })).rejects.toThrow(
		'unreviewed_head'
	);
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('not_admitted');
	await sql('insert into delivery.policy values($1,array[$2::delivery.digest])', [
		'1'.repeat(64),
		'2'.repeat(64)
	]);
	await sql('insert into delivery.stream(verified,policy,runner) values($1,$2,$3)', [
		'3'.repeat(40),
		'1'.repeat(64),
		'4'.repeat(40)
	]);
	const { BOARD_SQL } = await import('../api/ops/intents');
	const card = async () => (await sql(BOARD_SQL)).find((c) => c.id === intent);
	changePr = true;
	await expect(run('intent.submit', { intent, head })).rejects.toThrow('not_ready');
	changePr = false;
	await run('intent.update', { intent, pr_number: 854 });
	const accepted = await run('intent.submit', { intent, head });
	expect(await run('intent.submit', { intent, head })).toEqual(accepted);
	expect(await card()).toMatchObject({ phase: 'building', revision_state: 'ready' });
	const [{ snapshot }] = await sql('select id::text as snapshot from delivery.take()');
	await sql("select delivery.compose($1,'{}',$2,$3,'{}')", [snapshot, candidate, manifest]);
	const { drain } = await import('../api/ops/forge-outbox');
	await drain(ctx);
	await drain(ctx);
	expect(await card()).toMatchObject({ phase: 'verifying', revision_state: 'checking' });
	expect(sent).toEqual([{ snapshot, candidate, manifest }]);
	expect(await sql('select run_id from delivery.snapshot')).toEqual([{ run_id: '123' }]);
});
